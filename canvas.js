import { LitElement, html, css } from "lit";
import { canvasStyles } from "./canvas-styles.js";
import "./scoreboard.js";
import { hammerCursorTemplate } from "./hammer-cursor.js";
import { createPlayerState, feedPlayerState, resetPlayerState, resolvePlayer } from "./player-state.js";
import { SoundManager } from "./sound-manager.js";

var GAME_DURATION = 30;
var TOTAL_HOLES = 9;
var POINTS_PER_HIT = 10;
var BOMB_PENALTY = 20;
var LINK_TIMEOUT_MS = 2000; // no hub message for this long = link lost
var HAMMER_MAX_CM = 190; // same cut-off as the Sensor Map: echoes beyond this are not the player
var HAMMER_FRESH_MS = 800; // a lane reading older than this no longer moves the hammer
var HAMMER_LANE_HOLD_MS = 1000; // keep following the same lane this long after it loses the player before switching
var HOLE_INDICES = Array.from({ length: TOTAL_HOLES }, (_, i) => i);

// Holes open up as levels go on: level 1 uses only the centre cross, then
// the corners unlock one per level until all 9 are in play at level 5.
var HOLE_UNLOCK_ORDER = [4, 1, 3, 5, 7, 0, 2, 6, 8];
var LEVEL_OPEN_HOLES = [5, 6, 7, 8, 9];

// Most moles allowed up at once per level. Every mole also leaves on its
// own timer (getHideDelay), so the board can never fill up with moles that
// are just waiting to be hit.
var LEVEL_MAX_MOLES = [2, 2, 3, 3, 4];

function levelIndex(level) {
  return Math.min(Math.max(level, 1), LEVEL_OPEN_HOLES.length) - 1;
}

function getOpenHoles(level) {
  return HOLE_UNLOCK_ORDER.slice(0, LEVEL_OPEN_HOLES[levelIndex(level)]);
}

function getMaxMoles(level) {
  return LEVEL_MAX_MOLES[levelIndex(level)];
}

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
    highScore: { type: Number, state: true },
    newBest: { type: Boolean, state: true },
    level_targets: { type: [Number], state: true },
    molesWhacked: { type: Number, state: true },
    whackedTotal: { type: Number, state: true },
    timeLeft: { type: Number, state: true },
    mode2D: { type: Boolean, state: false },
    playing: { type: Boolean, state: true },
    pausedGame: { type: Boolean, state: true },
    nextLevel: { type: Boolean, state: true },
    gameOver: { type: Boolean, state: true },
    activeHoles: { type: Object, state: true },
    bombHoles: { type: Object, state: true },
    helmetHoles: { type: Object, state: true },
    helmetHitHoles: { type: Object, state: true },
    hitEffects: { type: Object, state: true },
    countdownVal: { type: Number, state: true },
    streak: { type: Number, state: true },
    won: { type: Boolean, state: true },
    deadzoneAlert: { type: Boolean, state: true },
    progressPenalty: { type: Boolean, state: true },
    isSettingsOpen: { type: Boolean, state: true },
    isMuted: { type: Boolean, state: true },
    hubConnected: { type: Boolean, state: true },
  };

  constructor() {
    super();
    this.level = 1;
    this.score = 0;
    this.highScore = this.getHighScore();
    this.newBest = false;
    this.level_targets = [10, 15, 25, 35, 45];
    this.molesWhacked = 0;
    this.whackedTotal = 0;
    this.timeLeft = GAME_DURATION;

    this.mode2D = false;
    this.playing = false;
    this.pausedGame = false;
    this.nextLevel = false;
    this.gameOver = false;
    this.activeHoles = new Set();
    this.bombHoles = new Set();
    this.helmetHoles = new Set();
    this.helmetHitHoles = new Set();
    this.hitEffects = {};
    this._hitPoints = {};
    this.countdownVal = -1;
    this.deadzoneAlert = false;
    this.isSettingsOpen = false;
    this.isMuted = false;
    this.hubConnected = false;
    this._lastHubMsgAt = 0;
    this._linkWatchdog = null;

    this.progressPenalty = false;
    this._penaltyTimeout = null;

    this._tickInterval = null;
    this._spawnTimeout = null;
    this._hideTimeouts = new Set();
    this._hitTimeouts = new Set();
    this._moleTimers = new Map(); // hole index -> that mole's own hide timer

    this._hammerOuter = null;
    this._hammerIcon = null;
    this._onPointerMove = (e) => this._updateHammerPosition(e);

    // --- Hammer follows the player's live position (same data the Sensor Map
    // dot uses: the per-lane {col, dist} stream), not only whack events. ---
    this._player = createPlayerState(); // shared with the Sensor Map - see player-state.js
    this._hammerTarget = null; // { x, y } in screen px
    this._hammerPos = null; // current eased position
    this._hammerRaf = null;
    this._sensorHammerOn = false; // true while the sensor is driving the hammer

    this.sounds = new SoundManager();
    this.sounds.loadSounds({
      escape: "./fx/escape.wav",
      explode: "./fx/explode.wav",
      hit: "./fx/hit.wav",
      levelup: "./fx/level_up.wav",
      pop: "./fx/pop.wav",
      countdown: "./fx/countdown.wav",
      go: "./fx/GO_2.wav",
      alarm: "./fx/alarm.wav",
      helmet: "./fx/piratehat.wav",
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
    this._startLinkWatchdog();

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
      // Start the silence clock; the link only counts as up once the hub
      // actually sends something (see onmessage).
      this._lastHubMsgAt = performance.now();
    };

    this._ws.onmessage = (event) => {
      this._lastHubMsgAt = performance.now();
      if (!this.hubConnected) this._setHubConnected(true);
      try {
        const data = JSON.parse(event.data);

        if (data.deadzone !== undefined) {
          this.deadzoneAlert = Boolean(data.deadzone);
        }

        // Sensed location: the SAME shared state/logic the Sensor Map uses
        // (player-state.js), so the hammer and the map dot always show the same
        // lane, zone and distance.
        feedPlayerState(this._player, data);
        if (data.lock !== undefined || (data.col !== undefined && data.dist !== undefined)) {
          this._updateHammerTarget();
        }

        // Expected payload format from ESP32: { "col": 0..2, "row": 1..3 }
        // Row 0 is a board's "alive, nothing detected" heartbeat, not a hit.
        if (data.col !== undefined && data.row >= 1) {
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
      this._setHubConnected(false);
      setTimeout(() => this._initWebSocket(), 3000);
    };
  }

  // The hub streams its own lane's distance every ~80 ms and a heartbeat
  // every second, so 2 s of silence means the link is dead even if the
  // browser hasn't noticed yet (a powered-off hub can leave the socket
  // "open" for a long time). Drop that socket and reconnect straight away.
  _startLinkWatchdog() {
    clearInterval(this._linkWatchdog);
    this._linkWatchdog = setInterval(() => {
      this._expireHammer();
      if (this._ws?.readyState !== WebSocket.OPEN) return; // onclose retries
      if (performance.now() - this._lastHubMsgAt < LINK_TIMEOUT_MS) return;

      console.warn(
        "Hub silent for 2 s - treating link as lost, reconnecting...",
      );
      this._setHubConnected(false);
      const stale = this._ws;
      stale.onopen = stale.onmessage = stale.onclose = null;
      stale.close();
      this._initWebSocket();
    }, 500);
  }

  // Single place the link state changes. Losing the hub mid-game pauses it
  // (the player can't be tracked) and clears the dead-zone alarm so it
  // can't stay stuck on. Timestamps are logged for test T6.
  _setHubConnected(connected) {
    if (this.hubConnected === connected) return;
    this.hubConnected = connected;
    console.log(
      `[link] hub ${connected ? "connected" : "lost"} at t=${performance.now().toFixed(0)}ms`,
    );

    if (!connected) {
      this.deadzoneAlert = false;
      resetPlayerState(this._player); // no sensed location while the hub is lost
      if (this.playing && !this.pausedGame && !this.gameOver) {
        this.pauseGame();
      }
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this._clearAllTimers();
    clearInterval(this._linkWatchdog);
    if (this._hammerRaf) cancelAnimationFrame(this._hammerRaf);
    if (this._ws) this._ws.close();
  }

  // ---- Hammer follows the sensed location -------------------------------
  // resolvePlayer() is exactly what the Sensor Map dot uses: the lane the
  // firmware's lock is on, the zone (row) the game is using, and the sensed
  // distance kept inside that zone.
  _updateHammerTarget() {
    if (!this.playing || this.pausedGame || this.gameOver) return;
    const p = resolvePlayer(this._player);
    if (!p) return;
    const target = this._hammerTargetFor(p.lane, p.dist);
    if (!target) return;
    this._hammerTarget = target;
    this._sensorHammerOn = true;
    if (!this._hammerRaf) {
      this._hammerRaf = requestAnimationFrame(() => this._hammerFollow());
    }
  }

  _hammerTargetFor(col, dist) {
    const holes = this.renderRoot.querySelectorAll(".hole");
    if (holes.length < 9) return null;
    const centre = (i) => {
      const r = holes[i].getBoundingClientRect();
      return r.width > 0 && r.height > 0
        ? { x: r.left + r.width / 2, y: r.top + r.height / 2 }
        : null;
    };
    const r1 = centre(col); // row 1 (nearest, 60-100 cm)
    const r2 = centre(3 + col); // row 2 (100-140 cm)
    const r3 = centre(6 + col); // row 3 (140-190 cm)
    if (!r1 || !r2 || !r3) return null;

    const d = Math.min(Math.max(dist, 80), 165);
    const mix = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    return d <= 120 ? mix(r1, r2, (d - 80) / 40) : mix(r2, r3, (d - 120) / 45);
  }

  _hammerFollow() {
    this._hammerRaf = null;
    if (!this._hammerTarget || !this._hammerOuter) return;
    if (!this._hammerPos) this._hammerPos = { ...this._hammerTarget };

    const dx = this._hammerTarget.x - this._hammerPos.x;
    const dy = this._hammerTarget.y - this._hammerPos.y;
    this._hammerPos.x += dx * 0.25;
    this._hammerPos.y += dy * 0.25;
    this._hammerOuter.style.transform = `translate3d(${this._hammerPos.x}px, ${this._hammerPos.y}px, 0)`;
    this._showHammer();

    if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
      this._hammerRaf = requestAnimationFrame(() => this._hammerFollow());
    }
  }

  // Called every 500 ms: if the sensor was driving the hammer and the player
  // is gone (no fresh lane reading), hide it again.
  _expireHammer() {
    if (!this._sensorHammerOn) return;
    if (!resolvePlayer(this._player)) {
      this._sensorHammerOn = false;
      this._hammerTarget = null;
      this._hideHammer();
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
    this._moleTimers.clear();

    const boardNode = this.renderRoot?.querySelector(".board");
    boardNode?.classList.remove("shake");
    clearTimeout(this._penaltyTimeout);
    this.progressPenalty = false;
    this.countdownVal = -1;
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
    this.helmetHoles = new Set();
    this.helmetHitHoles = new Set();
    this.gameOver = false;
    this.won = false;
    this.playing = true;

    this._tickInterval = setInterval(() => this._tick(), 1000);
    this._spawnTimeout = setTimeout(() => this._spawnMole(), 400);

    this.sounds.unlock();

    this.highScore = this.getHighScore();
    this.newBest = false;
  }

  pauseGame() {
    this.pausedGame = !this.pausedGame;

    // Mid-countdown: stop the countdown on pause and restart it on resume, so
    // the current number gets a full second in step with its pop animation
    // (the overlay is re-created on resume). The countdown starts spawning
    // when it ends.
    if (this.countdownVal >= 0) {
      clearInterval(this._tickInterval);
      if (!this.pausedGame) {
        this._tickInterval = setInterval(() => this._countdownTick(), 1000);
      }
      return;
    }

    if (!this.pausedGame) {
      clearTimeout(this._spawnTimeout);
      const nextSpawnDelay = this.getSpawnDelay(this.level);
      this._spawnTimeout = setTimeout(() => this._spawnMole(), nextSpawnDelay);
    }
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
    this.helmetHoles = new Set();
    this.helmetHitHoles = new Set();
    this.hitEffects = {};
    this.molesWhacked = 0;
    this.whackedTotal = 0;
    this.pausedGame = false;
  }

  _countdownTick() {
    if (this.countdownVal > 0) {
      this.countdownVal -= 1;

      if (this.countdownVal === 0) {
        this.sounds.play("go", 0.8);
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
    if (this.pausedGame) return;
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
    this.pausedGame = false;
    this.streak = 0;
    this._clearAllTimers();
    this.saveScore(this.score);
  }

  _winGame() {
    this.playing = false;
    this.activeHoles = new Set();
    this.bombHoles = new Set();
    this.hitEffects = {};
    this.won = true;
    this.gameOver = true;
    this.pausedGame = false;
    this.streak = 0;
    this._clearAllTimers();
    this.saveScore(this.score);
  }

  _spawnMole() {
    if (!this.playing || this.nextLevel || this.pausedGame) return;

    if (this.activeHoles.size < getMaxMoles(this.level)) {
      // Skip holes still playing a hit animation so a new mole doesn't
      // pop up under the dust.
      const free = getOpenHoles(this.level).filter(
        (i) => !this.activeHoles.has(i) && !this.hitEffects[i],
      );
      if (free.length > 0) {
        const hole = free[Math.floor(Math.random() * free.length)];
        const next = new Set(this.activeHoles);
        next.add(hole);
        this.activeHoles = next;

        const isBomb = Math.random() < getBombChance(this.level);

        if (isBomb) {
          const nextBombs = new Set(this.bombHoles);
          nextBombs.add(hole);
          this.bombHoles = nextBombs;
        } else {
          // 20% chance for a mole to wear a pirate helmet
          const HELMET_CHANCE = 0.2;

          if (this.level >= 2 && Math.random() < HELMET_CHANCE) {
            const nextHelmets = new Set(this.helmetHoles);
            nextHelmets.add(hole);
            this.helmetHoles = nextHelmets;
          }
        }

        this._scheduleHide(hole);
        this.sounds.play("pop");
      }
    }

    // Schedule the next spawn tick
    const nextSpawnDelay = this.getSpawnDelay(this.level);
    this._spawnTimeout = setTimeout(() => this._spawnMole(), nextSpawnDelay);
  }

  // Each mole (or bomb) gets its own lifetime. When it runs out the mole
  // escapes, which breaks the combo; a bomb just disappears. If the mole was
  // whacked first, or the hole was cleared/reused, the timer no longer
  // matches _moleTimers and does nothing.
  _scheduleHide(hole) {
    const timer = setTimeout(() => {
      this._hideTimeouts.delete(timer);
      if (this._moleTimers.get(hole) !== timer) return;
      this._moleTimers.delete(hole);

      // Paused: keep the mole up and give it a fresh lifetime on resume.
      if (this.pausedGame) {
        this._scheduleHide(hole);
        return;
      }
      if (!this.playing || this.nextLevel || !this.activeHoles.has(hole)) {
        return;
      }

      const next = new Set(this.activeHoles);
      next.delete(hole);
      this.activeHoles = next;

      if (this.bombHoles.has(hole)) {
        const nextBombs = new Set(this.bombHoles);
        nextBombs.delete(hole);
        this.bombHoles = nextBombs;
        return;
      }

      this._escapingHoles = this._escapingHoles || new Set();
      this._escapingHoles.add(hole);
      this.streak = 0; // combo broken
      this.sounds.play("escape");
      setTimeout(() => this._escapingHoles?.delete(hole), 400);
    }, this.getHideDelay(this.level));

    this._moleTimers.set(hole, timer);
    this._hideTimeouts.add(timer);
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
      this.countdownVal >= 0 ||
      this.pausedGame
    )
      return;

    const isBomb = this.bombHoles.has(holeIndex);
    const isHelmet = this.helmetHoles.has(holeIndex);
    this._moleTimers.delete(holeIndex); // hit before its lifetime ran out

    const holes = this.renderRoot.querySelectorAll(".hole");
    const targetHole = holes[holeIndex];

    if (targetHole && this._hammerOuter) {
      // Get rect safely even if hole button is currently rendering transition
      const rect = targetHole.getBoundingClientRect();

      if (rect.width > 0 && rect.height > 0) {
        const targetX = rect.left + rect.width / 2;
        const targetY = rect.top + rect.height / 2;

        this._hammerOuter.style.transform = `translate3d(${targetX}px, ${targetY}px, 0)`;
        this._hammerPos = { x: targetX, y: targetY };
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
    // Helmet hit
    if (isHelmet) {
      // Remove the helmet from the mole
      const nextHelmets = new Set(this.helmetHoles);
      nextHelmets.delete(holeIndex);
      this.helmetHoles = nextHelmets;

      // Keep track of the helmet while it flies away
      const nextHelmetHit = new Set(this.helmetHitHoles);
      nextHelmetHit.add(holeIndex);
      this.helmetHitHoles = nextHelmetHit;

      // Play the pirate helmet sound
      this.sounds.play("helmet");

      // Remove the flying helmet after the animation
      const helmetTimer = setTimeout(() => {
        this.helmetHitHoles = new Set(
          [...this.helmetHitHoles].filter((i) => i !== holeIndex),
        );
      }, 450);

      this._hitTimeouts.add(helmetTimer);

      // IMPORTANT:
      // The mole stays active.
      // The player has to hit it again.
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
        this._hammerPos = { x: targetX, y: targetY };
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
      this.sounds.play("countdown");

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

  // A mole's lifetime (ms). This is now the only way an unhit mole leaves,
  // so level 1 gives a walking player time to step across one lane (~1 s)
  // plus sensor-to-screen latency, and later levels tighten it.
  getHideDelay(level) {
    const MIN_BASE = 2600;
    const MAX_BASE = 1200;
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
          <div class="deadzone-icon"></div>
          <span class="deadzone-text">TOO CLOSE! STEP BACK!!</span>
        </div>
      `;
    }
    if (this.sounds.isPlaying("alarm")) {
      this.sounds.stop("alarm");
    }
  }

  _toggleSettingsView() {
    this.isSettingsOpen = !this.isSettingsOpen;
  }

  _toggleSound() {
    this.isMuted = !this.isMuted;
    this.sounds.setVolume(this.isMuted ? 0 : 1);
  }

  _controlsSideBar() {
    return html`<div
      class="controls-sidebar ${this.isSettingsOpen ? "open" : "closed"}"
      @mouseenter=${() => this._hideHammer()}
      @mouseleave=${() => this._showHammer()}
    >
      ${this.isSettingsOpen
        ? html`<button
            class="collapse-settings-btn"
            @click=${() => this._toggleSettingsView()}
          ></button>`
        : ""}
      ${this.isSettingsOpen
        ? html`<div class="side-pane-view"><sensor-map></sensor-map></div>`
        : ""}
      <div class="controls-buttons">
        <div class="controls-column">
          ${!this.playing && !this.gameOver
            ? html`
                <button class="start-btn" @click=${() => this.startGame()}>
                  <span>Play!</span>
                </button>
              `
            : ""}
          ${this.playing && !this.gameOver
            ? html`
                <button class="settings-btn" @click=${() => this.pauseGame()}>
                  <span class="${!this.pausedGame ? "pause" : "play"}"></span>
                </button>
                <button class="settings-btn" @click=${() => this.menu()}>
                  <span class="stop"></span>
                </button>
              `
            : ""}
        </div>

        <div class="game-controls">
          ${!this.isSettingsOpen
            ? html`<button
                class="settings-sidebar-btn"
                @click=${() => this._toggleSettingsView()}
              ></button>`
            : ""}
          <span
            class="link-icon ${this.hubConnected ? "on" : "off"}"
            role="img"
            aria-label=${this.hubConnected
              ? "Sensor hub connected"
              : "Sensor hub disconnected"}
            title=${this.hubConnected
              ? "Sensor hub connected"
              : "Sensor hub disconnected"}
          ></span>
          <button
            class="sound-btn ${this.isMuted ? "off" : "on"}"
            @click=${() => this._toggleSound()}
          ></button>
        </div>
      </div>
    </div>`;
  }

  _footer() {
    return html`${this.playing
      ? html`
          <div class="hint">
            <div class="dot pulse"></div>
            <p>Whack the moles before they hide!</p>
            <div class="dot pulse"></div>
          </div>
        `
      : !this.playing && !this.gameOver
        ? html`
            <div class="hint">
              <div class="dot faded"></div>
              <p>The friendliest moles in the neighborhood.</p>
              <div class="dot faded"></div>
            </div>
          `
        : ""}`;
  }

  timeUrgentTick(e) {
    if (e.target !== e.currentTarget) return;
    if (this.timeLeft <= 10 && !this.pausedGame && this.playing) {
      this.sounds.play("countdown", 0.5);
    }
  }

  render() {
    return html`
      <div
        class="shell-container"
        @pointermove=${this._onPointerMove}
        @pointerenter=${() => this._showHammer()}
        @pointerleave=${() => this._hideHammer()}
      >
        ${this.pausedGame
          ? html`<div class="paused-overlay">
              <div>Paused</div>
              ${!this.hubConnected
                ? html`<div class="paused-reason">
                    Sensor hub disconnected - reconnecting...
                  </div>`
                : ""}
            </div>`
          : ""}
        ${this.playing ? this.loadBar() : ""}

        <div class="game-shell">
          ${this._dead_zone()}
          ${this.playing
            ? html`
                <header class="stats">
                  <div class="stat-block left">
                    <span class="stat-label"
                      >Score
                      <span
                        class="best ${this.score > this.highScore
                          ? "beaten"
                          : ""}"
                        >· Best
                        ${formatScore(
                          Math.max(this.score, this.highScore),
                        )}</span
                      ></span
                    >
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

                    <div
                      class=${(this.timeLeft <= 5
                        ? "stat-value time time-critical"
                        : this.timeLeft <= 10
                          ? "stat-value time time-warning"
                          : "stat-value time") +
                      (this.pausedGame ? " paused" : "")}
                      @animationstart=${this.timeUrgentTick}
                      @animationiteration=${this.timeUrgentTick}
                    >
                      ${formatTime(this.timeLeft)}
                    </div>
                  </div>
                </header>
              `
            : html``}

          <main class="board-wrap">
            <div class="board">
              ${HOLE_INDICES.map((i) => this._renderHole(i))}
            </div>
            <div class="blob blob-a"></div>
            <div class="blob blob-b"></div>

            <!--
          <div class="decor decor-tree-1"></div>
          <div class="decor decor-tree-2"></div>
          <div class="decor decor-tree-3"></div>
          <div class="decor decor-bush-1"></div>
          <div class="decor decor-bush-2"></div>
          <div class="decor decor-bush-3"></div>
          <div class="decor decor-bush-4"></div>
          -->
          </main>

          ${hammerCursorTemplate()} ${this._footer()}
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
                    <p class="final-best ${this.newBest ? "new" : ""}">
                      ${this.newBest
                        ? "New best!"
                        : `Best: ${formatScore(this.highScore)}`}
                    </p>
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
          ${this.countdownVal >= 0 && !this.pausedGame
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
        ${this._controlsSideBar()}
      </div>
    `;
  }

  getHighScore() {
    return Number(localStorage.getItem("previous_highscore")) || 0;
  }

  saveScore(score) {
    this.newBest = score > 0 && score > this.getHighScore();
    if (this.newBest) {
      localStorage.setItem("previous_highscore", String(score));
      this.highScore = score;
    }
  }

  _renderHole(i) {
    const isActive = this.activeHoles.has(i);
    const isBomb = this.bombHoles.has(i);
    const isHelmet = this.helmetHoles.has(i);
    const helmetHit = this.helmetHitHoles.has(i);
    const showHelmet = isHelmet || helmetHit;
    const hitData = this.hitEffects[i];
    const isHit = Boolean(this.hitEffects[i]);
    const isBombHit = isHit && hitData.isBomb;
    const isEscaping = this._escapingHoles?.has(i);
    const moleClass = `mole${isActive && !isBomb ? " up" : ""}${isHit && !isBombHit ? " hit" : ""}${isEscaping ? " escaping" : ""}`;
    const isLocked = this.playing && !getOpenHoles(this.level).includes(i);

    return html`
      <button
        class="hole${isLocked ? " locked" : ""}"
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
            ${showHelmet
              ? html`
                  <img
                    class="helmet ${helmetHit ? "helmet-hit" : ""}"
                    src="./media/pirate.png"
                    alt="Pirate Helmet"
                  />
                `
              : ""}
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
/*
import { LitElement, html, css } from "lit";
import { canvasStyles } from "./canvas-styles.js";
import "./scoreboard.js";
import { hammerCursorTemplate } from "./hammer-cursor.js";
import { SoundManager } from "./sound-manager.js";

var GAME_DURATION = 30;
var TOTAL_HOLES = 9;
var POINTS_PER_HIT = 10;
var BOMB_PENALTY = 20;
var LINK_TIMEOUT_MS = 2000; // no hub message for this long = link lost
var HAMMER_MAX_CM = 190; // same cut-off as the Sensor Map: echoes beyond this are not the player
var HAMMER_FRESH_MS = 800; // a lane reading older than this no longer moves the hammer
var HAMMER_LANE_HOLD_MS = 500; // keep following the same lane this long after it loses the player before switching
var HOLE_INDICES = Array.from({ length: TOTAL_HOLES }, (_, i) => i);

// Holes open up as levels go on: level 1 uses only the centre cross, then
// the corners unlock one per level until all 9 are in play at level 5.
var HOLE_UNLOCK_ORDER = [4, 1, 3, 5, 7, 0, 2, 6, 8];
var LEVEL_OPEN_HOLES = [5, 6, 7, 8, 9];

// Most moles allowed up at once per level. Every mole also leaves on its
// own timer (getHideDelay), so the board can never fill up with moles that
// are just waiting to be hit.
var LEVEL_MAX_MOLES = [2, 2, 3, 3, 4];

function levelIndex(level) {
  return Math.min(Math.max(level, 1), LEVEL_OPEN_HOLES.length) - 1;
}

function getOpenHoles(level) {
  return HOLE_UNLOCK_ORDER.slice(0, LEVEL_OPEN_HOLES[levelIndex(level)]);
}

function getMaxMoles(level) {
  return LEVEL_MAX_MOLES[levelIndex(level)];
}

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
    highScore: { type: Number, state: true },
    newBest: { type: Boolean, state: true },
    level_targets: { type: [Number], state: true },
    molesWhacked: { type: Number, state: true },
    whackedTotal: { type: Number, state: true },
    timeLeft: { type: Number, state: true },
    mode2D: { type: Boolean, state: false },
    playing: { type: Boolean, state: true },
    pausedGame: { type: Boolean, state: true },
    nextLevel: { type: Boolean, state: true },
    gameOver: { type: Boolean, state: true },
    activeHoles: { type: Object, state: true },
    bombHoles: { type: Object, state: true },
    helmetHoles: { type: Object, state: true },
    helmetHitHoles: { type: Object, state: true },
    hitEffects: { type: Object, state: true },
    countdownVal: { type: Number, state: true },
    streak: { type: Number, state: true },
    won: { type: Boolean, state: true },
    deadzoneAlert: { type: Boolean, state: true },
    progressPenalty: { type: Boolean, state: true },
    isSettingsOpen: { type: Boolean, state: true },
    isMuted: { type: Boolean, state: true },
    hubConnected: { type: Boolean, state: true },
  };

  constructor() {
    super();
    this.level = 1;
    this.score = 0;
    this.highScore = this.getHighScore();
    this.newBest = false;
    this.level_targets = [10, 15, 25, 35, 45];
    this.molesWhacked = 0;
    this.whackedTotal = 0;
    this.timeLeft = GAME_DURATION;

    this.mode2D = false;
    this.playing = false;
    this.pausedGame = false;
    this.nextLevel = false;
    this.gameOver = false;
    this.activeHoles = new Set();
    this.bombHoles = new Set();
    this.helmetHoles = new Set();
    this.helmetHitHoles = new Set();
    this.hitEffects = {};
    this._hitPoints = {};
    this.countdownVal = -1;
    this.deadzoneAlert = false;
    this.isSettingsOpen = false;
    this.isMuted = false;
    this.hubConnected = false;
    this._lastHubMsgAt = 0;
    this._linkWatchdog = null;

    this.progressPenalty = false;
    this._penaltyTimeout = null;

    this._tickInterval = null;
    this._spawnTimeout = null;
    this._hideTimeouts = new Set();
    this._hitTimeouts = new Set();
    this._moleTimers = new Map(); // hole index -> that mole's own hide timer

    this._hammerOuter = null;
    this._hammerIcon = null;
    this._onPointerMove = (e) => this._updateHammerPosition(e);

    // --- Hammer follows the player's live position (same data the Sensor Map
    // dot uses: the per-lane {col, dist} stream), not only whack events. ---
    this._laneDist = {}; // col -> { value (smoothed cm), ts (performance.now) }
    this._hammerTarget = null; // { x, y } in screen px
    this._hammerPos = null; // current eased position
    this._hammerRaf = null;
    this._sensorHammerOn = false; // true while the sensor is driving the hammer
    this._hammerLane = null; // lane the hammer is currently locked to
    this._hammerLaneLostAt = null; // when that lane last stopped reporting an echo

    this.sounds = new SoundManager();
    this.sounds.loadSounds({
      escape: "./fx/escape.wav",
      explode: "./fx/explode.wav",
      hit: "./fx/hit.wav",
      levelup: "./fx/level_up.wav",
      pop: "./fx/pop.wav",
      countdown: "./fx/countdown.wav",
      go: "./fx/GO_2.wav",
      alarm: "./fx/alarm.wav",
      helmet: "./fx/piratehat.wav",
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
    this._startLinkWatchdog();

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
      // Start the silence clock; the link only counts as up once the hub
      // actually sends something (see onmessage).
      this._lastHubMsgAt = performance.now();
    };

    this._ws.onmessage = (event) => {
      this._lastHubMsgAt = performance.now();
      if (!this.hubConnected) this._setHubConnected(true);
      try {
        const data = JSON.parse(event.data);

        if (data.deadzone !== undefined) {
          this.deadzoneAlert = Boolean(data.deadzone);
        }

        // Live distance stream: {col, dist} (no row) -> move the hammer to
        // where the player is standing, like the Sensor Map's red dot.
        if (data.col !== undefined && data.dist !== undefined) {
          this._noteLaneDistance(data.col, data.dist);
        }
        // console.log(performance.now());

        // Expected payload format from ESP32: { "col": 0..2, "row": 1..3 }
        // Row 0 is a board's "alive, nothing detected" heartbeat, not a hit.
        if (data.col !== undefined && data.row >= 1) {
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
      this._setHubConnected(false);
      setTimeout(() => this._initWebSocket(), 3000);
    };
  }

  // The hub streams its own lane's distance every ~80 ms and a heartbeat
  // every second, so 2 s of silence means the link is dead even if the
  // browser hasn't noticed yet (a powered-off hub can leave the socket
  // "open" for a long time). Drop that socket and reconnect straight away.
  _startLinkWatchdog() {
    clearInterval(this._linkWatchdog);
    this._linkWatchdog = setInterval(() => {
      this._expireHammer();
      if (this._ws?.readyState !== WebSocket.OPEN) return; // onclose retries
      if (performance.now() - this._lastHubMsgAt < LINK_TIMEOUT_MS) return;

      console.warn(
        "Hub silent for 2 s - treating link as lost, reconnecting...",
      );
      this._setHubConnected(false);
      const stale = this._ws;
      stale.onopen = stale.onmessage = stale.onclose = null;
      stale.close();
      this._initWebSocket();
    }, 500);
  }

  // Single place the link state changes. Losing the hub mid-game pauses it
  // (the player can't be tracked) and clears the dead-zone alarm so it
  // can't stay stuck on. Timestamps are logged for test T6.
  _setHubConnected(connected) {
    if (this.hubConnected === connected) return;
    this.hubConnected = connected;
    console.log(
      `[link] hub ${connected ? "connected" : "lost"} at t=${performance.now().toFixed(0)}ms`,
    );

    if (!connected) {
      this.deadzoneAlert = false;
      if (this.playing && !this.pausedGame && !this.gameOver) {
        this.pauseGame();
      }
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this._clearAllTimers();
    clearInterval(this._linkWatchdog);
    if (this._hammerRaf) cancelAnimationFrame(this._hammerRaf);
    if (this._ws) this._ws.close();
  }

  // ---- Hammer follows the live player position -------------------------
  // The Sensor Map draws a dot at the lane (column) of the closest detection
  // and at a height set by its distance. This does the same for the hammer:
  // x = that lane's column of holes, y = interpolated between the three hole
  // rows by distance (zone mid-points 80 / 120 / 165 cm match the firmware's
  // 60-100 / 100-140 / 140-190 cm zones).
  _noteLaneDistance(col, dist) {
    const now = performance.now();
    if (!(dist < HAMMER_MAX_CM)) {
      delete this._laneDist[col]; // 999 = no echo, or beyond the play area
    } else {
      const prev = this._laneDist[col];
      // light smoothing so sensor jitter (+/-1-2 cm) doesn't shake the hammer
      const value =
        prev && now - prev.ts < HAMMER_FRESH_MS
          ? prev.value + 0.4 * (dist - prev.value)
          : dist;
      this._laneDist[col] = { value, ts: now };
    }
    this._updateHammerTarget();
  }

  _updateHammerTarget() {
    if (!this.playing || this.pausedGame || this.gameOver) return;
    const now = performance.now();
    const fresh = (c) => {
      const e = this._laneDist[c];
      return e && now - e.ts <= HAMMER_FRESH_MS ? e : null;
    };

    // Lane hold: keep following the current lane while it still sees the
    // player. Only if it has lost them for HAMMER_LANE_HOLD_MS do we switch
    // to the closest other lane. (Without this, two lanes both seeing the
    // player at a boundary made the hammer flip between them.)
    let best = null;
    const cur = this._hammerLane !== null ? fresh(this._hammerLane) : null;
    if (cur) {
      best = { col: this._hammerLane, value: cur.value };
      this._hammerLaneLostAt = null;
    } else {
      if (this._hammerLane !== null) {
        if (this._hammerLaneLostAt === null) this._hammerLaneLostAt = now;
        if (now - this._hammerLaneLostAt < HAMMER_LANE_HOLD_MS) return; // hold position
      }
      for (const col of [0, 1, 2]) {
        const e = fresh(col);
        if (e && (!best || e.value < best.value)) best = { col, value: e.value };
      }
      this._hammerLane = best ? best.col : null;
      this._hammerLaneLostAt = null;
    }
    if (!best) return;

    const target = this._hammerTargetFor(best.col, best.value);
    if (!target) return;
    this._hammerTarget = target;
    this._sensorHammerOn = true;
    if (!this._hammerRaf) {
      this._hammerRaf = requestAnimationFrame(() => this._hammerFollow());
    }
  }

  _hammerTargetFor(col, dist) {
    const holes = this.renderRoot.querySelectorAll(".hole");
    if (holes.length < 9) return null;
    const centre = (i) => {
      const r = holes[i].getBoundingClientRect();
      return r.width > 0 && r.height > 0
        ? { x: r.left + r.width / 2, y: r.top + r.height / 2 }
        : null;
    };
    const r1 = centre(col); // row 1 (nearest, 60-100 cm)
    const r2 = centre(3 + col); // row 2 (100-140 cm)
    const r3 = centre(6 + col); // row 3 (140-190 cm)
    if (!r1 || !r2 || !r3) return null;

    const d = Math.min(Math.max(dist, 80), 165);
    const mix = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    return d <= 120 ? mix(r1, r2, (d - 80) / 40) : mix(r2, r3, (d - 120) / 45);
  }

  _hammerFollow() {
    this._hammerRaf = null;
    if (!this._hammerTarget || !this._hammerOuter) return;
    if (!this._hammerPos) this._hammerPos = { ...this._hammerTarget };

    const dx = this._hammerTarget.x - this._hammerPos.x;
    const dy = this._hammerTarget.y - this._hammerPos.y;
    this._hammerPos.x += dx * 0.25;
    this._hammerPos.y += dy * 0.25;
    this._hammerOuter.style.transform = `translate3d(${this._hammerPos.x}px, ${this._hammerPos.y}px, 0)`;
    this._showHammer();

    if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
      this._hammerRaf = requestAnimationFrame(() => this._hammerFollow());
    }
  }

  // Called every 500 ms: if the sensor was driving the hammer and the player
  // is gone (no fresh lane reading), hide it again.
  _expireHammer() {
    if (!this._sensorHammerOn) return;
    const now = performance.now();
    const fresh = [0, 1, 2].some((c) => {
      const e = this._laneDist[c];
      return e && now - e.ts <= HAMMER_FRESH_MS;
    });
    if (!fresh) {
      this._sensorHammerOn = false;
      this._hammerTarget = null;
      this._hideHammer();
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
    this._moleTimers.clear();

    const boardNode = this.renderRoot?.querySelector(".board");
    boardNode?.classList.remove("shake");
    clearTimeout(this._penaltyTimeout);
    this.progressPenalty = false;
    this.countdownVal = -1;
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
    this.helmetHoles = new Set();
    this.helmetHitHoles = new Set();
    this.gameOver = false;
    this.won = false;
    this.playing = true;

    this._tickInterval = setInterval(() => this._tick(), 1000);
    this._spawnTimeout = setTimeout(() => this._spawnMole(), 400);

    this.sounds.unlock();

    this.highScore = this.getHighScore();
    this.newBest = false;
  }

  pauseGame() {
    this.pausedGame = !this.pausedGame;

    // Mid-countdown: stop the countdown on pause and restart it on resume, so
    // the current number gets a full second in step with its pop animation
    // (the overlay is re-created on resume). The countdown starts spawning
    // when it ends.
    if (this.countdownVal >= 0) {
      clearInterval(this._tickInterval);
      if (!this.pausedGame) {
        this._tickInterval = setInterval(() => this._countdownTick(), 1000);
      }
      return;
    }

    if (!this.pausedGame) {
      clearTimeout(this._spawnTimeout);
      const nextSpawnDelay = this.getSpawnDelay(this.level);
      this._spawnTimeout = setTimeout(() => this._spawnMole(), nextSpawnDelay);
    }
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
    this.helmetHoles = new Set();
    this.helmetHitHoles = new Set();
    this.hitEffects = {};
    this.molesWhacked = 0;
    this.whackedTotal = 0;
    this.pausedGame = false;
  }

  _countdownTick() {
    if (this.countdownVal > 0) {
      this.countdownVal -= 1;

      if (this.countdownVal === 0) {
        this.sounds.play("go", 0.8);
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
    if (this.pausedGame) return;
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
    this.pausedGame = false;
    this.streak = 0;
    this._clearAllTimers();
    this.saveScore(this.score);
  }

  _winGame() {
    this.playing = false;
    this.activeHoles = new Set();
    this.bombHoles = new Set();
    this.hitEffects = {};
    this.won = true;
    this.gameOver = true;
    this.pausedGame = false;
    this.streak = 0;
    this._clearAllTimers();
    this.saveScore(this.score);
  }

  _spawnMole() {
    if (!this.playing || this.nextLevel || this.pausedGame) return;

    if (this.activeHoles.size < getMaxMoles(this.level)) {
      // Skip holes still playing a hit animation so a new mole doesn't
      // pop up under the dust.
      const free = getOpenHoles(this.level).filter(
        (i) => !this.activeHoles.has(i) && !this.hitEffects[i],
      );
      if (free.length > 0) {
        const hole = free[Math.floor(Math.random() * free.length)];
        const next = new Set(this.activeHoles);
        next.add(hole);
        this.activeHoles = next;

        const isBomb = Math.random() < getBombChance(this.level);

        if (isBomb) {
          const nextBombs = new Set(this.bombHoles);
          nextBombs.add(hole);
          this.bombHoles = nextBombs;
        } else {
          // 20% chance for a mole to wear a pirate helmet
          const HELMET_CHANCE = 0.2;

          if (this.level >= 2 && Math.random() < HELMET_CHANCE) {
            const nextHelmets = new Set(this.helmetHoles);
            nextHelmets.add(hole);
            this.helmetHoles = nextHelmets;
          }
        }

        this._scheduleHide(hole);
        this.sounds.play("pop");
      }
    }

    // Schedule the next spawn tick
    const nextSpawnDelay = this.getSpawnDelay(this.level);
    this._spawnTimeout = setTimeout(() => this._spawnMole(), nextSpawnDelay);
  }

  // Each mole (or bomb) gets its own lifetime. When it runs out the mole
  // escapes, which breaks the combo; a bomb just disappears. If the mole was
  // whacked first, or the hole was cleared/reused, the timer no longer
  // matches _moleTimers and does nothing.
  _scheduleHide(hole) {
    const timer = setTimeout(() => {
      this._hideTimeouts.delete(timer);
      if (this._moleTimers.get(hole) !== timer) return;
      this._moleTimers.delete(hole);

      // Paused: keep the mole up and give it a fresh lifetime on resume.
      if (this.pausedGame) {
        this._scheduleHide(hole);
        return;
      }
      if (!this.playing || this.nextLevel || !this.activeHoles.has(hole)) {
        return;
      }

      const next = new Set(this.activeHoles);
      next.delete(hole);
      this.activeHoles = next;

      if (this.bombHoles.has(hole)) {
        const nextBombs = new Set(this.bombHoles);
        nextBombs.delete(hole);
        this.bombHoles = nextBombs;
        return;
      }

      this._escapingHoles = this._escapingHoles || new Set();
      this._escapingHoles.add(hole);
      this.streak = 0; // combo broken
      this.sounds.play("escape");
      setTimeout(() => this._escapingHoles?.delete(hole), 400);
    }, this.getHideDelay(this.level));

    this._moleTimers.set(hole, timer);
    this._hideTimeouts.add(timer);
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
      this.countdownVal >= 0 ||
      this.pausedGame
    )
      return;

    const isBomb = this.bombHoles.has(holeIndex);
    const isHelmet = this.helmetHoles.has(holeIndex);
    this._moleTimers.delete(holeIndex); // hit before its lifetime ran out

    const holes = this.renderRoot.querySelectorAll(".hole");
    const targetHole = holes[holeIndex];

    if (targetHole && this._hammerOuter) {
      // Get rect safely even if hole button is currently rendering transition
      const rect = targetHole.getBoundingClientRect();

      if (rect.width > 0 && rect.height > 0) {
        const targetX = rect.left + rect.width / 2;
        const targetY = rect.top + rect.height / 2;

        this._hammerOuter.style.transform = `translate3d(${targetX}px, ${targetY}px, 0)`;
        this._hammerPos = { x: targetX, y: targetY };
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
    // Helmet hit
    if (isHelmet) {
      // Remove the helmet from the mole
      const nextHelmets = new Set(this.helmetHoles);
      nextHelmets.delete(holeIndex);
      this.helmetHoles = nextHelmets;

      // Keep track of the helmet while it flies away
      const nextHelmetHit = new Set(this.helmetHitHoles);
      nextHelmetHit.add(holeIndex);
      this.helmetHitHoles = nextHelmetHit;

      // Play the pirate helmet sound
      this.sounds.play("helmet");

      // Remove the flying helmet after the animation
      const helmetTimer = setTimeout(() => {
        this.helmetHitHoles = new Set(
          [...this.helmetHitHoles].filter((i) => i !== holeIndex),
        );
      }, 450);

      this._hitTimeouts.add(helmetTimer);

      // IMPORTANT:
      // The mole stays active.
      // The player has to hit it again.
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
        this._hammerPos = { x: targetX, y: targetY };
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
      this.sounds.play("countdown");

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

  // A mole's lifetime (ms). This is now the only way an unhit mole leaves,
  // so level 1 gives a walking player time to step across one lane (~1 s)
  // plus sensor-to-screen latency, and later levels tighten it.
  getHideDelay(level) {
    const MIN_BASE = 2600;
    const MAX_BASE = 1200;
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
          <div class="deadzone-icon"></div>
          <span class="deadzone-text">TOO CLOSE! STEP BACK!!</span>
        </div>
      `;
    }
    if (this.sounds.isPlaying("alarm")) {
      this.sounds.stop("alarm");
    }
  }

  _toggleSettingsView() {
    this.isSettingsOpen = !this.isSettingsOpen;
  }

  _toggleSound() {
    this.isMuted = !this.isMuted;
    this.sounds.setVolume(this.isMuted ? 0 : 1);
  }

  _controlsSideBar() {
    return html`<div
      class="controls-sidebar ${this.isSettingsOpen ? "open" : "closed"}"
      @mouseenter=${() => this._hideHammer()}
      @mouseleave=${() => this._showHammer()}
    >
      ${this.isSettingsOpen
        ? html`<button
            class="collapse-settings-btn"
            @click=${() => this._toggleSettingsView()}
          ></button>`
        : ""}
      ${this.isSettingsOpen
        ? html`<div class="side-pane-view"><sensor-map></sensor-map></div>`
        : ""}
      <div class="controls-buttons">
        <div class="controls-column">
          ${!this.playing && !this.gameOver
            ? html`
                <button class="start-btn" @click=${() => this.startGame()}>
                  <span>Play!</span>
                </button>
              `
            : ""}
          ${this.playing && !this.gameOver
            ? html`
                <button class="settings-btn" @click=${() => this.pauseGame()}>
                  <span class="${!this.pausedGame ? "pause" : "play"}"></span>
                </button>
                <button class="settings-btn" @click=${() => this.menu()}>
                  <span class="stop"></span>
                </button>
              `
            : ""}
        </div>

        <div class="game-controls">
          ${!this.isSettingsOpen
            ? html`<button
                class="settings-sidebar-btn"
                @click=${() => this._toggleSettingsView()}
              ></button>`
            : ""}
          <span
            class="link-icon ${this.hubConnected ? "on" : "off"}"
            role="img"
            aria-label=${this.hubConnected
              ? "Sensor hub connected"
              : "Sensor hub disconnected"}
            title=${this.hubConnected
              ? "Sensor hub connected"
              : "Sensor hub disconnected"}
          ></span>
          <button
            class="sound-btn ${this.isMuted ? "off" : "on"}"
            @click=${() => this._toggleSound()}
          ></button>
        </div>
      </div>
    </div>`;
  }

  _footer() {
    return html`${this.playing
      ? html`
          <div class="hint">
            <div class="dot pulse"></div>
            <p>Whack the moles before they hide!</p>
            <div class="dot pulse"></div>
          </div>
        `
      : !this.playing && !this.gameOver
        ? html`
            <div class="hint">
              <div class="dot faded"></div>
              <p>The friendliest moles in the neighborhood.</p>
              <div class="dot faded"></div>
            </div>
          `
        : ""}`;
  }

  timeUrgentTick(e) {
    if (e.target !== e.currentTarget) return;
    if (this.timeLeft <= 10 && !this.pausedGame && this.playing) {
      this.sounds.play("countdown", 0.5);
    }
  }

  render() {
    return html`
      <div
        class="shell-container"
        @pointermove=${this._onPointerMove}
        @pointerenter=${() => this._showHammer()}
        @pointerleave=${() => this._hideHammer()}
      >
        ${this.pausedGame
          ? html`<div class="paused-overlay">
              <div>Paused</div>
              ${!this.hubConnected
                ? html`<div class="paused-reason">
                    Sensor hub disconnected - reconnecting...
                  </div>`
                : ""}
            </div>`
          : ""}
        ${this.playing ? this.loadBar() : ""}

        <div class="game-shell">
          ${this._dead_zone()}
          ${this.playing
            ? html`
                <header class="stats">
                  <div class="stat-block left">
                    <span class="stat-label"
                      >Score
                      <span
                        class="best ${this.score > this.highScore
                          ? "beaten"
                          : ""}"
                        >· Best
                        ${formatScore(
                          Math.max(this.score, this.highScore),
                        )}</span
                      ></span
                    >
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

                    <div
                      class=${(this.timeLeft <= 5
                        ? "stat-value time time-critical"
                        : this.timeLeft <= 10
                          ? "stat-value time time-warning"
                          : "stat-value time") +
                      (this.pausedGame ? " paused" : "")}
                      @animationstart=${this.timeUrgentTick}
                      @animationiteration=${this.timeUrgentTick}
                    >
                      ${formatTime(this.timeLeft)}
                    </div>
                  </div>
                </header>
              `
            : html``}

          <main class="board-wrap">
            <div class="board">
              ${HOLE_INDICES.map((i) => this._renderHole(i))}
            </div>
            <div class="blob blob-a"></div>
            <div class="blob blob-b"></div>

            <!--
          <div class="decor decor-tree-1"></div>
          <div class="decor decor-tree-2"></div>
          <div class="decor decor-tree-3"></div>
          <div class="decor decor-bush-1"></div>
          <div class="decor decor-bush-2"></div>
          <div class="decor decor-bush-3"></div>
          <div class="decor decor-bush-4"></div>
          -->
          </main>

          ${hammerCursorTemplate()} ${this._footer()}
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
                    <p class="final-best ${this.newBest ? "new" : ""}">
                      ${this.newBest
                        ? "New best!"
                        : `Best: ${formatScore(this.highScore)}`}
                    </p>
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
          ${this.countdownVal >= 0 && !this.pausedGame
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
        ${this._controlsSideBar()}
      </div>
    `;
  }

  getHighScore() {
    return Number(localStorage.getItem("previous_highscore")) || 0;
  }

  saveScore(score) {
    this.newBest = score > 0 && score > this.getHighScore();
    if (this.newBest) {
      localStorage.setItem("previous_highscore", String(score));
      this.highScore = score;
    }
  }

  _renderHole(i) {
    const isActive = this.activeHoles.has(i);
    const isBomb = this.bombHoles.has(i);
    const isHelmet = this.helmetHoles.has(i);
    const helmetHit = this.helmetHitHoles.has(i);
    const showHelmet = isHelmet || helmetHit;
    const hitData = this.hitEffects[i];
    const isHit = Boolean(this.hitEffects[i]);
    const isBombHit = isHit && hitData.isBomb;
    const isEscaping = this._escapingHoles?.has(i);
    const moleClass = `mole${isActive && !isBomb ? " up" : ""}${isHit && !isBombHit ? " hit" : ""}${isEscaping ? " escaping" : ""}`;
    const isLocked = this.playing && !getOpenHoles(this.level).includes(i);

    return html`
      <button
        class="hole${isLocked ? " locked" : ""}"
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
            ${showHelmet
              ? html`
                  <img
                    class="helmet ${helmetHit ? "helmet-hit" : ""}"
                    src="./media/pirate.png"
                    alt="Pirate Helmet"
                  />
                `
              : ""}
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
*/



//V2
/*import { LitElement, html, css } from "lit";
import { canvasStyles } from "./canvas-styles.js";
import "./scoreboard.js";
import { hammerCursorTemplate } from "./hammer-cursor.js";
import { SoundManager } from "./sound-manager.js";

var GAME_DURATION = 30;
var TOTAL_HOLES = 9;
var POINTS_PER_HIT = 10;
var BOMB_PENALTY = 20;
var LINK_TIMEOUT_MS = 2000; // no hub message for this long = link lost
var HAMMER_MAX_CM = 190; // same cut-off as the Sensor Map: echoes beyond this are not the player
var HAMMER_FRESH_MS = 800; // a lane reading older than this no longer moves the hammer
var HOLE_INDICES = Array.from({ length: TOTAL_HOLES }, (_, i) => i);

// Holes open up as levels go on: level 1 uses only the centre cross, then
// the corners unlock one per level until all 9 are in play at level 5.
var HOLE_UNLOCK_ORDER = [4, 1, 3, 5, 7, 0, 2, 6, 8];
var LEVEL_OPEN_HOLES = [5, 6, 7, 8, 9];

// Most moles allowed up at once per level. Every mole also leaves on its
// own timer (getHideDelay), so the board can never fill up with moles that
// are just waiting to be hit.
var LEVEL_MAX_MOLES = [2, 2, 3, 3, 4];

function levelIndex(level) {
  return Math.min(Math.max(level, 1), LEVEL_OPEN_HOLES.length) - 1;
}

function getOpenHoles(level) {
  return HOLE_UNLOCK_ORDER.slice(0, LEVEL_OPEN_HOLES[levelIndex(level)]);
}

function getMaxMoles(level) {
  return LEVEL_MAX_MOLES[levelIndex(level)];
}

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
    highScore: { type: Number, state: true },
    newBest: { type: Boolean, state: true },
    level_targets: { type: [Number], state: true },
    molesWhacked: { type: Number, state: true },
    whackedTotal: { type: Number, state: true },
    timeLeft: { type: Number, state: true },
    mode2D: { type: Boolean, state: false },
    playing: { type: Boolean, state: true },
    pausedGame: { type: Boolean, state: true },
    nextLevel: { type: Boolean, state: true },
    gameOver: { type: Boolean, state: true },
    activeHoles: { type: Object, state: true },
    bombHoles: { type: Object, state: true },
    helmetHoles: { type: Object, state: true },
    helmetHitHoles: { type: Object, state: true },
    hitEffects: { type: Object, state: true },
    countdownVal: { type: Number, state: true },
    streak: { type: Number, state: true },
    won: { type: Boolean, state: true },
    deadzoneAlert: { type: Boolean, state: true },
    progressPenalty: { type: Boolean, state: true },
    isSettingsOpen: { type: Boolean, state: true },
    isMuted: { type: Boolean, state: true },
    hubConnected: { type: Boolean, state: true },
  };

  constructor() {
    super();
    this.level = 1;
    this.score = 0;
    this.highScore = this.getHighScore();
    this.newBest = false;
    this.level_targets = [10, 15, 25, 35, 45];
    this.molesWhacked = 0;
    this.whackedTotal = 0;
    this.timeLeft = GAME_DURATION;

    this.mode2D = false;
    this.playing = false;
    this.pausedGame = false;
    this.nextLevel = false;
    this.gameOver = false;
    this.activeHoles = new Set();
    this.bombHoles = new Set();
    this.helmetHoles = new Set();
    this.helmetHitHoles = new Set();
    this.hitEffects = {};
    this._hitPoints = {};
    this.countdownVal = -1;
    this.deadzoneAlert = false;
    this.isSettingsOpen = false;
    this.isMuted = false;
    this.hubConnected = false;
    this._lastHubMsgAt = 0;
    this._linkWatchdog = null;

    this.progressPenalty = false;
    this._penaltyTimeout = null;

    this._tickInterval = null;
    this._spawnTimeout = null;
    this._hideTimeouts = new Set();
    this._hitTimeouts = new Set();
    this._moleTimers = new Map(); // hole index -> that mole's own hide timer

    this._hammerOuter = null;
    this._hammerIcon = null;
    this._onPointerMove = (e) => this._updateHammerPosition(e);

    // --- Hammer follows the player's live position (same data the Sensor Map
    // dot uses: the per-lane {col, dist} stream), not only whack events. ---
    this._laneDist = {}; // col -> { value (smoothed cm), ts (performance.now) }
    this._hammerTarget = null; // { x, y } in screen px
    this._hammerPos = null; // current eased position
    this._hammerRaf = null;
    this._sensorHammerOn = false; // true while the sensor is driving the hammer

    this.sounds = new SoundManager();
    this.sounds.loadSounds({
      escape: "./fx/escape.wav",
      explode: "./fx/explode.wav",
      hit: "./fx/hit.wav",
      levelup: "./fx/level_up.wav",
      pop: "./fx/pop.wav",
      countdown: "./fx/countdown.wav",
      go: "./fx/GO_2.wav",
      alarm: "./fx/alarm.wav",
      helmet: "./fx/piratehat.wav",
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
    this._startLinkWatchdog();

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
      // Start the silence clock; the link only counts as up once the hub
      // actually sends something (see onmessage).
      this._lastHubMsgAt = performance.now();
    };

    this._ws.onmessage = (event) => {
      this._lastHubMsgAt = performance.now();
      if (!this.hubConnected) this._setHubConnected(true);
      try {
        const data = JSON.parse(event.data);

        if (data.deadzone !== undefined) {
          this.deadzoneAlert = Boolean(data.deadzone);
        }

        // Live distance stream: {col, dist} (no row) -> move the hammer to
        // where the player is standing, like the Sensor Map's red dot.
        if (data.col !== undefined && data.dist !== undefined) {
          this._noteLaneDistance(data.col, data.dist);
        }
        // console.log(performance.now());

        // Expected payload format from ESP32: { "col": 0..2, "row": 1..3 }
        // Row 0 is a board's "alive, nothing detected" heartbeat, not a hit.
        if (data.col !== undefined && data.row >= 1) {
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
      this._setHubConnected(false);
      setTimeout(() => this._initWebSocket(), 3000);
    };
  }

  // The hub streams its own lane's distance every ~80 ms and a heartbeat
  // every second, so 2 s of silence means the link is dead even if the
  // browser hasn't noticed yet (a powered-off hub can leave the socket
  // "open" for a long time). Drop that socket and reconnect straight away.
  _startLinkWatchdog() {
    clearInterval(this._linkWatchdog);
    this._linkWatchdog = setInterval(() => {
      this._expireHammer();
      if (this._ws?.readyState !== WebSocket.OPEN) return; // onclose retries
      if (performance.now() - this._lastHubMsgAt < LINK_TIMEOUT_MS) return;

      console.warn(
        "Hub silent for 2 s - treating link as lost, reconnecting...",
      );
      this._setHubConnected(false);
      const stale = this._ws;
      stale.onopen = stale.onmessage = stale.onclose = null;
      stale.close();
      this._initWebSocket();
    }, 500);
  }

  // Single place the link state changes. Losing the hub mid-game pauses it
  // (the player can't be tracked) and clears the dead-zone alarm so it
  // can't stay stuck on. Timestamps are logged for test T6.
  _setHubConnected(connected) {
    if (this.hubConnected === connected) return;
    this.hubConnected = connected;
    console.log(
      `[link] hub ${connected ? "connected" : "lost"} at t=${performance.now().toFixed(0)}ms`,
    );

    if (!connected) {
      this.deadzoneAlert = false;
      if (this.playing && !this.pausedGame && !this.gameOver) {
        this.pauseGame();
      }
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this._clearAllTimers();
    clearInterval(this._linkWatchdog);
    if (this._hammerRaf) cancelAnimationFrame(this._hammerRaf);
    if (this._ws) this._ws.close();
  }

  // ---- Hammer follows the live player position -------------------------
  // The Sensor Map draws a dot at the lane (column) of the closest detection
  // and at a height set by its distance. This does the same for the hammer:
  // x = that lane's column of holes, y = interpolated between the three hole
  // rows by distance (zone mid-points 80 / 120 / 165 cm match the firmware's
  // 60-100 / 100-140 / 140-190 cm zones).
  _noteLaneDistance(col, dist) {
    const now = performance.now();
    if (!(dist < HAMMER_MAX_CM)) {
      delete this._laneDist[col]; // 999 = no echo, or beyond the play area
    } else {
      const prev = this._laneDist[col];
      // light smoothing so sensor jitter (+/-1-2 cm) doesn't shake the hammer
      const value =
        prev && now - prev.ts < HAMMER_FRESH_MS
          ? prev.value + 0.4 * (dist - prev.value)
          : dist;
      this._laneDist[col] = { value, ts: now };
    }
    this._updateHammerTarget();
  }

  _updateHammerTarget() {
    if (!this.playing || this.pausedGame || this.gameOver) return;
    const now = performance.now();
    let best = null;
    for (const col of [0, 1, 2]) {
      const e = this._laneDist[col];
      if (!e || now - e.ts > HAMMER_FRESH_MS) continue;
      if (!best || e.value < best.value) best = { col, value: e.value };
    }
    if (!best) return;

    const target = this._hammerTargetFor(best.col, best.value);
    if (!target) return;
    this._hammerTarget = target;
    this._sensorHammerOn = true;
    if (!this._hammerRaf) {
      this._hammerRaf = requestAnimationFrame(() => this._hammerFollow());
    }
  }

  _hammerTargetFor(col, dist) {
    const holes = this.renderRoot.querySelectorAll(".hole");
    if (holes.length < 9) return null;
    const centre = (i) => {
      const r = holes[i].getBoundingClientRect();
      return r.width > 0 && r.height > 0
        ? { x: r.left + r.width / 2, y: r.top + r.height / 2 }
        : null;
    };
    const r1 = centre(col); // row 1 (nearest, 60-100 cm)
    const r2 = centre(3 + col); // row 2 (100-140 cm)
    const r3 = centre(6 + col); // row 3 (140-190 cm)
    if (!r1 || !r2 || !r3) return null;

    const d = Math.min(Math.max(dist, 80), 165);
    const mix = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    return d <= 120 ? mix(r1, r2, (d - 80) / 40) : mix(r2, r3, (d - 120) / 45);
  }

  _hammerFollow() {
    this._hammerRaf = null;
    if (!this._hammerTarget || !this._hammerOuter) return;
    if (!this._hammerPos) this._hammerPos = { ...this._hammerTarget };

    const dx = this._hammerTarget.x - this._hammerPos.x;
    const dy = this._hammerTarget.y - this._hammerPos.y;
    this._hammerPos.x += dx * 0.25;
    this._hammerPos.y += dy * 0.25;
    this._hammerOuter.style.transform = `translate3d(${this._hammerPos.x}px, ${this._hammerPos.y}px, 0)`;
    this._showHammer();

    if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
      this._hammerRaf = requestAnimationFrame(() => this._hammerFollow());
    }
  }

  // Called every 500 ms: if the sensor was driving the hammer and the player
  // is gone (no fresh lane reading), hide it again.
  _expireHammer() {
    if (!this._sensorHammerOn) return;
    const now = performance.now();
    const fresh = [0, 1, 2].some((c) => {
      const e = this._laneDist[c];
      return e && now - e.ts <= HAMMER_FRESH_MS;
    });
    if (!fresh) {
      this._sensorHammerOn = false;
      this._hammerTarget = null;
      this._hideHammer();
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
    this._moleTimers.clear();

    const boardNode = this.renderRoot?.querySelector(".board");
    boardNode?.classList.remove("shake");
    clearTimeout(this._penaltyTimeout);
    this.progressPenalty = false;
    this.countdownVal = -1;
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
    this.helmetHoles = new Set();
    this.helmetHitHoles = new Set();
    this.gameOver = false;
    this.won = false;
    this.playing = true;

    this._tickInterval = setInterval(() => this._tick(), 1000);
    this._spawnTimeout = setTimeout(() => this._spawnMole(), 400);

    this.sounds.unlock();

    this.highScore = this.getHighScore();
    this.newBest = false;
  }

  pauseGame() {
    this.pausedGame = !this.pausedGame;

    // Mid-countdown: stop the countdown on pause and restart it on resume, so
    // the current number gets a full second in step with its pop animation
    // (the overlay is re-created on resume). The countdown starts spawning
    // when it ends.
    if (this.countdownVal >= 0) {
      clearInterval(this._tickInterval);
      if (!this.pausedGame) {
        this._tickInterval = setInterval(() => this._countdownTick(), 1000);
      }
      return;
    }

    if (!this.pausedGame) {
      clearTimeout(this._spawnTimeout);
      const nextSpawnDelay = this.getSpawnDelay(this.level);
      this._spawnTimeout = setTimeout(() => this._spawnMole(), nextSpawnDelay);
    }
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
    this.helmetHoles = new Set();
    this.helmetHitHoles = new Set();
    this.hitEffects = {};
    this.molesWhacked = 0;
    this.whackedTotal = 0;
    this.pausedGame = false;
  }

  _countdownTick() {
    if (this.countdownVal > 0) {
      this.countdownVal -= 1;

      if (this.countdownVal === 0) {
        this.sounds.play("go", 0.8);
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
    if (this.pausedGame) return;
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
    this.pausedGame = false;
    this.streak = 0;
    this._clearAllTimers();
    this.saveScore(this.score);
  }

  _winGame() {
    this.playing = false;
    this.activeHoles = new Set();
    this.bombHoles = new Set();
    this.hitEffects = {};
    this.won = true;
    this.gameOver = true;
    this.pausedGame = false;
    this.streak = 0;
    this._clearAllTimers();
    this.saveScore(this.score);
  }

  _spawnMole() {
    if (!this.playing || this.nextLevel || this.pausedGame) return;

    if (this.activeHoles.size < getMaxMoles(this.level)) {
      // Skip holes still playing a hit animation so a new mole doesn't
      // pop up under the dust.
      const free = getOpenHoles(this.level).filter(
        (i) => !this.activeHoles.has(i) && !this.hitEffects[i],
      );
      if (free.length > 0) {
        const hole = free[Math.floor(Math.random() * free.length)];
        const next = new Set(this.activeHoles);
        next.add(hole);
        this.activeHoles = next;

        const isBomb = Math.random() < getBombChance(this.level);

        if (isBomb) {
          const nextBombs = new Set(this.bombHoles);
          nextBombs.add(hole);
          this.bombHoles = nextBombs;
        } else {
          // 20% chance for a mole to wear a pirate helmet
          const HELMET_CHANCE = 0.2;

          if (this.level >= 2 && Math.random() < HELMET_CHANCE) {
            const nextHelmets = new Set(this.helmetHoles);
            nextHelmets.add(hole);
            this.helmetHoles = nextHelmets;
          }
        }

        this._scheduleHide(hole);
        this.sounds.play("pop");
      }
    }

    // Schedule the next spawn tick
    const nextSpawnDelay = this.getSpawnDelay(this.level);
    this._spawnTimeout = setTimeout(() => this._spawnMole(), nextSpawnDelay);
  }

  // Each mole (or bomb) gets its own lifetime. When it runs out the mole
  // escapes, which breaks the combo; a bomb just disappears. If the mole was
  // whacked first, or the hole was cleared/reused, the timer no longer
  // matches _moleTimers and does nothing.
  _scheduleHide(hole) {
    const timer = setTimeout(() => {
      this._hideTimeouts.delete(timer);
      if (this._moleTimers.get(hole) !== timer) return;
      this._moleTimers.delete(hole);

      // Paused: keep the mole up and give it a fresh lifetime on resume.
      if (this.pausedGame) {
        this._scheduleHide(hole);
        return;
      }
      if (!this.playing || this.nextLevel || !this.activeHoles.has(hole)) {
        return;
      }

      const next = new Set(this.activeHoles);
      next.delete(hole);
      this.activeHoles = next;

      if (this.bombHoles.has(hole)) {
        const nextBombs = new Set(this.bombHoles);
        nextBombs.delete(hole);
        this.bombHoles = nextBombs;
        return;
      }

      this._escapingHoles = this._escapingHoles || new Set();
      this._escapingHoles.add(hole);
      this.streak = 0; // combo broken
      this.sounds.play("escape");
      setTimeout(() => this._escapingHoles?.delete(hole), 400);
    }, this.getHideDelay(this.level));

    this._moleTimers.set(hole, timer);
    this._hideTimeouts.add(timer);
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
      this.countdownVal >= 0 ||
      this.pausedGame
    )
      return;

    const isBomb = this.bombHoles.has(holeIndex);
    const isHelmet = this.helmetHoles.has(holeIndex);
    this._moleTimers.delete(holeIndex); // hit before its lifetime ran out

    const holes = this.renderRoot.querySelectorAll(".hole");
    const targetHole = holes[holeIndex];

    if (targetHole && this._hammerOuter) {
      // Get rect safely even if hole button is currently rendering transition
      const rect = targetHole.getBoundingClientRect();

      if (rect.width > 0 && rect.height > 0) {
        const targetX = rect.left + rect.width / 2;
        const targetY = rect.top + rect.height / 2;

        this._hammerOuter.style.transform = `translate3d(${targetX}px, ${targetY}px, 0)`;
        this._hammerPos = { x: targetX, y: targetY };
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
    // Helmet hit
    if (isHelmet) {
      // Remove the helmet from the mole
      const nextHelmets = new Set(this.helmetHoles);
      nextHelmets.delete(holeIndex);
      this.helmetHoles = nextHelmets;

      // Keep track of the helmet while it flies away
      const nextHelmetHit = new Set(this.helmetHitHoles);
      nextHelmetHit.add(holeIndex);
      this.helmetHitHoles = nextHelmetHit;

      // Play the pirate helmet sound
      this.sounds.play("helmet");

      // Remove the flying helmet after the animation
      const helmetTimer = setTimeout(() => {
        this.helmetHitHoles = new Set(
          [...this.helmetHitHoles].filter((i) => i !== holeIndex),
        );
      }, 450);

      this._hitTimeouts.add(helmetTimer);

      // IMPORTANT:
      // The mole stays active.
      // The player has to hit it again.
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
        this._hammerPos = { x: targetX, y: targetY };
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
      this.sounds.play("countdown");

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

  // A mole's lifetime (ms). This is now the only way an unhit mole leaves,
  // so level 1 gives a walking player time to step across one lane (~1 s)
  // plus sensor-to-screen latency, and later levels tighten it.
  getHideDelay(level) {
    const MIN_BASE = 2600;
    const MAX_BASE = 1200;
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
          <div class="deadzone-icon"></div>
          <span class="deadzone-text">TOO CLOSE! STEP BACK!!</span>
        </div>
      `;
    }
    if (this.sounds.isPlaying("alarm")) {
      this.sounds.stop("alarm");
    }
  }

  _toggleSettingsView() {
    this.isSettingsOpen = !this.isSettingsOpen;
  }

  _toggleSound() {
    this.isMuted = !this.isMuted;
    this.sounds.setVolume(this.isMuted ? 0 : 1);
  }

  _controlsSideBar() {
    return html`<div
      class="controls-sidebar ${this.isSettingsOpen ? "open" : "closed"}"
      @mouseenter=${() => this._hideHammer()}
      @mouseleave=${() => this._showHammer()}
    >
      ${this.isSettingsOpen
        ? html`<button
            class="collapse-settings-btn"
            @click=${() => this._toggleSettingsView()}
          ></button>`
        : ""}
      ${this.isSettingsOpen
        ? html`<div class="side-pane-view"><sensor-map></sensor-map></div>`
        : ""}
      <div class="controls-buttons">
        <div class="controls-column">
          ${!this.playing && !this.gameOver
            ? html`
                <button class="start-btn" @click=${() => this.startGame()}>
                  <span>Play!</span>
                </button>
              `
            : ""}
          ${this.playing && !this.gameOver
            ? html`
                <button class="settings-btn" @click=${() => this.pauseGame()}>
                  <span class="${!this.pausedGame ? "pause" : "play"}"></span>
                </button>
                <button class="settings-btn" @click=${() => this.menu()}>
                  <span class="stop"></span>
                </button>
              `
            : ""}
        </div>

        <div class="game-controls">
          ${!this.isSettingsOpen
            ? html`<button
                class="settings-sidebar-btn"
                @click=${() => this._toggleSettingsView()}
              ></button>`
            : ""}
          <span
            class="link-icon ${this.hubConnected ? "on" : "off"}"
            role="img"
            aria-label=${this.hubConnected
              ? "Sensor hub connected"
              : "Sensor hub disconnected"}
            title=${this.hubConnected
              ? "Sensor hub connected"
              : "Sensor hub disconnected"}
          ></span>
          <button
            class="sound-btn ${this.isMuted ? "off" : "on"}"
            @click=${() => this._toggleSound()}
          ></button>
        </div>
      </div>
    </div>`;
  }

  _footer() {
    return html`${this.playing
      ? html`
          <div class="hint">
            <div class="dot pulse"></div>
            <p>Whack the moles before they hide!</p>
            <div class="dot pulse"></div>
          </div>
        `
      : !this.playing && !this.gameOver
        ? html`
            <div class="hint">
              <div class="dot faded"></div>
              <p>The friendliest moles in the neighborhood.</p>
              <div class="dot faded"></div>
            </div>
          `
        : ""}`;
  }

  timeUrgentTick(e) {
    if (e.target !== e.currentTarget) return;
    if (this.timeLeft <= 10 && !this.pausedGame && this.playing) {
      this.sounds.play("countdown", 0.5);
    }
  }

  render() {
    return html`
      <div
        class="shell-container"
        @pointermove=${this._onPointerMove}
        @pointerenter=${() => this._showHammer()}
        @pointerleave=${() => this._hideHammer()}
      >
        ${this.pausedGame
          ? html`<div class="paused-overlay">
              <div>Paused</div>
              ${!this.hubConnected
                ? html`<div class="paused-reason">
                    Sensor hub disconnected - reconnecting...
                  </div>`
                : ""}
            </div>`
          : ""}
        ${this.playing ? this.loadBar() : ""}

        <div class="game-shell">
          ${this._dead_zone()}
          ${this.playing
            ? html`
                <header class="stats">
                  <div class="stat-block left">
                    <span class="stat-label"
                      >Score
                      <span
                        class="best ${this.score > this.highScore
                          ? "beaten"
                          : ""}"
                        >· Best
                        ${formatScore(
                          Math.max(this.score, this.highScore),
                        )}</span
                      ></span
                    >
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

                    <div
                      class=${(this.timeLeft <= 5
                        ? "stat-value time time-critical"
                        : this.timeLeft <= 10
                          ? "stat-value time time-warning"
                          : "stat-value time") +
                      (this.pausedGame ? " paused" : "")}
                      @animationstart=${this.timeUrgentTick}
                      @animationiteration=${this.timeUrgentTick}
                    >
                      ${formatTime(this.timeLeft)}
                    </div>
                  </div>
                </header>
              `
            : html``}

          <main class="board-wrap">
            <div class="board">
              ${HOLE_INDICES.map((i) => this._renderHole(i))}
            </div>
            <div class="blob blob-a"></div>
            <div class="blob blob-b"></div>

            <!--
          <div class="decor decor-tree-1"></div>
          <div class="decor decor-tree-2"></div>
          <div class="decor decor-tree-3"></div>
          <div class="decor decor-bush-1"></div>
          <div class="decor decor-bush-2"></div>
          <div class="decor decor-bush-3"></div>
          <div class="decor decor-bush-4"></div>
          -->
          </main>

          ${hammerCursorTemplate()} ${this._footer()}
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
                    <p class="final-best ${this.newBest ? "new" : ""}">
                      ${this.newBest
                        ? "New best!"
                        : `Best: ${formatScore(this.highScore)}`}
                    </p>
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
          ${this.countdownVal >= 0 && !this.pausedGame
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
        ${this._controlsSideBar()}
      </div>
    `;
  }

  getHighScore() {
    return Number(localStorage.getItem("previous_highscore")) || 0;
  }

  saveScore(score) {
    this.newBest = score > 0 && score > this.getHighScore();
    if (this.newBest) {
      localStorage.setItem("previous_highscore", String(score));
      this.highScore = score;
    }
  }

  _renderHole(i) {
    const isActive = this.activeHoles.has(i);
    const isBomb = this.bombHoles.has(i);
    const isHelmet = this.helmetHoles.has(i);
    const helmetHit = this.helmetHitHoles.has(i);
    const showHelmet = isHelmet || helmetHit;
    const hitData = this.hitEffects[i];
    const isHit = Boolean(this.hitEffects[i]);
    const isBombHit = isHit && hitData.isBomb;
    const isEscaping = this._escapingHoles?.has(i);
    const moleClass = `mole${isActive && !isBomb ? " up" : ""}${isHit && !isBombHit ? " hit" : ""}${isEscaping ? " escaping" : ""}`;
    const isLocked = this.playing && !getOpenHoles(this.level).includes(i);

    return html`
      <button
        class="hole${isLocked ? " locked" : ""}"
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
            ${showHelmet
              ? html`
                  <img
                    class="helmet ${helmetHit ? "helmet-hit" : ""}"
                    src="./media/pirate.png"
                    alt="Pirate Helmet"
                  />
                `
              : ""}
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
var LEVEL_1_DURATION = 90; // longer first level so new players can settle in
var TOTAL_HOLES = 9;
var POINTS_PER_HIT = 10;
var BOMB_PENALTY = 20;
var LINK_TIMEOUT_MS = 2000; // no hub message for this long = link lost
var HOLE_INDICES = Array.from({ length: TOTAL_HOLES }, (_, i) => i);

// Holes open up as levels go on: level 1 uses only the centre cross, then
// the corners unlock one per level until all 9 are in play at level 5.
var HOLE_UNLOCK_ORDER = [4, 1, 3, 5, 7, 0, 2, 6, 8];
var LEVEL_OPEN_HOLES = [5, 6, 7, 8, 9];

// Most moles allowed up at once per level. Every mole also leaves on its
// own timer (getHideDelay), so the board can never fill up with moles that
// are just waiting to be hit.
var LEVEL_MAX_MOLES = [2, 2, 3, 3, 4];

function levelIndex(level) {
  return Math.min(Math.max(level, 1), LEVEL_OPEN_HOLES.length) - 1;
}

function getOpenHoles(level) {
  return HOLE_UNLOCK_ORDER.slice(0, LEVEL_OPEN_HOLES[levelIndex(level)]);
}

function getMaxMoles(level) {
  return LEVEL_MAX_MOLES[levelIndex(level)];
}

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
    highScore: { type: Number, state: true },
    newBest: { type: Boolean, state: true },
    level_targets: { type: [Number], state: true },
    molesWhacked: { type: Number, state: true },
    whackedTotal: { type: Number, state: true },
    timeLeft: { type: Number, state: true },
    mode2D: { type: Boolean, state: false },
    playing: { type: Boolean, state: true },
    pausedGame: { type: Boolean, state: true },
    nextLevel: { type: Boolean, state: true },
    gameOver: { type: Boolean, state: true },
    activeHoles: { type: Object, state: true },
    bombHoles: { type: Object, state: true },
    helmetHoles: { type: Object, state: true },
    helmetHitHoles: { type: Object, state: true },
    hitEffects: { type: Object, state: true },
    countdownVal: { type: Number, state: true },
    streak: { type: Number, state: true },
    won: { type: Boolean, state: true },
    deadzoneAlert: { type: Boolean, state: true },
    progressPenalty: { type: Boolean, state: true },
    isSettingsOpen: { type: Boolean, state: true },
    isMuted: { type: Boolean, state: true },
    hubConnected: { type: Boolean, state: true },
  };

  constructor() {
    super();
    this.level = 1;
    this.score = 0;
    this.highScore = this.getHighScore();
    this.newBest = false;
    this.level_targets = [10, 15, 25, 35, 45];
    this.molesWhacked = 0;
    this.whackedTotal = 0;
    this.timeLeft = LEVEL_1_DURATION;

    this.mode2D = false;
    this.playing = false;
    this.pausedGame = false;
    this.nextLevel = false;
    this.gameOver = false;
    this.activeHoles = new Set();
    this.bombHoles = new Set();
    this.helmetHoles = new Set();
    this.helmetHitHoles = new Set();
    this.hitEffects = {};
    this._hitPoints = {};
    this.countdownVal = -1;
    this.deadzoneAlert = false;
    this.isSettingsOpen = false;
    this.isMuted = false;
    this.hubConnected = false;
    this._lastHubMsgAt = 0;
    this._linkWatchdog = null;

    this.progressPenalty = false;
    this._penaltyTimeout = null;

    this._tickInterval = null;
    this._spawnTimeout = null;
    this._hideTimeouts = new Set();
    this._hitTimeouts = new Set();
    this._moleTimers = new Map(); // hole index -> that mole's own hide timer

    this._hammerOuter = null;
    this._hammerIcon = null;
    this._onPointerMove = (e) => this._updateHammerPosition(e);

    this.sounds = new SoundManager();
    this.sounds.loadSounds({
      escape: "./fx/escape.wav",
      explode: "./fx/explode.wav",
      hit: "./fx/hit.wav",
      levelup: "./fx/level_up.wav",
      pop: "./fx/pop.wav",
      countdown: "./fx/countdown.wav",
      go: "./fx/GO_2.wav",
      alarm: "./fx/alarm.wav",
      helmet: "./fx/piratehat.wav",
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
    this._startLinkWatchdog();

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
      // Start the silence clock; the link only counts as up once the hub
      // actually sends something (see onmessage).
      this._lastHubMsgAt = performance.now();
    };

    this._ws.onmessage = (event) => {
      this._lastHubMsgAt = performance.now();
      if (!this.hubConnected) this._setHubConnected(true);
      try {
        const data = JSON.parse(event.data);

        if (data.deadzone !== undefined) {
          this.deadzoneAlert = Boolean(data.deadzone);
        }
        // console.log(performance.now());

        // Expected payload format from ESP32: { "col": 0..2, "row": 1..3 }
        // Row 0 is a board's "alive, nothing detected" heartbeat, not a hit.
        if (data.col !== undefined && data.row >= 1) {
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
      this._setHubConnected(false);
      setTimeout(() => this._initWebSocket(), 3000);
    };
  }

  // The hub streams its own lane's distance every ~80 ms and a heartbeat
  // every second, so 2 s of silence means the link is dead even if the
  // browser hasn't noticed yet (a powered-off hub can leave the socket
  // "open" for a long time). Drop that socket and reconnect straight away.
  _startLinkWatchdog() {
    clearInterval(this._linkWatchdog);
    this._linkWatchdog = setInterval(() => {
      if (this._ws?.readyState !== WebSocket.OPEN) return; // onclose retries
      if (performance.now() - this._lastHubMsgAt < LINK_TIMEOUT_MS) return;

      console.warn(
        "Hub silent for 2 s - treating link as lost, reconnecting...",
      );
      this._setHubConnected(false);
      const stale = this._ws;
      stale.onopen = stale.onmessage = stale.onclose = null;
      stale.close();
      this._initWebSocket();
    }, 500);
  }

  // Single place the link state changes. Losing the hub mid-game pauses it
  // (the player can't be tracked) and clears the dead-zone alarm so it
  // can't stay stuck on. Timestamps are logged for test T6.
  _setHubConnected(connected) {
    if (this.hubConnected === connected) return;
    this.hubConnected = connected;
    console.log(
      `[link] hub ${connected ? "connected" : "lost"} at t=${performance.now().toFixed(0)}ms`,
    );

    if (!connected) {
      this.deadzoneAlert = false;
      if (this.playing && !this.pausedGame && !this.gameOver) {
        this.pauseGame();
      }
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this._clearAllTimers();
    clearInterval(this._linkWatchdog);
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
    this._moleTimers.clear();

    const boardNode = this.renderRoot?.querySelector(".board");
    boardNode?.classList.remove("shake");
    clearTimeout(this._penaltyTimeout);
    this.progressPenalty = false;
    this.countdownVal = -1;
  }

  startGame() {
    this._clearAllTimers();
    this.score = 0;
    this.level = 1;
    this.streak = 0;
    this.molesWhacked = 0;
    this.whackedTotal = 0;
    this.timeLeft = LEVEL_1_DURATION;
    this.activeHoles = new Set();
    this.hitEffects = {};
    this.bombHoles = new Set();
    this.helmetHoles = new Set();
    this.helmetHitHoles = new Set();
    this.gameOver = false;
    this.won = false;
    this.playing = true;

    this._tickInterval = setInterval(() => this._tick(), 1000);
    this._spawnTimeout = setTimeout(() => this._spawnMole(), 400);

    this.sounds.unlock();

    this.highScore = this.getHighScore();
    this.newBest = false;
  }

  pauseGame() {
    this.pausedGame = !this.pausedGame;

    // Mid-countdown: stop the countdown on pause and restart it on resume, so
    // the current number gets a full second in step with its pop animation
    // (the overlay is re-created on resume). The countdown starts spawning
    // when it ends.
    if (this.countdownVal >= 0) {
      clearInterval(this._tickInterval);
      if (!this.pausedGame) {
        this._tickInterval = setInterval(() => this._countdownTick(), 1000);
      }
      return;
    }

    if (!this.pausedGame) {
      clearTimeout(this._spawnTimeout);
      const nextSpawnDelay = this.getSpawnDelay(this.level);
      this._spawnTimeout = setTimeout(() => this._spawnMole(), nextSpawnDelay);
    }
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
    this.helmetHoles = new Set();
    this.helmetHitHoles = new Set();
    this.hitEffects = {};
    this.molesWhacked = 0;
    this.whackedTotal = 0;
    this.pausedGame = false;
  }

  _countdownTick() {
    if (this.countdownVal > 0) {
      this.countdownVal -= 1;

      if (this.countdownVal === 0) {
        this.sounds.play("go", 0.8);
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
    if (this.pausedGame) return;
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
    this.pausedGame = false;
    this.streak = 0;
    this._clearAllTimers();
    this.saveScore(this.score);
  }

  _winGame() {
    this.playing = false;
    this.activeHoles = new Set();
    this.bombHoles = new Set();
    this.hitEffects = {};
    this.won = true;
    this.gameOver = true;
    this.pausedGame = false;
    this.streak = 0;
    this._clearAllTimers();
    this.saveScore(this.score);
  }

  _spawnMole() {
    if (!this.playing || this.nextLevel || this.pausedGame) return;

    if (this.activeHoles.size < getMaxMoles(this.level)) {
      // Skip holes still playing a hit animation so a new mole doesn't
      // pop up under the dust.
      const free = getOpenHoles(this.level).filter(
        (i) => !this.activeHoles.has(i) && !this.hitEffects[i],
      );
      if (free.length > 0) {
        const hole = free[Math.floor(Math.random() * free.length)];
        const next = new Set(this.activeHoles);
        next.add(hole);
        this.activeHoles = next;

        const isBomb = Math.random() < getBombChance(this.level);

        if (isBomb) {
          const nextBombs = new Set(this.bombHoles);
          nextBombs.add(hole);
          this.bombHoles = nextBombs;
        } else {
          // 20% chance for a mole to wear a pirate helmet
          const HELMET_CHANCE = 0.2;

          if (this.level >= 2 && Math.random() < HELMET_CHANCE) {
            const nextHelmets = new Set(this.helmetHoles);
            nextHelmets.add(hole);
            this.helmetHoles = nextHelmets;
          }
        }

        this._scheduleHide(hole);
        this.sounds.play("pop");
      }
    }

    // Schedule the next spawn tick
    const nextSpawnDelay = this.getSpawnDelay(this.level);
    this._spawnTimeout = setTimeout(() => this._spawnMole(), nextSpawnDelay);
  }

  // Each mole (or bomb) gets its own lifetime. When it runs out the mole
  // escapes, which breaks the combo; a bomb just disappears. If the mole was
  // whacked first, or the hole was cleared/reused, the timer no longer
  // matches _moleTimers and does nothing.
  _scheduleHide(hole) {
    const timer = setTimeout(() => {
      this._hideTimeouts.delete(timer);
      if (this._moleTimers.get(hole) !== timer) return;
      this._moleTimers.delete(hole);

      // Paused: keep the mole up and give it a fresh lifetime on resume.
      if (this.pausedGame) {
        this._scheduleHide(hole);
        return;
      }
      if (!this.playing || this.nextLevel || !this.activeHoles.has(hole)) {
        return;
      }

      const next = new Set(this.activeHoles);
      next.delete(hole);
      this.activeHoles = next;

      if (this.bombHoles.has(hole)) {
        const nextBombs = new Set(this.bombHoles);
        nextBombs.delete(hole);
        this.bombHoles = nextBombs;
        return;
      }

      this._escapingHoles = this._escapingHoles || new Set();
      this._escapingHoles.add(hole);
      this.streak = 0; // combo broken
      this.sounds.play("escape");
      setTimeout(() => this._escapingHoles?.delete(hole), 400);
    }, this.getHideDelay(this.level));

    this._moleTimers.set(hole, timer);
    this._hideTimeouts.add(timer);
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
      this.countdownVal >= 0 ||
      this.pausedGame
    )
      return;

    const isBomb = this.bombHoles.has(holeIndex);
    const isHelmet = this.helmetHoles.has(holeIndex);
    this._moleTimers.delete(holeIndex); // hit before its lifetime ran out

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
    // Helmet hit
    if (isHelmet) {
      // Remove the helmet from the mole
      const nextHelmets = new Set(this.helmetHoles);
      nextHelmets.delete(holeIndex);
      this.helmetHoles = nextHelmets;

      // Keep track of the helmet while it flies away
      const nextHelmetHit = new Set(this.helmetHitHoles);
      nextHelmetHit.add(holeIndex);
      this.helmetHitHoles = nextHelmetHit;

      // Play the pirate helmet sound
      this.sounds.play("helmet");

      // Remove the flying helmet after the animation
      const helmetTimer = setTimeout(() => {
        this.helmetHitHoles = new Set(
          [...this.helmetHitHoles].filter((i) => i !== holeIndex),
        );
      }, 450);

      this._hitTimeouts.add(helmetTimer);

      // IMPORTANT:
      // The mole stays active.
      // The player has to hit it again.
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
      this.sounds.play("countdown");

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

  // A mole's lifetime (ms). This is now the only way an unhit mole leaves,
  // so level 1 gives a walking player time to step across one lane (~1 s)
  // plus sensor-to-screen latency, and later levels tighten it.
  getHideDelay(level) {
    const MIN_BASE = 3600;
    const MAX_BASE = 1200;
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
          <div class="deadzone-icon"></div>
          <span class="deadzone-text">TOO CLOSE! STEP BACK!!</span>
        </div>
      `;
    }
    if (this.sounds.isPlaying("alarm")) {
      this.sounds.stop("alarm");
    }
  }

  _toggleSettingsView() {
    this.isSettingsOpen = !this.isSettingsOpen;
  }

  _toggleSound() {
    this.isMuted = !this.isMuted;
    this.sounds.setVolume(this.isMuted ? 0 : 1);
  }

  _controlsSideBar() {
    return html`<div
      class="controls-sidebar ${this.isSettingsOpen ? "open" : "closed"}"
      @mouseenter=${() => this._hideHammer()}
      @mouseleave=${() => this._showHammer()}
    >
      ${this.isSettingsOpen
        ? html`<button
            class="collapse-settings-btn"
            @click=${() => this._toggleSettingsView()}
          ></button>`
        : ""}
      ${this.isSettingsOpen
        ? html`<div class="side-pane-view"><sensor-map></sensor-map></div>`
        : ""}
      <div class="controls-buttons">
        <div class="controls-column">
          ${!this.playing && !this.gameOver
            ? html`
                <button class="start-btn" @click=${() => this.startGame()}>
                  <span>Play!</span>
                </button>
              `
            : ""}
          ${this.playing && !this.gameOver
            ? html`
                <button class="settings-btn" @click=${() => this.pauseGame()}>
                  <span class="${!this.pausedGame ? "pause" : "play"}"></span>
                </button>
                <button class="settings-btn" @click=${() => this.menu()}>
                  <span class="stop"></span>
                </button>
              `
            : ""}
        </div>

        <div class="game-controls">
          ${!this.isSettingsOpen
            ? html`<button
                class="settings-sidebar-btn"
                @click=${() => this._toggleSettingsView()}
              ></button>`
            : ""}
          <span
            class="link-icon ${this.hubConnected ? "on" : "off"}"
            role="img"
            aria-label=${this.hubConnected
              ? "Sensor hub connected"
              : "Sensor hub disconnected"}
            title=${this.hubConnected
              ? "Sensor hub connected"
              : "Sensor hub disconnected"}
          ></span>
          <button
            class="sound-btn ${this.isMuted ? "off" : "on"}"
            @click=${() => this._toggleSound()}
          ></button>
        </div>
      </div>
    </div>`;
  }

  _footer() {
    return html`${this.playing
      ? html`
          <div class="hint">
            <div class="dot pulse"></div>
            <p>Whack the moles before they hide!</p>
            <div class="dot pulse"></div>
          </div>
        `
      : !this.playing && !this.gameOver
        ? html`
            <div class="hint">
              <div class="dot faded"></div>
              <p>The friendliest moles in the neighborhood.</p>
              <div class="dot faded"></div>
            </div>
          `
        : ""}`;
  }

  timeUrgentTick(e) {
    if (e.target !== e.currentTarget) return;
    if (this.timeLeft <= 10 && !this.pausedGame && this.playing) {
      this.sounds.play("countdown", 0.5);
    }
  }

  render() {
    return html`
      <div
        class="shell-container"
        @pointermove=${this._onPointerMove}
        @pointerenter=${() => this._showHammer()}
        @pointerleave=${() => this._hideHammer()}
      >
        ${this.pausedGame
          ? html`<div class="paused-overlay">
              <div>Paused</div>
              ${!this.hubConnected
                ? html`<div class="paused-reason">
                    Sensor hub disconnected - reconnecting...
                  </div>`
                : ""}
            </div>`
          : ""}
        ${this.playing ? this.loadBar() : ""}

        <div class="game-shell">
          ${this._dead_zone()}
          ${this.playing
            ? html`
                <header class="stats">
                  <div class="stat-block left">
                    <span class="stat-label"
                      >Score
                      <span
                        class="best ${this.score > this.highScore
                          ? "beaten"
                          : ""}"
                        >· Best
                        ${formatScore(
                          Math.max(this.score, this.highScore),
                        )}</span
                      ></span
                    >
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

                    <div
                      class=${(this.timeLeft <= 5
                        ? "stat-value time time-critical"
                        : this.timeLeft <= 10
                          ? "stat-value time time-warning"
                          : "stat-value time") +
                      (this.pausedGame ? " paused" : "")}
                      @animationstart=${this.timeUrgentTick}
                      @animationiteration=${this.timeUrgentTick}
                    >
                      ${formatTime(this.timeLeft)}
                    </div>
                  </div>
                </header>
              `
            : html``}

          <main class="board-wrap">
            <div class="board">
              ${HOLE_INDICES.map((i) => this._renderHole(i))}
            </div>
            <div class="blob blob-a"></div>
            <div class="blob blob-b"></div>

            <!--
          <div class="decor decor-tree-1"></div>
          <div class="decor decor-tree-2"></div>
          <div class="decor decor-tree-3"></div>
          <div class="decor decor-bush-1"></div>
          <div class="decor decor-bush-2"></div>
          <div class="decor decor-bush-3"></div>
          <div class="decor decor-bush-4"></div>
          -->
          </main>

          ${hammerCursorTemplate()} ${this._footer()}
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
                    <p class="final-best ${this.newBest ? "new" : ""}">
                      ${this.newBest
                        ? "New best!"
                        : `Best: ${formatScore(this.highScore)}`}
                    </p>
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
          ${this.countdownVal >= 0 && !this.pausedGame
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
        ${this._controlsSideBar()}
      </div>
    `;
  }

  getHighScore() {
    return Number(localStorage.getItem("previous_highscore")) || 0;
  }

  saveScore(score) {
    this.newBest = score > 0 && score > this.getHighScore();
    if (this.newBest) {
      localStorage.setItem("previous_highscore", String(score));
      this.highScore = score;
    }
  }

  _renderHole(i) {
    const isActive = this.activeHoles.has(i);
    const isBomb = this.bombHoles.has(i);
    const isHelmet = this.helmetHoles.has(i);
    const helmetHit = this.helmetHitHoles.has(i);
    const showHelmet = isHelmet || helmetHit;
    const hitData = this.hitEffects[i];
    const isHit = Boolean(this.hitEffects[i]);
    const isBombHit = isHit && hitData.isBomb;
    const isEscaping = this._escapingHoles?.has(i);
    const moleClass = `mole${isActive && !isBomb ? " up" : ""}${isHit && !isBombHit ? " hit" : ""}${isEscaping ? " escaping" : ""}`;
    const isLocked = this.playing && !getOpenHoles(this.level).includes(i);

    return html`
      <button
        class="hole${isLocked ? " locked" : ""}"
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
            ${showHelmet
              ? html`
                  <img
                    class="helmet ${helmetHit ? "helmet-hit" : ""}"
                    src="./media/pirate.png"
                    alt="Pirate Helmet"
                  />
                `
              : ""}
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
                <div class="comic-burst pow${i < 3 ? " top-row" : ""}"><span>POW!</span></div>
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
                <div class="comic-burst boom${i < 3 ? " top-row" : ""}"><span>BOOM!</span></div>
              `
            : ""}
        </div>
      </button>
    `;
  }
}

customElements.define("canvas-frame", Canvas);*/
