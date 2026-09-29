import { LitElement, html, css } from "lit";
import { canvasStyles } from "./canvas-styles.js";
import "./scoreboard.js";
import { hammerCursorTemplate } from "./hammer-cursor.js";
import { SoundManager } from "./sound-manager.js";

var GAME_DURATION = 30;
var TOTAL_HOLES = 9;
var POINTS_PER_HIT = 10;
var BOMB_PENALTY = 20;
var HOLE_INDICES = Array.from({ length: TOTAL_HOLES }, (_, i) => i);

var MULTIPLIER_TIERS = [
  { streak: 15, mult: 20 },
  { streak: 8, mult: 15 },
  { streak: 4, mult: 6 },
  { streak: 3, mult: 3 },
  { streak: 2, mult: 2 },
  { streak: 0, mult: 1 },
];

function getMultiplier(streak) {
  return MULTIPLIER_TIERS.find((t) => streak >= t.streak).mult;
}

function getBombChance(level) {
  if (level <= 1) return 0;
  const MIN_CHANCE = 0.05;
  const MAX_CHANCE = 0.2;

  const t = Math.min(1, Math.max(0, (level - 2) / 3));
  return MIN_CHANCE + (MAX_CHANCE - MIN_CHANCE) * Math.pow(t, 1.5);
}

function formatTime(seconds) {
  const clamped = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function formatScore(score) {
  return score.toLocaleString();
}

class Canvas extends LitElement {
  static properties = {
    level: { type: Number, state: true },
    score: { type: Number, state: true },
    level_targets: { type: [Number], state: true },
    molesWhacked: { type: Number, state: true },
    whackedTotal: { type: Number, state: true },
    timeLeft: { type: Number, state: true },
    mode2D: { type: Boolean, state: false },
    playing: { type: Boolean, state: true },
    nextLevel: { type: Boolean, state: true },
    gameOver: { type: Boolean, state: true },
    activeHoles: { type: Object, state: true },
    bombHoles: { type: Object, state: true },
    hitEffects: { type: Object, state: true },
    countdownVal: { type: Number, state: true },
    streak: { type: Number, state: true },
    won: { type: Boolean, state: true },
    deadzoneAlert: { type: Boolean, state: true },
    progressPenalty: { type: Boolean, state: true },
  };

  constructor() {
    super();
    this.level = 1;
    this.score = 0;
    this.level_targets = [10, 15, 25, 35, 45];
    this.molesWhacked = 0;
    this.whackedTotal = 0;
    this.timeLeft = GAME_DURATION;

    this.mode2D = false;
    this.playing = false;
    this.nextLevel = false;
    this.gameOver = false;
    this.activeHoles = new Set();
    this.bombHoles = new Set();
    this.hitEffects = {};
    this._hitPoints = {};
    this.countdownVal = -1;
    this.deadzoneAlert = false;

    this.progressPenalty = false;
    this._penaltyTimeout = null;

    this._tickInterval = null;
    this._spawnTimeout = null;
    this._hideTimeouts = new Set();
    this._hitTimeouts = new Set();

    this._hammerOuter = null;
    this._hammerIcon = null;
    this._onPointerMove = (e) => this._updateHammerPosition(e);

    this.sounds = new SoundManager();
    this.sounds.loadSounds({
      escape: "./fx/escape.wav",
      explode: "./fx/explode.wav",
      hit: "./fx/hit.wav",
      levelup: "./fx/levelup3.wav",
      pop: "./fx/pop.wav",
      countdown: "./fx/countdown.wav",
      go: "./fx/GO.wav",
    });

    // Lane arbitration (which column "owns" the player right now, field
    // bounds, the radar's absolute-position override) happens once, on the
    // Master (see LaneArbiter.h) before a whack is ever broadcast. This tab
    // just trusts whatever {col, row} it receives - see _initWebSocket().
  }

  static styles = canvasStyles;

  firstUpdated() {
    this._hammerOuter = this.renderRoot.getElementById("hammer");
    this._hammerIcon = this.renderRoot.getElementById("hammer-icon");
    this._hammerIcon?.addEventListener("animationend", () => {
      this._hammerIcon.classList.remove("swing");
    });
  }

  _getLevelProgress(level) {
    const MAX_LEVEL = this.level_targets.length; // 5
    return Math.min(1, Math.max(0, (level - 1) / (MAX_LEVEL - 1)));
  }

  connectedCallback() {
    super.connectedCallback();
    this._destroyed = false;
    this._initWebSocket();

    const unlockAll = () => {
      this.sounds.unlock();
      window.removeEventListener("pointerdown", unlockAll);
      window.removeEventListener("keydown", unlockAll);
    };
    window.addEventListener("pointerdown", unlockAll);
    window.addEventListener("keydown", unlockAll);
  }

  _initWebSocket() {
    if (this._destroyed) return;
    // Connect to your local server running on port 8080
    this._ws = new WebSocket("ws://192.168.4.1:8080");

    this._ws.onopen = () => {
      console.log("🎮 Connected to local Whack-A-Mole ESP32 Server!");
    };

    this._ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);

        if (data.deadzone !== undefined) {
          this.deadzoneAlert = Boolean(data.deadzone);
        }

        // Whack event - the Master already decided which lane is allowed to
        // register a hit right now (first lane to detect keeps it until it
        // clears; the radar has no vote in this at all - see LaneArbiter.h),
        // so any {col, row} that reaches this tab is already a legitimate,
        // arbitrated hit.
        if (data.col !== undefined && data.row !== undefined) {
          const holeIndex = (data.row - 1) * 3 + data.col;

          console.log(
            `⚡ ESP32 Sensor Hit! Col: ${data.col}, Row: ${data.row} -> Hole Index: ${holeIndex}`,
          );

          this._moveHammerToHole(holeIndex);
          this.whack(holeIndex);
        }
      } catch (err) {
        console.error("Failed to parse WebSocket message:", err);
      }
    };

    this._ws.onclose = () => {
      if (this._destroyed) return; // component was unmounted (e.g. tab switch) - don't reconnect a zombie
      console.warn("WebSocket disconnected. Retrying in 3 seconds...");
      this._reconnectTimer = setTimeout(() => this._initWebSocket(), 3000);
    };
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this._destroyed = true;
    if (this._reconnectTimer) clearTimeout(this._reconnectTimer);
    this._clearAllTimers();
    if (this._ws) {
      this._ws.onclose = null;
      this._ws.close();
    }
  }

  _updateHammerPosition(e) {
    if (!this._hammerOuter) return;
    this._hammerOuter.style.transform = `translate3d(${e.clientX + 20}px, ${e.clientY + 40}px, 0)`;
  }

  _showHammer() {
    this._hammerIcon?.classList.add("visible");
  }

  _hideHammer() {
    this._hammerIcon?.classList.remove("visible");
  }

  _swingHammer() {
    if (!this._hammerIcon || !this.playing) return;
    this._hammerIcon.classList.remove("swing");

    void this._hammerIcon.offsetWidth;
    this._hammerIcon.classList.add("swing");
  }

  _clearAllTimers() {
    clearInterval(this._tickInterval);
    clearTimeout(this._spawnTimeout);
    this._hideTimeouts.forEach((t) => clearTimeout(t));
    this._hitTimeouts.forEach((t) => clearTimeout(t));
    this._hideTimeouts.clear();
    this._hitTimeouts.clear();

    const boardNode = this.renderRoot?.querySelector(".board");
    boardNode?.classList.remove("shake");
    clearTimeout(this._penaltyTimeout);
    this.progressPenalty = false;
  }

  startGame() {
    this._clearAllTimers();
    this.score = 0;
    this.level = 1;
    this.streak = 0;
    this.molesWhacked = 0;
    this.whackedTotal = 0;
    this.timeLeft = GAME_DURATION;
    this.activeHoles = new Set();
    this.hitEffects = {};
    this.bombHoles = new Set();
    this.gameOver = false;
    this.won = false;
    this.playing = true;

    this._tickInterval = setInterval(() => this._tick(), 1000);
    this._spawnTimeout = setTimeout(() => this._spawnMole(), 400);

    this.sounds.unlock();
  }

  _switchMode() {
    this.mode2D = !this.mode2D;
    this.dispatchEvent(
      new CustomEvent("toggle-change", {
        detail: { checked: this.mode2D },
        bubbles: true,
        composed: true,
      }),
    );
  }

  menu() {
    this._clearAllTimers();
    this.score = 0;
    this.gameOver = false;
    this.playing = false;
    this.won = false;
    this.level = 1;
    this.streak = 0;
    this.activeHoles = new Set();
    this.bombHoles = new Set();
    this.hitEffects = {};
    this.molesWhacked = 0;
    this.whackedTotal = 0;
  }

  _countdownTick() {
    if (this.countdownVal > 0) {
      this.countdownVal -= 1;

      if (this.countdownVal === 0) {
        this.sounds.play("go");
      } else {
        this.sounds.play("countdown");
      }
    } else {
      clearInterval(this._tickInterval);
      this.countdownVal = -1;

      this._tickInterval = setInterval(() => this._tick(), 1000);
      this._spawnTimeout = setTimeout(() => this._spawnMole(), 400);
    }
  }

  _tick() {
    const next = this.timeLeft - 1;
    if (next <= 0) {
      this.timeLeft = 0;
      this._endGame();
    } else {
      this.timeLeft = next;
    }
  }

  _endGame() {
    this.playing = false;
    this.activeHoles = new Set();
    this.bombHoles = new Set();
    this.hitEffects = {};
    this.gameOver = true;
    this.streak = 0;
    this._clearAllTimers();
  }

  _winGame() {
    this.playing = false;
    this.activeHoles = new Set();
    this.bombHoles = new Set();
    this.hitEffects = {};
    this.won = true;
    this.gameOver = true;
    this.streak = 0;
    this._clearAllTimers();
  }

  _spawnMole() {
    if (!this.playing || this.nextLevel) return;

    if (this.activeHoles.size < TOTAL_HOLES) {
      const inactive = HOLE_INDICES.filter((i) => !this.activeHoles.has(i));
      if (inactive.length > 0) {
        const hole = inactive[Math.floor(Math.random() * inactive.length)];
        const next = new Set(this.activeHoles);
        next.add(hole);
        this.activeHoles = next;

        // Randomly add a bomb hole with a certain chance
        if (Math.random() < getBombChance(this.level)) {
          const nextBombs = new Set(this.bombHoles);
          nextBombs.add(hole);
          this.bombHoles = nextBombs;
        }
      }
      this.sounds.play("pop");
    }

    const hideDelay = this.getHideDelay(this.level);
    const hideTimer = setTimeout(() => {
      this._hideTimeouts.delete(hideTimer);
      if (!this.playing || this.nextLevel) return;

      const next = new Set();
      const nextBombs = new Set();

      const escapeChance = this.getEscapeChance(this.level);

      this.activeHoles.forEach((h) => {
        const isBomb = this.bombHoles.has(h);

        if (isBomb) {
          return;
        }

        if (Math.random() >= escapeChance) {
          next.add(h);
        } else {
          this._escapingHoles = this._escapingHoles || new Set();
          this._escapingHoles.add(h);
          this.streak = 0; // combo broken

          this.sounds.play("escape");

          setTimeout(() => this._escapingHoles?.delete(h), 400);
        }
      });
      this.activeHoles = next;
      this.bombHoles = nextBombs;
    }, hideDelay);
    this._hideTimeouts.add(hideTimer);

    // Schedule the next spawn tick
    const nextSpawnDelay = this.getSpawnDelay(this.level);
    this._spawnTimeout = setTimeout(() => this._spawnMole(), nextSpawnDelay);
  }

  _screenShake() {
    const boardNode = this.renderRoot.querySelector(".board");
    if (boardNode) {
      boardNode.classList.remove("shake");
      void boardNode.offsetWidth; // Force reflow
      boardNode.classList.add("shake");

      // Clean up when animation finishes
      boardNode.addEventListener(
        "animationend",
        () => {
          boardNode.classList.remove("shake");
        },
        { once: true },
      );
    }
  }

  _shakeSidebar() {
    const sidebar = this.renderRoot.querySelector(".shell-sidebar");
    if (sidebar) {
      sidebar.classList.remove("shake-penalty");
      void sidebar.offsetWidth; // Force reflow
      sidebar.classList.add("shake-penalty");

      sidebar.addEventListener(
        "animationend",
        () => sidebar.classList.remove("shake-penalty"),
        { once: true },
      );
    }
  }

  whack(holeIndex) {
    if (this._reachedMax()) this._winGame();
    if (
      !this.playing ||
      !this.activeHoles.has(holeIndex) ||
      this.nextLevel ||
      this.countdownVal >= 0
    )
      return;

    const isBomb = this.bombHoles.has(holeIndex);

    const holes = this.renderRoot.querySelectorAll(".hole");
    const targetHole = holes[holeIndex];

    if (targetHole && this._hammerOuter) {
      // Get rect safely even if hole button is currently rendering transition
      const rect = targetHole.getBoundingClientRect();

      if (rect.width > 0 && rect.height > 0) {
        const targetX = rect.left + rect.width / 2;
        const targetY = rect.top + rect.height / 2;

        this._hammerOuter.style.transform = `translate3d(${targetX}px, ${targetY}px, 0)`;
        this._showHammer();
      }
    }

    this._swingHammer();

    // Bomb hit
    if (isBomb) {
      const nextHoles = new Set(this.activeHoles);
      nextHoles.delete(holeIndex);
      this.activeHoles = nextHoles;

      // Bomb penalty
      this.score = Math.max(0, this.score - BOMB_PENALTY);
      this.molesWhacked = Math.max(0, this.molesWhacked - 2);

      // Bomb breaks the combo
      this.streak = 0;

      // Screen shake feedback
      this._screenShake();
      this._shakeSidebar();

      this.sounds.play("explode");

      // Trigger red flash on the remaining count
      this.progressPenalty = false;
      clearTimeout(this._penaltyTimeout);

      // Force reflow/state re-render for rapid consecutive hits
      this.updateComplete.then(() => {
        this.progressPenalty = true;
        this._penaltyTimeout = setTimeout(() => {
          this.progressPenalty = false;
        }, 600);
      });

      this.hitEffects = {
        ...this.hitEffects,
        [holeIndex]: { time: Date.now(), isBomb: true },
      };

      const bombTimer = setTimeout(() => {
        this._hitTimeouts.delete(bombTimer);

        const nextBombs = new Set(this.bombHoles);
        nextBombs.delete(holeIndex);
        this.bombHoles = nextBombs;

        const rest = { ...this.hitEffects };
        delete rest[holeIndex];
        this.hitEffects = rest;
      }, 800);

      this._hitTimeouts.add(bombTimer);

      return;
    }
    this.sounds.play("hit");

    const nextHoles = new Set(this.activeHoles);
    nextHoles.delete(holeIndex);
    this.activeHoles = nextHoles;

    this.streak += 1;
    this.molesWhacked += 1;
    this.whackedTotal += 1;

    const multiplier = getMultiplier(this.streak);
    const points = POINTS_PER_HIT * multiplier;

    this.score = this.score + points;

    this._hitPoints[holeIndex] = points;

    this.updateComplete.then(() => this._pulseCombo());

    this.hitEffects = {
      ...this.hitEffects,
      [holeIndex]: Date.now(),
      points: points,
    };
    if (
      this.level <= this.level_targets.length &&
      this.molesWhacked >= this.level_targets[this.level - 1]
    ) {
      this.nextLevel = true;
    }

    const hitTimer = setTimeout(() => {
      this._hitTimeouts.delete(hitTimer);
      const rest = { ...this.hitEffects };
      delete rest[holeIndex];
      this.hitEffects = rest;
      delete this._hitPoints[holeIndex];
    }, 800);
    this._hitTimeouts.add(hitTimer);
  }

  _moveHammerToHole(holeIndex) {
    const holes = this.renderRoot.querySelectorAll(".hole");
    const targetHole = holes[holeIndex];

    if (targetHole && this._hammerOuter) {
      const rect = targetHole.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const targetX = rect.left + rect.width / 2;
        const targetY = rect.top + rect.height / 2;

        this._hammerOuter.style.transform = `translate3d(${targetX}px, ${targetY}px, 0)`;
        this._showHammer();
      }
    }
  }

  _reachedMax() {
    return this.level > this.level_targets.length;
  }

  _pulseCombo() {
    const badge = this.renderRoot.querySelector(".combo-badge");
    if (!badge) return;
    badge.classList.remove("combo-pop");
    // force layout reflow to restart animations quickly
    badge.offsetWidth;
    badge.classList.add("combo-pop");
  }

  loadBar() {
    if (!this.playing) {
      this._clearAllTimers();
      this.nextLevel = false;
    }

    if (this.nextLevel) {
      this.levelUp();
      this.nextLevel = false;

      if (this.gameOver) {
        return this.loadBar();
      }

      clearInterval(this._tickInterval);
      clearTimeout(this._spawnTimeout);
      this.activeHoles = new Set();

      this.countdownVal = 3;

      this._tickInterval = setInterval(() => {
        this._countdownTick();
      }, 1000);
    }

    return html`<div class="shell-sidebar">
      <div class="level-placeholder">${this.level}</div>
      <score-board
        .score=${this.molesWhacked}
        .target=${this.level_targets[this.level - 1]}
      ></score-board>
    </div>`;
  }

  getEscapeChance(level) {
    const MIN_CHANCE = 0.03;
    const MAX_CHANCE = 0.2;
    const t = this._getLevelProgress(level);

    return MIN_CHANCE + (MAX_CHANCE - MIN_CHANCE) * Math.pow(t, 2);
  }

  getSpawnDelay(level) {
    const MIN_BASE = 1000;
    const MAX_BASE = 400;
    const MIN_RANGE = 400;
    const MAX_RANGE = 200;

    let factor;
    if (level === 1) {
      factor = 0.0;
    } else if (level === 2) {
      factor = 0.25;
    } else {
      const t = (level - 2) / (this.level_targets.length - 2);
      factor = 0.25 + 0.75 * t;
    }

    const base = MIN_BASE - (MIN_BASE - MAX_BASE) * factor;
    const range = MIN_RANGE - (MIN_RANGE - MAX_RANGE) * factor;

    return Math.random() * range + base;
  }

  animateLoadBar() {
    const sidebar = this.renderRoot.querySelector(".shell-sidebar");
    if (sidebar) {
      sidebar.classList.remove("level-up-flash");

      void sidebar.offsetWidth;
      sidebar.classList.add("level-up-flash");

      setTimeout(() => {
        sidebar.classList.remove("level-up-flash");
      }, 1200);
    }
  }

  levelUp() {
    this.level = this.level + 1;
    this.molesWhacked = 0;

    this.sounds.play("levelup");

    if (this._reachedMax()) {
      this._winGame();
      return;
    }

    this.animateLoadBar();

    this.timeLeft = GAME_DURATION + 4 * this.level;
  }

  getHideDelay(level) {
    const MIN_BASE = 1800;
    const MAX_BASE = 850;
    const MIN_RANGE = 600;
    const MAX_RANGE = 300;

    const t = this._getLevelProgress(level);
    const curvedT = Math.pow(t, 1.5);

    const base = MIN_BASE - (MIN_BASE - MAX_BASE) * curvedT;
    const range = MIN_RANGE - (MIN_RANGE - MAX_RANGE) * curvedT;

    return Math.random() * range + base;
  }

  _dead_zone() {
    if (this.playing && this.deadzoneAlert) {
      if ((!this.playing && this.gameOver) || this.won) return;
      if (!this.sounds.isPlaying("alarm")) {
        this.sounds.play("alarm", 0.5);
      }
      return html`
        <div class="deadzone-alarm">
          <span class="deadzone-text">TOO CLOSE! STEP BACK!!</span>
          <div class="deadzone-icon"></div>
        </div>
      `;
    }
    if (this.sounds.isPlaying("alarm")) {
      this.sounds.stop("alarm");
    }
  }

  render() {
    return html`
      <div class="shell-container">
        <div class="game-shell">
          ${this._dead_zone()}
          ${this.playing
            ? html`
                ${this.loadBar()}
                <header class="stats">
                  <div class="stat-block left">
                    <span class="stat-label">Current Score</span>
                    <div class="score-stats">
                      <div class="stat-value score">
                        ${formatScore(this.score)}
                      </div>
                      ${this.streak >= 2
                        ? html`<div
                            class="combo-badge ${this.streak < 4
                              ? "cool"
                              : this.streak < 8
                                ? "warm"
                                : "hot"}"
                          >
                            ×${getMultiplier(this.streak)} COMBO
                          </div>`
                        : ""}
                    </div>
                    <div class="mole-progress">
                      <span
                        class="moles-left ${this.progressPenalty
                          ? "penalty-flash"
                          : ""}"
                        >${this.level_targets[this.level - 1] -
                        this.molesWhacked}</span
                      >
                      to go!
                    </div>
                  </div>
                  <div class="stat-block right">
                    <span class="stat-label">Time Left</span>
                    <div class="stat-value time">
                      ${formatTime(this.timeLeft)}
                    </div>
                  </div>
                </header>
              `
            : html``}

          <main
            class="board-wrap"
            @pointermove=${this._onPointerMove}
            @pointerenter=${() => this._showHammer()}
            @pointerleave=${() => this._hideHammer()}
          >
            <div class="board">
              ${HOLE_INDICES.map((i) => this._renderHole(i))}
            </div>
            <div class="blob blob-a"></div>
            <div class="blob blob-b"></div>

            <div class="decor decor-tree-1"></div>
            <div class="decor decor-tree-2"></div>
            <div class="decor decor-tree-3"></div>
            <div class="decor decor-bush-1"></div>
            <div class="decor decor-bush-2"></div>
            <div class="decor decor-bush-3"></div>
            <div class="decor decor-bush-4"></div>
          </main>

          ${hammerCursorTemplate()}

          <footer class="controls">
            ${!this.playing && !this.gameOver
              ? html`
                  <button class="start-btn" @click=${() => this.startGame()}>
                    <span>Start Whackin'</span>
                  </button>
                    
                    </span>
                  </div>
                `
              : ""}
            ${this.playing
              ? html`
                  <div class="hint">
                    <div class="dot pulse"></div>
                    <p>Whack the moles before they hide!</p>
                    <div class="dot pulse"></div>
                  </div>
                `
              : ""}
            ${!this.playing && !this.gameOver
              ? html`
                  <div class="hint">
                    <div class="dot faded"></div>
                    <p>The friendliest moles in the neighborhood.</p>
                    <div class="dot faded"></div>
                  </div>
                `
              : ""}
          </footer>

          ${this.gameOver
            ? html`
                <div class="overlay">
                  <div class="overlay-card">
                    <h2>${this.won ? "You Win!" : "Great Harvest!"}</h2>
                    <p class="subtitle">
                      ${this.won
                        ? `You cleared all ${this.level_targets.length} levels! Final tally:`
                        : html`You bashed ${this.whackedTotal} moles back into
                          their cozy tunnels.`}
                    </p>
                    <div class="final-score">${formatScore(this.score)}</div>
                    <button class="play-again" @click=${() => this.startGame()}>
                      Play Again
                    </button>
                    <div class="dot faded"></div>
                    <button class="play-again" @click=${() => this.menu()}>
                      Menu
                    </button>
                  </div>
                </div>
              `
            : ""}
          ${this.countdownVal >= 0
            ? html`
                <div class="overlay countdown-overlay">
                  <div
                    class="countdown-number ${this.countdownVal === 0
                      ? "go"
                      : ""}"
                  >
                    ${this.countdownVal === 0 ? "GO!" : this.countdownVal}
                  </div>
                </div>
              `
            : ""}

          <div class="bg-blobs">
            <div class="bg-blob-1"></div>
            <div class="bg-blob-2"></div>
          </div>
        </div>
      </div>
    `;
  }

  _renderHole(i) {
    const isActive = this.activeHoles.has(i);
    const isBomb = this.bombHoles.has(i);
    const hitData = this.hitEffects[i];
    const isHit = Boolean(this.hitEffects[i]);
    const isBombHit = isHit && hitData.isBomb;
    const isEscaping = this._escapingHoles?.has(i);
    const moleClass = `mole${isActive && !isBomb ? " up" : ""}${isHit && !isBombHit ? " hit" : ""}${isEscaping ? " escaping" : ""}`;

    return html`
      <button
        class="hole"
        ?disabled=${!isActive}
        aria-label=${isActive ? "Whack the mole" : "Empty hole"}
        @click=${() => this.whack(i)}
        @mouseenter=${() => {
          if (this.mode2D) {
            return;
          }
          this.whack(i);
        }}
      >
        <div class="hole-inner">
          ${isBomb
            ? html`
                <div class="bomb">
                  <img src="./media/bomb.png" alt="Bomb" />
                </div>
              `
            : ""}

          <div class=${moleClass}>
            <div class="eyes"><span></span><span></span></div>
            <div class="nose"></div>
          </div>

          ${isHit && !isBombHit
            ? html`
                <div class="dust">
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                </div>
                <div class="score-float">
                  +${this._hitPoints[i] || POINTS_PER_HIT}
                </div>
              `
            : ""}
          ${isBombHit
            ? html`
                <div class="dust bomb-dust">
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                </div>
                <div class="bomb-score-float">-20</div>
              `
            : ""}
        </div>
      </button>
    `;
  }
}

customElements.define("canvas-frame", Canvas);
/*import { LitElement, html, css } from "lit";
import { canvasStyles } from "./canvas-styles.js";
import "./scoreboard.js";
import { hammerCursorTemplate } from "./hammer-cursor.js";
import { SoundManager } from "./sound-manager.js";

var GAME_DURATION = 30;
var TOTAL_HOLES = 9;
var POINTS_PER_HIT = 10;
var BOMB_PENALTY = 20;
var HOLE_INDICES = Array.from({ length: TOTAL_HOLES }, (_, i) => i);

var MULTIPLIER_TIERS = [
  { streak: 15, mult: 20 },
  { streak: 8, mult: 15 },
  { streak: 4, mult: 6 },
  { streak: 3, mult: 3 },
  { streak: 2, mult: 2 },
  { streak: 0, mult: 1 },
];

function getMultiplier(streak) {
  return MULTIPLIER_TIERS.find((t) => streak >= t.streak).mult;
}

function getBombChance(level) {
  if (level <= 1) return 0;
  const MIN_CHANCE = 0.05;
  const MAX_CHANCE = 0.2;

  const t = Math.min(1, Math.max(0, (level - 2) / 3));
  return MIN_CHANCE + (MAX_CHANCE - MIN_CHANCE) * Math.pow(t, 1.5);
}

function formatTime(seconds) {
  const clamped = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function formatScore(score) {
  return score.toLocaleString();
}

class Canvas extends LitElement {
  static properties = {
    level: { type: Number, state: true },
    score: { type: Number, state: true },
    level_targets: { type: [Number], state: true },
    molesWhacked: { type: Number, state: true },
    whackedTotal: { type: Number, state: true },
    timeLeft: { type: Number, state: true },
    mode2D: { type: Boolean, state: false },
    playing: { type: Boolean, state: true },
    nextLevel: { type: Boolean, state: true },
    gameOver: { type: Boolean, state: true },
    activeHoles: { type: Object, state: true },
    bombHoles: { type: Object, state: true },
    hitEffects: { type: Object, state: true },
    countdownVal: { type: Number, state: true },
    streak: { type: Number, state: true },
    won: { type: Boolean, state: true },
    deadzoneAlert: { type: Boolean, state: true },
    progressPenalty: { type: Boolean, state: true },
  };

  constructor() {
    super();
    this.level = 1;
    this.score = 0;
    this.level_targets = [10, 15, 25, 35, 45];
    this.molesWhacked = 0;
    this.whackedTotal = 0;
    this.timeLeft = GAME_DURATION;

    this.mode2D = false;
    this.playing = false;
    this.nextLevel = false;
    this.gameOver = false;
    this.activeHoles = new Set();
    this.bombHoles = new Set();
    this.hitEffects = {};
    this._hitPoints = {};
    this.countdownVal = -1;
    this.deadzoneAlert = false;

    this.progressPenalty = false;
    this._penaltyTimeout = null;

    this._tickInterval = null;
    this._spawnTimeout = null;
    this._hideTimeouts = new Set();
    this._hitTimeouts = new Set();

    this._hammerOuter = null;
    this._hammerIcon = null;
    this._onPointerMove = (e) => this._updateHammerPosition(e);

    this.sounds = new SoundManager();
    this.sounds.loadSounds({
      escape: "./fx/escape.wav",
      explode: "./fx/explode.wav",
      hit: "./fx/hit.wav",
      levelup: "./fx/levelup3.wav",
      pop: "./fx/pop.wav",
      countdown: "./fx/countdown.wav",
      go: "./fx/GO.wav",
    });

    // Lane arbitration (which column "owns" the player right now, field
    // bounds, the radar's absolute-position override) happens once, on the
    // Master (see LaneArbiter.h) before a whack is ever broadcast. This tab
    // just trusts whatever {col, row} it receives - see _initWebSocket().
  }

  static styles = canvasStyles;

  firstUpdated() {
    this._hammerOuter = this.renderRoot.getElementById("hammer");
    this._hammerIcon = this.renderRoot.getElementById("hammer-icon");
    this._hammerIcon?.addEventListener("animationend", () => {
      this._hammerIcon.classList.remove("swing");
    });
  }

  _getLevelProgress(level) {
    const MAX_LEVEL = this.level_targets.length; // 5
    return Math.min(1, Math.max(0, (level - 1) / (MAX_LEVEL - 1)));
  }

  connectedCallback() {
    super.connectedCallback();
    this._initWebSocket();

    const unlockAll = () => {
      this.sounds.unlock();
      window.removeEventListener("pointerdown", unlockAll);
      window.removeEventListener("keydown", unlockAll);
    };
    window.addEventListener("pointerdown", unlockAll);
    window.addEventListener("keydown", unlockAll);
  }

  _initWebSocket() {
    // Connect to your local server running on port 8080
    this._ws = new WebSocket("ws://192.168.4.1:8080");

    this._ws.onopen = () => {
      console.log("🎮 Connected to local Whack-A-Mole ESP32 Server!");
    };

    this._ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);

        if (data.deadzone !== undefined) {
          this.deadzoneAlert = Boolean(data.deadzone);
        }

        // Whack event - the Master already decided which lane is allowed to
        // register a hit right now (first lane to detect keeps it until it
        // clears, and the radar can override outright as the absolute
        // position reference - see LaneArbiter.h), so any {col, row} that
        // reaches this tab is already a legitimate, arbitrated hit.
        if (data.col !== undefined && data.row !== undefined) {
          const holeIndex = (data.row - 1) * 3 + data.col;

          console.log(
            `⚡ ESP32 Sensor Hit! Col: ${data.col}, Row: ${data.row} -> Hole Index: ${holeIndex}`,
          );

          this._moveHammerToHole(holeIndex);
          this.whack(holeIndex);
        }
      } catch (err) {
        console.error("Failed to parse WebSocket message:", err);
      }
    };

    this._ws.onclose = () => {
      console.warn("WebSocket disconnected. Retrying in 3 seconds...");
      setTimeout(() => this._initWebSocket(), 3000);
    };
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this._clearAllTimers();
    if (this._ws) this._ws.close();
  }

  _updateHammerPosition(e) {
    if (!this._hammerOuter) return;
    this._hammerOuter.style.transform = `translate3d(${e.clientX + 20}px, ${e.clientY + 40}px, 0)`;
  }

  _showHammer() {
    this._hammerIcon?.classList.add("visible");
  }

  _hideHammer() {
    this._hammerIcon?.classList.remove("visible");
  }

  _swingHammer() {
    if (!this._hammerIcon || !this.playing) return;
    this._hammerIcon.classList.remove("swing");

    void this._hammerIcon.offsetWidth;
    this._hammerIcon.classList.add("swing");
  }

  _clearAllTimers() {
    clearInterval(this._tickInterval);
    clearTimeout(this._spawnTimeout);
    this._hideTimeouts.forEach((t) => clearTimeout(t));
    this._hitTimeouts.forEach((t) => clearTimeout(t));
    this._hideTimeouts.clear();
    this._hitTimeouts.clear();

    const boardNode = this.renderRoot?.querySelector(".board");
    boardNode?.classList.remove("shake");
    clearTimeout(this._penaltyTimeout);
    this.progressPenalty = false;
  }

  startGame() {
    this._clearAllTimers();
    this.score = 0;
    this.level = 1;
    this.streak = 0;
    this.molesWhacked = 0;
    this.whackedTotal = 0;
    this.timeLeft = GAME_DURATION;
    this.activeHoles = new Set();
    this.hitEffects = {};
    this.bombHoles = new Set();
    this.gameOver = false;
    this.won = false;
    this.playing = true;

    this._tickInterval = setInterval(() => this._tick(), 1000);
    this._spawnTimeout = setTimeout(() => this._spawnMole(), 400);

    this.sounds.unlock();
  }

  _switchMode() {
    this.mode2D = !this.mode2D;
    this.dispatchEvent(
      new CustomEvent("toggle-change", {
        detail: { checked: this.mode2D },
        bubbles: true,
        composed: true,
      }),
    );
  }

  menu() {
    this._clearAllTimers();
    this.score = 0;
    this.gameOver = false;
    this.playing = false;
    this.won = false;
    this.level = 1;
    this.streak = 0;
    this.activeHoles = new Set();
    this.bombHoles = new Set();
    this.hitEffects = {};
    this.molesWhacked = 0;
    this.whackedTotal = 0;
  }

  _countdownTick() {
    if (this.countdownVal > 0) {
      this.countdownVal -= 1;

      if (this.countdownVal === 0) {
        this.sounds.play("go");
      } else {
        this.sounds.play("countdown");
      }
    } else {
      clearInterval(this._tickInterval);
      this.countdownVal = -1;

      this._tickInterval = setInterval(() => this._tick(), 1000);
      this._spawnTimeout = setTimeout(() => this._spawnMole(), 400);
    }
  }

  _tick() {
    const next = this.timeLeft - 1;
    if (next <= 0) {
      this.timeLeft = 0;
      this._endGame();
    } else {
      this.timeLeft = next;
    }
  }

  _endGame() {
    this.playing = false;
    this.activeHoles = new Set();
    this.bombHoles = new Set();
    this.hitEffects = {};
    this.gameOver = true;
    this.streak = 0;
    this._clearAllTimers();
  }

  _winGame() {
    this.playing = false;
    this.activeHoles = new Set();
    this.bombHoles = new Set();
    this.hitEffects = {};
    this.won = true;
    this.gameOver = true;
    this.streak = 0;
    this._clearAllTimers();
  }

  _spawnMole() {
    if (!this.playing || this.nextLevel) return;

    if (this.activeHoles.size < TOTAL_HOLES) {
      const inactive = HOLE_INDICES.filter((i) => !this.activeHoles.has(i));
      if (inactive.length > 0) {
        const hole = inactive[Math.floor(Math.random() * inactive.length)];
        const next = new Set(this.activeHoles);
        next.add(hole);
        this.activeHoles = next;

        // Randomly add a bomb hole with a certain chance
        if (Math.random() < getBombChance(this.level)) {
          const nextBombs = new Set(this.bombHoles);
          nextBombs.add(hole);
          this.bombHoles = nextBombs;
        }
      }
      this.sounds.play("pop");
    }

    const hideDelay = this.getHideDelay(this.level);
    const hideTimer = setTimeout(() => {
      this._hideTimeouts.delete(hideTimer);
      if (!this.playing || this.nextLevel) return;

      const next = new Set();
      const nextBombs = new Set();

      const escapeChance = this.getEscapeChance(this.level);

      this.activeHoles.forEach((h) => {
        const isBomb = this.bombHoles.has(h);

        if (isBomb) {
          return;
        }

        if (Math.random() >= escapeChance) {
          next.add(h);
        } else {
          this._escapingHoles = this._escapingHoles || new Set();
          this._escapingHoles.add(h);
          this.streak = 0; // combo broken

          this.sounds.play("escape");

          setTimeout(() => this._escapingHoles?.delete(h), 400);
        }
      });
      this.activeHoles = next;
      this.bombHoles = nextBombs;
    }, hideDelay);
    this._hideTimeouts.add(hideTimer);

    // Schedule the next spawn tick
    const nextSpawnDelay = this.getSpawnDelay(this.level);
    this._spawnTimeout = setTimeout(() => this._spawnMole(), nextSpawnDelay);
  }

  _screenShake() {
    const boardNode = this.renderRoot.querySelector(".board");
    if (boardNode) {
      boardNode.classList.remove("shake");
      void boardNode.offsetWidth; // Force reflow
      boardNode.classList.add("shake");

      // Clean up when animation finishes
      boardNode.addEventListener(
        "animationend",
        () => {
          boardNode.classList.remove("shake");
        },
        { once: true },
      );
    }
  }

  _shakeSidebar() {
    const sidebar = this.renderRoot.querySelector(".shell-sidebar");
    if (sidebar) {
      sidebar.classList.remove("shake-penalty");
      void sidebar.offsetWidth; // Force reflow
      sidebar.classList.add("shake-penalty");

      sidebar.addEventListener(
        "animationend",
        () => sidebar.classList.remove("shake-penalty"),
        { once: true },
      );
    }
  }

  whack(holeIndex) {
    if (this._reachedMax()) this._winGame();
    if (
      !this.playing ||
      !this.activeHoles.has(holeIndex) ||
      this.nextLevel ||
      this.countdownVal >= 0
    )
      return;

    const isBomb = this.bombHoles.has(holeIndex);

    const holes = this.renderRoot.querySelectorAll(".hole");
    const targetHole = holes[holeIndex];

    if (targetHole && this._hammerOuter) {
      // Get rect safely even if hole button is currently rendering transition
      const rect = targetHole.getBoundingClientRect();

      if (rect.width > 0 && rect.height > 0) {
        const targetX = rect.left + rect.width / 2;
        const targetY = rect.top + rect.height / 2;

        this._hammerOuter.style.transform = `translate3d(${targetX}px, ${targetY}px, 0)`;
        this._showHammer();
      }
    }

    this._swingHammer();

    // Bomb hit
    if (isBomb) {
      const nextHoles = new Set(this.activeHoles);
      nextHoles.delete(holeIndex);
      this.activeHoles = nextHoles;

      // Bomb penalty
      this.score = Math.max(0, this.score - BOMB_PENALTY);
      this.molesWhacked = Math.max(0, this.molesWhacked - 2);

      // Bomb breaks the combo
      this.streak = 0;

      // Screen shake feedback
      this._screenShake();
      this._shakeSidebar();

      this.sounds.play("explode");

      // Trigger red flash on the remaining count
      this.progressPenalty = false;
      clearTimeout(this._penaltyTimeout);

      // Force reflow/state re-render for rapid consecutive hits
      this.updateComplete.then(() => {
        this.progressPenalty = true;
        this._penaltyTimeout = setTimeout(() => {
          this.progressPenalty = false;
        }, 600);
      });

      this.hitEffects = {
        ...this.hitEffects,
        [holeIndex]: { time: Date.now(), isBomb: true },
      };

      const bombTimer = setTimeout(() => {
        this._hitTimeouts.delete(bombTimer);

        const nextBombs = new Set(this.bombHoles);
        nextBombs.delete(holeIndex);
        this.bombHoles = nextBombs;

        const rest = { ...this.hitEffects };
        delete rest[holeIndex];
        this.hitEffects = rest;
      }, 800);

      this._hitTimeouts.add(bombTimer);

      return;
    }
    this.sounds.play("hit");

    const nextHoles = new Set(this.activeHoles);
    nextHoles.delete(holeIndex);
    this.activeHoles = nextHoles;

    this.streak += 1;
    this.molesWhacked += 1;
    this.whackedTotal += 1;

    const multiplier = getMultiplier(this.streak);
    const points = POINTS_PER_HIT * multiplier;

    this.score = this.score + points;

    this._hitPoints[holeIndex] = points;

    this.updateComplete.then(() => this._pulseCombo());

    this.hitEffects = {
      ...this.hitEffects,
      [holeIndex]: Date.now(),
      points: points,
    };
    if (
      this.level <= this.level_targets.length &&
      this.molesWhacked >= this.level_targets[this.level - 1]
    ) {
      this.nextLevel = true;
    }

    const hitTimer = setTimeout(() => {
      this._hitTimeouts.delete(hitTimer);
      const rest = { ...this.hitEffects };
      delete rest[holeIndex];
      this.hitEffects = rest;
      delete this._hitPoints[holeIndex];
    }, 800);
    this._hitTimeouts.add(hitTimer);
  }

  _moveHammerToHole(holeIndex) {
    const holes = this.renderRoot.querySelectorAll(".hole");
    const targetHole = holes[holeIndex];

    if (targetHole && this._hammerOuter) {
      const rect = targetHole.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const targetX = rect.left + rect.width / 2;
        const targetY = rect.top + rect.height / 2;

        this._hammerOuter.style.transform = `translate3d(${targetX}px, ${targetY}px, 0)`;
        this._showHammer();
      }
    }
  }

  _reachedMax() {
    return this.level > this.level_targets.length;
  }

  _pulseCombo() {
    const badge = this.renderRoot.querySelector(".combo-badge");
    if (!badge) return;
    badge.classList.remove("combo-pop");
    // force layout reflow to restart animations quickly
    badge.offsetWidth;
    badge.classList.add("combo-pop");
  }

  loadBar() {
    if (!this.playing) {
      this._clearAllTimers();
      this.nextLevel = false;
    }

    if (this.nextLevel) {
      this.levelUp();
      this.nextLevel = false;

      if (this.gameOver) {
        return this.loadBar();
      }

      clearInterval(this._tickInterval);
      clearTimeout(this._spawnTimeout);
      this.activeHoles = new Set();

      this.countdownVal = 3;

      this._tickInterval = setInterval(() => {
        this._countdownTick();
      }, 1000);
    }

    return html`<div class="shell-sidebar">
      <div class="level-placeholder">${this.level}</div>
      <score-board
        .score=${this.molesWhacked}
        .target=${this.level_targets[this.level - 1]}
      ></score-board>
    </div>`;
  }

  getEscapeChance(level) {
    const MIN_CHANCE = 0.03;
    const MAX_CHANCE = 0.2;
    const t = this._getLevelProgress(level);

    return MIN_CHANCE + (MAX_CHANCE - MIN_CHANCE) * Math.pow(t, 2);
  }

  getSpawnDelay(level) {
    const MIN_BASE = 1000;
    const MAX_BASE = 400;
    const MIN_RANGE = 400;
    const MAX_RANGE = 200;

    let factor;
    if (level === 1) {
      factor = 0.0;
    } else if (level === 2) {
      factor = 0.25;
    } else {
      const t = (level - 2) / (this.level_targets.length - 2);
      factor = 0.25 + 0.75 * t;
    }

    const base = MIN_BASE - (MIN_BASE - MAX_BASE) * factor;
    const range = MIN_RANGE - (MIN_RANGE - MAX_RANGE) * factor;

    return Math.random() * range + base;
  }

  animateLoadBar() {
    const sidebar = this.renderRoot.querySelector(".shell-sidebar");
    if (sidebar) {
      sidebar.classList.remove("level-up-flash");

      void sidebar.offsetWidth;
      sidebar.classList.add("level-up-flash");

      setTimeout(() => {
        sidebar.classList.remove("level-up-flash");
      }, 1200);
    }
  }

  levelUp() {
    this.level = this.level + 1;
    this.molesWhacked = 0;

    this.sounds.play("levelup");

    if (this._reachedMax()) {
      this._winGame();
      return;
    }

    this.animateLoadBar();

    this.timeLeft = GAME_DURATION + 4 * this.level;
  }

  getHideDelay(level) {
    const MIN_BASE = 1800;
    const MAX_BASE = 850;
    const MIN_RANGE = 600;
    const MAX_RANGE = 300;

    const t = this._getLevelProgress(level);
    const curvedT = Math.pow(t, 1.5);

    const base = MIN_BASE - (MIN_BASE - MAX_BASE) * curvedT;
    const range = MIN_RANGE - (MIN_RANGE - MAX_RANGE) * curvedT;

    return Math.random() * range + base;
  }

  _dead_zone() {
    if (this.playing && this.deadzoneAlert) {
      if ((!this.playing && this.gameOver) || this.won) return;
      if (!this.sounds.isPlaying("alarm")) {
        this.sounds.play("alarm", 0.5);
      }
      return html`
        <div class="deadzone-alarm">
          <span class="deadzone-text">TOO CLOSE! STEP BACK!!</span>
          <div class="deadzone-icon"></div>
        </div>
      `;
    }
    if (this.sounds.isPlaying("alarm")) {
      this.sounds.stop("alarm");
    }
  }

  render() {
    return html`
      <div class="shell-container">
        <div class="game-shell">
          ${this._dead_zone()}
          ${this.playing
            ? html`
                ${this.loadBar()}
                <header class="stats">
                  <div class="stat-block left">
                    <span class="stat-label">Current Score</span>
                    <div class="score-stats">
                      <div class="stat-value score">
                        ${formatScore(this.score)}
                      </div>
                      ${this.streak >= 2
                        ? html`<div
                            class="combo-badge ${this.streak < 4
                              ? "cool"
                              : this.streak < 8
                                ? "warm"
                                : "hot"}"
                          >
                            ×${getMultiplier(this.streak)} COMBO
                          </div>`
                        : ""}
                    </div>
                    <div class="mole-progress">
                      <span
                        class="moles-left ${this.progressPenalty
                          ? "penalty-flash"
                          : ""}"
                        >${this.level_targets[this.level - 1] -
                        this.molesWhacked}</span
                      >
                      to go!
                    </div>
                  </div>
                  <div class="stat-block right">
                    <span class="stat-label">Time Left</span>
                    <div class="stat-value time">
                      ${formatTime(this.timeLeft)}
                    </div>
                  </div>
                </header>
              `
            : html``}

          <main
            class="board-wrap"
            @pointermove=${this._onPointerMove}
            @pointerenter=${() => this._showHammer()}
            @pointerleave=${() => this._hideHammer()}
          >
            <div class="board">
              ${HOLE_INDICES.map((i) => this._renderHole(i))}
            </div>
            <div class="blob blob-a"></div>
            <div class="blob blob-b"></div>

            <div class="decor decor-tree-1"></div>
            <div class="decor decor-tree-2"></div>
            <div class="decor decor-tree-3"></div>
            <div class="decor decor-bush-1"></div>
            <div class="decor decor-bush-2"></div>
            <div class="decor decor-bush-3"></div>
            <div class="decor decor-bush-4"></div>
          </main>

          ${hammerCursorTemplate()}

          <footer class="controls">
            ${!this.playing && !this.gameOver
              ? html`
                  <button class="start-btn" @click=${() => this.startGame()}>
                    <span>Start Whackin'</span>
                  </button>
                    
                    </span>
                  </div>
                `
              : ""}
            ${this.playing
              ? html`
                  <div class="hint">
                    <div class="dot pulse"></div>
                    <p>Whack the moles before they hide!</p>
                    <div class="dot pulse"></div>
                  </div>
                `
              : ""}
            ${!this.playing && !this.gameOver
              ? html`
                  <div class="hint">
                    <div class="dot faded"></div>
                    <p>The friendliest moles in the neighborhood.</p>
                    <div class="dot faded"></div>
                  </div>
                `
              : ""}
          </footer>

          ${this.gameOver
            ? html`
                <div class="overlay">
                  <div class="overlay-card">
                    <h2>${this.won ? "You Win!" : "Great Harvest!"}</h2>
                    <p class="subtitle">
                      ${this.won
                        ? `You cleared all ${this.level_targets.length} levels! Final tally:`
                        : html`You bashed ${this.whackedTotal} moles back into
                          their cozy tunnels.`}
                    </p>
                    <div class="final-score">${formatScore(this.score)}</div>
                    <button class="play-again" @click=${() => this.startGame()}>
                      Play Again
                    </button>
                    <div class="dot faded"></div>
                    <button class="play-again" @click=${() => this.menu()}>
                      Menu
                    </button>
                  </div>
                </div>
              `
            : ""}
          ${this.countdownVal >= 0
            ? html`
                <div class="overlay countdown-overlay">
                  <div
                    class="countdown-number ${this.countdownVal === 0
                      ? "go"
                      : ""}"
                  >
                    ${this.countdownVal === 0 ? "GO!" : this.countdownVal}
                  </div>
                </div>
              `
            : ""}

          <div class="bg-blobs">
            <div class="bg-blob-1"></div>
            <div class="bg-blob-2"></div>
          </div>
        </div>
      </div>
    `;
  }

  _renderHole(i) {
    const isActive = this.activeHoles.has(i);
    const isBomb = this.bombHoles.has(i);
    const hitData = this.hitEffects[i];
    const isHit = Boolean(this.hitEffects[i]);
    const isBombHit = isHit && hitData.isBomb;
    const isEscaping = this._escapingHoles?.has(i);
    const moleClass = `mole${isActive && !isBomb ? " up" : ""}${isHit && !isBombHit ? " hit" : ""}${isEscaping ? " escaping" : ""}`;

    return html`
      <button
        class="hole"
        ?disabled=${!isActive}
        aria-label=${isActive ? "Whack the mole" : "Empty hole"}
        @click=${() => this.whack(i)}
        @mouseenter=${() => {
          if (this.mode2D) {
            return;
          }
          this.whack(i);
        }}
      >
        <div class="hole-inner">
          ${isBomb
            ? html`
                <div class="bomb">
                  <img src="./media/bomb.png" alt="Bomb" />
                </div>
              `
            : ""}

          <div class=${moleClass}>
            <div class="eyes"><span></span><span></span></div>
            <div class="nose"></div>
          </div>

          ${isHit && !isBombHit
            ? html`
                <div class="dust">
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                </div>
                <div class="score-float">
                  +${this._hitPoints[i] || POINTS_PER_HIT}
                </div>
              `
            : ""}
          ${isBombHit
            ? html`
                <div class="dust bomb-dust">
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                </div>
                <div class="bomb-score-float">-20</div>
              `
            : ""}
        </div>
      </button>
    `;
  }
}

customElements.define("canvas-frame", Canvas);*/
/*import { LitElement, html, css } from "lit";
import { canvasStyles } from "./canvas-styles.js";
import "./scoreboard.js";
import { hammerCursorTemplate } from "./hammer-cursor.js";
import { SoundManager } from "./sound-manager.js";

var GAME_DURATION = 30;
var TOTAL_HOLES = 9;
var POINTS_PER_HIT = 10;
var BOMB_PENALTY = 20;
var HOLE_INDICES = Array.from({ length: TOTAL_HOLES }, (_, i) => i);

var MULTIPLIER_TIERS = [
  { streak: 15, mult: 20 },
  { streak: 8, mult: 15 },
  { streak: 4, mult: 6 },
  { streak: 3, mult: 3 },
  { streak: 2, mult: 2 },
  { streak: 0, mult: 1 },
];

function getMultiplier(streak) {
  return MULTIPLIER_TIERS.find((t) => streak >= t.streak).mult;
}

function getBombChance(level) {
  if (level <= 1) return 0;
  const MIN_CHANCE = 0.05;
  const MAX_CHANCE = 0.2;

  const t = Math.min(1, Math.max(0, (level - 2) / 3));
  return MIN_CHANCE + (MAX_CHANCE - MIN_CHANCE) * Math.pow(t, 1.5);
}

function formatTime(seconds) {
  const clamped = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function formatScore(score) {
  return score.toLocaleString();
}

class Canvas extends LitElement {
  static properties = {
    level: { type: Number, state: true },
    score: { type: Number, state: true },
    level_targets: { type: [Number], state: true },
    molesWhacked: { type: Number, state: true },
    whackedTotal: { type: Number, state: true },
    timeLeft: { type: Number, state: true },
    mode2D: { type: Boolean, state: false },
    playing: { type: Boolean, state: true },
    nextLevel: { type: Boolean, state: true },
    gameOver: { type: Boolean, state: true },
    activeHoles: { type: Object, state: true },
    bombHoles: { type: Object, state: true },
    hitEffects: { type: Object, state: true },
    countdownVal: { type: Number, state: true },
    streak: { type: Number, state: true },
    won: { type: Boolean, state: true },
    deadzoneAlert: { type: Boolean, state: true },
    progressPenalty: { type: Boolean, state: true },
  };

  constructor() {
    super();
    this.level = 1;
    this.score = 0;
    this.level_targets = [10, 15, 25, 35, 45];
    this.molesWhacked = 0;
    this.whackedTotal = 0;
    this.timeLeft = GAME_DURATION;

    this.mode2D = false;
    this.playing = false;
    this.nextLevel = false;
    this.gameOver = false;
    this.activeHoles = new Set();
    this.bombHoles = new Set();
    this.hitEffects = {};
    this._hitPoints = {};
    this.countdownVal = -1;
    this.deadzoneAlert = false;

    this.progressPenalty = false;
    this._penaltyTimeout = null;

    this._tickInterval = null;
    this._spawnTimeout = null;
    this._hideTimeouts = new Set();
    this._hitTimeouts = new Set();

    this._hammerOuter = null;
    this._hammerIcon = null;
    this._onPointerMove = (e) => this._updateHammerPosition(e);

    this.sounds = new SoundManager();
    this.sounds.loadSounds({
      escape: "./fx/escape.wav",
      explode: "./fx/explode.wav",
      hit: "./fx/hit.wav",
      levelup: "./fx/levelup3.wav",
      pop: "./fx/pop.wav",
      countdown: "./fx/countdown.wav",
      go: "./fx/GO.wav",
    });
  }

  static styles = canvasStyles;

  firstUpdated() {
    this._hammerOuter = this.renderRoot.getElementById("hammer");
    this._hammerIcon = this.renderRoot.getElementById("hammer-icon");
    this._hammerIcon?.addEventListener("animationend", () => {
      this._hammerIcon.classList.remove("swing");
    });
  }

  _getLevelProgress(level) {
    const MAX_LEVEL = this.level_targets.length; // 5
    return Math.min(1, Math.max(0, (level - 1) / (MAX_LEVEL - 1)));
  }

  connectedCallback() {
    super.connectedCallback();
    this._initWebSocket();

    const unlockAll = () => {
      this.sounds.unlock();
      window.removeEventListener("pointerdown", unlockAll);
      window.removeEventListener("keydown", unlockAll);
    };
    window.addEventListener("pointerdown", unlockAll);
    window.addEventListener("keydown", unlockAll);
  }

  _initWebSocket() {
    // Connect to your local server running on port 8080
    this._ws = new WebSocket("ws://192.168.4.1:8080");

    this._ws.onopen = () => {
      console.log("🎮 Connected to local Whack-A-Mole ESP32 Server!");
    };

    this._ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);

        if (data.deadzone !== undefined) {
          this.deadzoneAlert = Boolean(data.deadzone);
        }
        // console.log(performance.now());

        // Expected payload format from ESP32: { "col": 0..2, "row": 1..3 }
        if (data.col !== undefined && data.row !== undefined) {
          const holeIndex = (data.row - 1) * 3 + data.col;

          console.log(
            `⚡ ESP32 Sensor Hit! Col: ${data.col}, Row: ${data.row} -> Hole Index: ${holeIndex}`,
          );

          this._moveHammerToHole(holeIndex);

          // Directly trigger Lit whack function
          this.whack(holeIndex);
        }
      } catch (err) {
        console.error("Failed to parse WebSocket message:", err);
      }
    };

    this._ws.onclose = () => {
      console.warn("WebSocket disconnected. Retrying in 3 seconds...");
      setTimeout(() => this._initWebSocket(), 3000);
    };
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this._clearAllTimers();
    if (this._ws) this._ws.close();
  }

  _updateHammerPosition(e) {
    if (!this._hammerOuter) return;
    this._hammerOuter.style.transform = `translate3d(${e.clientX + 20}px, ${e.clientY + 40}px, 0)`;
  }

  _showHammer() {
    this._hammerIcon?.classList.add("visible");
  }

  _hideHammer() {
    this._hammerIcon?.classList.remove("visible");
  }

  _swingHammer() {
    if (!this._hammerIcon || !this.playing) return;
    this._hammerIcon.classList.remove("swing");

    void this._hammerIcon.offsetWidth;
    this._hammerIcon.classList.add("swing");
  }

  _clearAllTimers() {
    clearInterval(this._tickInterval);
    clearTimeout(this._spawnTimeout);
    this._hideTimeouts.forEach((t) => clearTimeout(t));
    this._hitTimeouts.forEach((t) => clearTimeout(t));
    this._hideTimeouts.clear();
    this._hitTimeouts.clear();

    const boardNode = this.renderRoot?.querySelector(".board");
    boardNode?.classList.remove("shake");
    clearTimeout(this._penaltyTimeout);
    this.progressPenalty = false;
  }

  startGame() {
    this._clearAllTimers();
    this.score = 0;
    this.level = 1;
    this.streak = 0;
    this.molesWhacked = 0;
    this.whackedTotal = 0;
    this.timeLeft = GAME_DURATION;
    this.activeHoles = new Set();
    this.hitEffects = {};
    this.bombHoles = new Set();
    this.gameOver = false;
    this.won = false;
    this.playing = true;

    this._tickInterval = setInterval(() => this._tick(), 1000);
    this._spawnTimeout = setTimeout(() => this._spawnMole(), 400);

    this.sounds.unlock();
  }

  _switchMode() {
    this.mode2D = !this.mode2D;
    this.dispatchEvent(
      new CustomEvent("toggle-change", {
        detail: { checked: this.mode2D },
        bubbles: true,
        composed: true,
      }),
    );
  }

  menu() {
    this._clearAllTimers();
    this.score = 0;
    this.gameOver = false;
    this.playing = false;
    this.won = false;
    this.level = 1;
    this.streak = 0;
    this.activeHoles = new Set();
    this.bombHoles = new Set();
    this.hitEffects = {};
    this.molesWhacked = 0;
    this.whackedTotal = 0;
  }

  _countdownTick() {
    if (this.countdownVal > 0) {
      this.countdownVal -= 1;

      if (this.countdownVal === 0) {
        this.sounds.play("go");
      } else {
        this.sounds.play("countdown");
      }
    } else {
      clearInterval(this._tickInterval);
      this.countdownVal = -1;

      this._tickInterval = setInterval(() => this._tick(), 1000);
      this._spawnTimeout = setTimeout(() => this._spawnMole(), 400);
    }
  }

  _tick() {
    const next = this.timeLeft - 1;
    if (next <= 0) {
      this.timeLeft = 0;
      this._endGame();
    } else {
      this.timeLeft = next;
    }
  }

  _endGame() {
    this.playing = false;
    this.activeHoles = new Set();
    this.bombHoles = new Set();
    this.hitEffects = {};
    this.gameOver = true;
    this.streak = 0;
    this._clearAllTimers();
  }

  _winGame() {
    this.playing = false;
    this.activeHoles = new Set();
    this.bombHoles = new Set();
    this.hitEffects = {};
    this.won = true;
    this.gameOver = true;
    this.streak = 0;
    this._clearAllTimers();
  }

  _spawnMole() {
    if (!this.playing || this.nextLevel) return;

    if (this.activeHoles.size < TOTAL_HOLES) {
      const inactive = HOLE_INDICES.filter((i) => !this.activeHoles.has(i));
      if (inactive.length > 0) {
        const hole = inactive[Math.floor(Math.random() * inactive.length)];
        const next = new Set(this.activeHoles);
        next.add(hole);
        this.activeHoles = next;

        // Randomly add a bomb hole with a certain chance
        if (Math.random() < getBombChance(this.level)) {
          const nextBombs = new Set(this.bombHoles);
          nextBombs.add(hole);
          this.bombHoles = nextBombs;
        }
      }
      this.sounds.play("pop");
    }

    const hideDelay = this.getHideDelay(this.level);
    const hideTimer = setTimeout(() => {
      this._hideTimeouts.delete(hideTimer);
      if (!this.playing || this.nextLevel) return;

      const next = new Set();
      const nextBombs = new Set();

      const escapeChance = this.getEscapeChance(this.level);

      this.activeHoles.forEach((h) => {
        const isBomb = this.bombHoles.has(h);

        if (isBomb) {
          return;
        }

        if (Math.random() >= escapeChance) {
          next.add(h);
        } else {
          this._escapingHoles = this._escapingHoles || new Set();
          this._escapingHoles.add(h);
          this.streak = 0; // combo broken

          this.sounds.play("escape");

          setTimeout(() => this._escapingHoles?.delete(h), 400);
        }
      });
      this.activeHoles = next;
      this.bombHoles = nextBombs;
    }, hideDelay);
    this._hideTimeouts.add(hideTimer);

    // Schedule the next spawn tick
    const nextSpawnDelay = this.getSpawnDelay(this.level);
    this._spawnTimeout = setTimeout(() => this._spawnMole(), nextSpawnDelay);
  }

  _screenShake() {
    const boardNode = this.renderRoot.querySelector(".board");
    if (boardNode) {
      boardNode.classList.remove("shake");
      void boardNode.offsetWidth; // Force reflow
      boardNode.classList.add("shake");

      // Clean up when animation finishes
      boardNode.addEventListener(
        "animationend",
        () => {
          boardNode.classList.remove("shake");
        },
        { once: true },
      );
    }
  }

  _shakeSidebar() {
    const sidebar = this.renderRoot.querySelector(".shell-sidebar");
    if (sidebar) {
      sidebar.classList.remove("shake-penalty");
      void sidebar.offsetWidth; // Force reflow
      sidebar.classList.add("shake-penalty");

      sidebar.addEventListener(
        "animationend",
        () => sidebar.classList.remove("shake-penalty"),
        { once: true },
      );
    }
  }

  whack(holeIndex) {
    if (this._reachedMax()) this._winGame();
    if (
      !this.playing ||
      !this.activeHoles.has(holeIndex) ||
      this.nextLevel ||
      this.countdownVal >= 0
    )
      return;

    const isBomb = this.bombHoles.has(holeIndex);

    const holes = this.renderRoot.querySelectorAll(".hole");
    const targetHole = holes[holeIndex];

    if (targetHole && this._hammerOuter) {
      // Get rect safely even if hole button is currently rendering transition
      const rect = targetHole.getBoundingClientRect();

      if (rect.width > 0 && rect.height > 0) {
        const targetX = rect.left + rect.width / 2;
        const targetY = rect.top + rect.height / 2;

        this._hammerOuter.style.transform = `translate3d(${targetX}px, ${targetY}px, 0)`;
        this._showHammer();
      }
    }

    this._swingHammer();

    // Bomb hit
    if (isBomb) {
      const nextHoles = new Set(this.activeHoles);
      nextHoles.delete(holeIndex);
      this.activeHoles = nextHoles;

      // Bomb penalty
      this.score = Math.max(0, this.score - BOMB_PENALTY);
      this.molesWhacked = Math.max(0, this.molesWhacked - 2);

      // Bomb breaks the combo
      this.streak = 0;

      // Screen shake feedback
      this._screenShake();
      this._shakeSidebar();

      this.sounds.play("explode");

      // Trigger red flash on the remaining count
      this.progressPenalty = false;
      clearTimeout(this._penaltyTimeout);

      // Force reflow/state re-render for rapid consecutive hits
      this.updateComplete.then(() => {
        this.progressPenalty = true;
        this._penaltyTimeout = setTimeout(() => {
          this.progressPenalty = false;
        }, 600);
      });

      this.hitEffects = {
        ...this.hitEffects,
        [holeIndex]: { time: Date.now(), isBomb: true },
      };

      const bombTimer = setTimeout(() => {
        this._hitTimeouts.delete(bombTimer);

        const nextBombs = new Set(this.bombHoles);
        nextBombs.delete(holeIndex);
        this.bombHoles = nextBombs;

        const rest = { ...this.hitEffects };
        delete rest[holeIndex];
        this.hitEffects = rest;
      }, 800);

      this._hitTimeouts.add(bombTimer);

      return;
    }
    this.sounds.play("hit");

    const nextHoles = new Set(this.activeHoles);
    nextHoles.delete(holeIndex);
    this.activeHoles = nextHoles;

    this.streak += 1;
    this.molesWhacked += 1;
    this.whackedTotal += 1;

    const multiplier = getMultiplier(this.streak);
    const points = POINTS_PER_HIT * multiplier;

    this.score = this.score + points;

    this._hitPoints[holeIndex] = points;

    this.updateComplete.then(() => this._pulseCombo());

    this.hitEffects = {
      ...this.hitEffects,
      [holeIndex]: Date.now(),
      points: points,
    };
    if (
      this.level <= this.level_targets.length &&
      this.molesWhacked >= this.level_targets[this.level - 1]
    ) {
      this.nextLevel = true;
    }

    const hitTimer = setTimeout(() => {
      this._hitTimeouts.delete(hitTimer);
      const rest = { ...this.hitEffects };
      delete rest[holeIndex];
      this.hitEffects = rest;
      delete this._hitPoints[holeIndex];
    }, 800);
    this._hitTimeouts.add(hitTimer);
  }

  _moveHammerToHole(holeIndex) {
    const holes = this.renderRoot.querySelectorAll(".hole");
    const targetHole = holes[holeIndex];

    if (targetHole && this._hammerOuter) {
      const rect = targetHole.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const targetX = rect.left + rect.width / 2;
        const targetY = rect.top + rect.height / 2;

        this._hammerOuter.style.transform = `translate3d(${targetX}px, ${targetY}px, 0)`;
        this._showHammer();
      }
    }
  }

  _reachedMax() {
    return this.level > this.level_targets.length;
  }

  _pulseCombo() {
    const badge = this.renderRoot.querySelector(".combo-badge");
    if (!badge) return;
    badge.classList.remove("combo-pop");
    // force layout reflow to restart animations quickly
    badge.offsetWidth;
    badge.classList.add("combo-pop");
  }

  loadBar() {
    if (!this.playing) {
      this._clearAllTimers();
      this.nextLevel = false;
    }

    if (this.nextLevel) {
      this.levelUp();
      this.nextLevel = false;

      if (this.gameOver) {
        return this.loadBar();
      }

      clearInterval(this._tickInterval);
      clearTimeout(this._spawnTimeout);
      this.activeHoles = new Set();

      this.countdownVal = 3;

      this._tickInterval = setInterval(() => {
        this._countdownTick();
      }, 1000);
    }

    return html`<div class="shell-sidebar">
      <div class="level-placeholder">${this.level}</div>
      <score-board
        .score=${this.molesWhacked}
        .target=${this.level_targets[this.level - 1]}
      ></score-board>
    </div>`;
  }

  getEscapeChance(level) {
    const MIN_CHANCE = 0.03;
    const MAX_CHANCE = 0.2;
    const t = this._getLevelProgress(level);

    return MIN_CHANCE + (MAX_CHANCE - MIN_CHANCE) * Math.pow(t, 2);
  }

  getSpawnDelay(level) {
    const MIN_BASE = 1000;
    const MAX_BASE = 400;
    const MIN_RANGE = 400;
    const MAX_RANGE = 200;

    let factor;
    if (level === 1) {
      factor = 0.0;
    } else if (level === 2) {
      factor = 0.25;
    } else {
      const t = (level - 2) / (this.level_targets.length - 2);
      factor = 0.25 + 0.75 * t;
    }

    const base = MIN_BASE - (MIN_BASE - MAX_BASE) * factor;
    const range = MIN_RANGE - (MIN_RANGE - MAX_RANGE) * factor;

    return Math.random() * range + base;
  }

  animateLoadBar() {
    const sidebar = this.renderRoot.querySelector(".shell-sidebar");
    if (sidebar) {
      sidebar.classList.remove("level-up-flash");

      void sidebar.offsetWidth;
      sidebar.classList.add("level-up-flash");

      setTimeout(() => {
        sidebar.classList.remove("level-up-flash");
      }, 1200);
    }
  }

  levelUp() {
    this.level = this.level + 1;
    this.molesWhacked = 0;

    this.sounds.play("levelup");

    if (this._reachedMax()) {
      this._winGame();
      return;
    }

    this.animateLoadBar();

    this.timeLeft = GAME_DURATION + 4 * this.level;
  }

  getHideDelay(level) {
    const MIN_BASE = 1800;
    const MAX_BASE = 850;
    const MIN_RANGE = 600;
    const MAX_RANGE = 300;

    const t = this._getLevelProgress(level);
    const curvedT = Math.pow(t, 1.5);

    const base = MIN_BASE - (MIN_BASE - MAX_BASE) * curvedT;
    const range = MIN_RANGE - (MIN_RANGE - MAX_RANGE) * curvedT;

    return Math.random() * range + base;
  }

  _dead_zone() {
    if (this.playing && this.deadzoneAlert) {
      if ((!this.playing && this.gameOver) || this.won) return;
      if (!this.sounds.isPlaying("alarm")) {
        this.sounds.play("alarm", 0.5);
      }
      return html`
        <div class="deadzone-alarm">
          <span class="deadzone-text">TOO CLOSE! STEP BACK!!</span>
          <div class="deadzone-icon"></div>
        </div>
      `;
    }
    if (this.sounds.isPlaying("alarm")) {
      this.sounds.stop("alarm");
    }
  }

  render() {
    return html`
      <div class="shell-container">
        <div class="game-shell">
          ${this._dead_zone()}
          ${this.playing
            ? html`
                ${this.loadBar()}
                <header class="stats">
                  <div class="stat-block left">
                    <span class="stat-label">Current Score</span>
                    <div class="score-stats">
                      <div class="stat-value score">
                        ${formatScore(this.score)}
                      </div>
                      ${this.streak >= 2
                        ? html`<div
                            class="combo-badge ${this.streak < 4
                              ? "cool"
                              : this.streak < 8
                                ? "warm"
                                : "hot"}"
                          >
                            ×${getMultiplier(this.streak)} COMBO
                          </div>`
                        : ""}
                    </div>
                    <div class="mole-progress">
                      <span
                        class="moles-left ${this.progressPenalty
                          ? "penalty-flash"
                          : ""}"
                        >${this.level_targets[this.level - 1] -
                        this.molesWhacked}</span
                      >
                      to go!
                    </div>
                  </div>
                  <div class="stat-block right">
                    <span class="stat-label">Time Left</span>
                    <div class="stat-value time">
                      ${formatTime(this.timeLeft)}
                    </div>
                  </div>
                </header>
              `
            : html``}

          <main
            class="board-wrap"
            @pointermove=${this._onPointerMove}
            @pointerenter=${() => this._showHammer()}
            @pointerleave=${() => this._hideHammer()}
          >
            <div class="board">
              ${HOLE_INDICES.map((i) => this._renderHole(i))}
            </div>
            <div class="blob blob-a"></div>
            <div class="blob blob-b"></div>

            <div class="decor decor-tree-1"></div>
            <div class="decor decor-tree-2"></div>
            <div class="decor decor-tree-3"></div>
            <div class="decor decor-bush-1"></div>
            <div class="decor decor-bush-2"></div>
            <div class="decor decor-bush-3"></div>
            <div class="decor decor-bush-4"></div>
          </main>

          ${hammerCursorTemplate()}

          <footer class="controls">
            ${!this.playing && !this.gameOver
              ? html`
                  <button class="start-btn" @click=${() => this.startGame()}>
                    <span>Start Whackin'</span>
                  </button>
                    
                    </span>
                  </div>
                `
              : ""}
            ${this.playing
              ? html`
                  <div class="hint">
                    <div class="dot pulse"></div>
                    <p>Whack the moles before they hide!</p>
                    <div class="dot pulse"></div>
                  </div>
                `
              : ""}
            ${!this.playing && !this.gameOver
              ? html`
                  <div class="hint">
                    <div class="dot faded"></div>
                    <p>The friendliest moles in the neighborhood.</p>
                    <div class="dot faded"></div>
                  </div>
                `
              : ""}
          </footer>

          ${this.gameOver
            ? html`
                <div class="overlay">
                  <div class="overlay-card">
                    <h2>${this.won ? "You Win!" : "Great Harvest!"}</h2>
                    <p class="subtitle">
                      ${this.won
                        ? `You cleared all ${this.level_targets.length} levels! Final tally:`
                        : html`You bashed ${this.whackedTotal} moles back into
                          their cozy tunnels.`}
                    </p>
                    <div class="final-score">${formatScore(this.score)}</div>
                    <button class="play-again" @click=${() => this.startGame()}>
                      Play Again
                    </button>
                    <div class="dot faded"></div>
                    <button class="play-again" @click=${() => this.menu()}>
                      Menu
                    </button>
                  </div>
                </div>
              `
            : ""}
          ${this.countdownVal >= 0
            ? html`
                <div class="overlay countdown-overlay">
                  <div
                    class="countdown-number ${this.countdownVal === 0
                      ? "go"
                      : ""}"
                  >
                    ${this.countdownVal === 0 ? "GO!" : this.countdownVal}
                  </div>
                </div>
              `
            : ""}

          <div class="bg-blobs">
            <div class="bg-blob-1"></div>
            <div class="bg-blob-2"></div>
          </div>
        </div>
      </div>
    `;
  }

  _renderHole(i) {
    const isActive = this.activeHoles.has(i);
    const isBomb = this.bombHoles.has(i);
    const hitData = this.hitEffects[i];
    const isHit = Boolean(this.hitEffects[i]);
    const isBombHit = isHit && hitData.isBomb;
    const isEscaping = this._escapingHoles?.has(i);
    const moleClass = `mole${isActive && !isBomb ? " up" : ""}${isHit && !isBombHit ? " hit" : ""}${isEscaping ? " escaping" : ""}`;

    return html`
      <button
        class="hole"
        ?disabled=${!isActive}
        aria-label=${isActive ? "Whack the mole" : "Empty hole"}
        @click=${() => this.whack(i)}
        @mouseenter=${() => {
          if (this.mode2D) {
            return;
          }
          this.whack(i);
        }}
      >
        <div class="hole-inner">
          ${isBomb
            ? html`
                <div class="bomb">
                  <img src="./media/bomb.png" alt="Bomb" />
                </div>
              `
            : ""}

          <div class=${moleClass}>
            <div class="eyes"><span></span><span></span></div>
            <div class="nose"></div>
          </div>

          ${isHit && !isBombHit
            ? html`
                <div class="dust">
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                </div>
                <div class="score-float">
                  +${this._hitPoints[i] || POINTS_PER_HIT}
                </div>
              `
            : ""}
          ${isBombHit
            ? html`
                <div class="dust bomb-dust">
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                </div>
                <div class="bomb-score-float">-20</div>
              `
            : ""}
        </div>
      </button>
    `;
  }
}

customElements.define("canvas-frame", Canvas);*/
