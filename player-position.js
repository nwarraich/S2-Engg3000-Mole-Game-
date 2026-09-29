import { LitElement, html, css, svg } from "lit";

// --- Real-world geometry (all in cm) ---
const PLAY_WIDTH_CM = 150; // matches the 1.5m-wide play area in the brief
const DEPTH_MIN_CM = 60; // dead-zone boundary (Naveem's alarm threshold)
const DEPTH_MAX_CM = 200;
const NO_ECHO_CM = 999; // sentinel both sensors use for "nothing detected"

// Fixed x for each lane's own forward-facing sensor - lane sensors have no
// angular resolution of their own, so their x is just "where the box is
// bolted", splitting the 150cm width into 3 equal thirds.
const LANE_CENTERS_CM = [25, 75, 125];

// The Hub/Master IS lane 1 (see Master.ino: "The Hub acts as Column 1"),
// and the radar servo lives on that same box, so the radar's origin is
// lane 1's x position.
const MASTER_X_CM = LANE_CENTERS_CM[1];

const RADAR_MIN_ANGLE = 15; // must match RadarScanner.h
const RADAR_MAX_ANGLE = 165;

const ACTIVE_TIMEOUT_MS = 2500; // no heartbeat within this window = offline
const RADAR_FRESH_MS = 1200; // how long a radar fix is trusted for X before falling back to lane-center X
const TRAIL_MAX_AGE_MS = 3000;
const TRAIL_MAX_POINTS = 80;

// Converts a radar (angle, distance) reading into a real-world (x, y) point
// in cm, with the origin at the Master's position on the wall and y
// increasing away from the wall into the play area. angle=90 is "straight
// ahead", angle=15/165 are the sweep's two extremes toward each side.
function radarToXY(angleDeg, distCm) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: MASTER_X_CM - distCm * Math.cos(rad),
    y: distCm * Math.sin(rad),
  };
}

// Which of the 3 lanes a given sweep angle roughly falls under - splits
// the sweep arc into equal thirds, same convention used on the Sensor Map
// tab's radar panel.
function radarLaneGuess(angleDeg) {
  const span = RADAR_MAX_ANGLE - RADAR_MIN_ANGLE;
  const frac = (angleDeg - RADAR_MIN_ANGLE) / span;
  return Math.min(2, Math.max(0, Math.floor(frac * 3)));
}

// True only for a point actually inside the 3-lane play area (0-150cm wide,
// 60-190cm deep). The servo sweeps a wider ~150 degree arc than the play
// area actually spans, so at the extreme angles - or on a stray long echo
// off something behind/beside the rig - the raw polar reading can land
// outside the field entirely. That's not a player, so it must never be
// treated as one.
function inField(x, y) {
  return x >= 0 && x <= PLAY_WIDTH_CM && y >= DEPTH_MIN_CM && y <= DEPTH_MAX_CM;
}

class PlayerPosition extends LitElement {
  static properties = {
    connected: { type: Boolean, state: true },
    laneDist: { type: Object, state: true }, // {col: {value, ts}}
    radarAngle: { type: Number, state: true },
    radarDist: { type: Number, state: true },
    radarTs: { type: Number, state: true },
    deadzone: { type: Boolean, state: true },
    fusedX: { type: Number, state: true },
    fusedY: { type: Number, state: true },
    trail: { type: Array, state: true },
  };

  static styles = css`
    :host {
      display: block;
      font-family: var(--font-sans);
    }

    .shell-container {
      display: flex;
      flex-direction: row;
      min-height: 100vh;
      width: 100vw;
      justify-content: center;
      align-items: center;
      background: var(--background);
      box-sizing: border-box;
    }

    .shell-inner {
      max-width: 640px;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 24px;
      box-sizing: border-box;
      width: 100%;
    }

    h2 {
      margin: 0 0 16px 0;
      color: var(--foreground);
      width: 100%;
    }

    .status-row {
      display: flex;
      gap: 8px;
      margin-bottom: 16px;
      flex-wrap: wrap;
      width: 100%;
    }

    .status-pill {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      border-radius: 999px;
      background: var(--card);
      border: 1px solid color-mix(in srgb, var(--foreground) 10%, transparent);
      font-size: 12px;
      font-weight: 600;
      color: var(--foreground);
    }

    .dot-indicator {
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: #ccc;
      flex-shrink: 0;
    }

    .dot-indicator.online {
      background: #2ecc71;
      box-shadow: 0 0 6px #2ecc71;
    }

    .dot-indicator.offline {
      background: #e74c3c;
    }

    .deadzone-banner {
      background: #e74c3c;
      color: white;
      padding: 8px 14px;
      border-radius: 8px;
      margin-bottom: 14px;
      font-weight: 700;
      display: inline-block;
      width: 100%;
      box-sizing: border-box;
      text-align: center;
    }

    .field-wrap {
      position: relative;
      width: 100%;
      border-radius: 1.25rem;
      background: #0a0f1a;
      box-shadow: var(--shadow-board);
      outline: 1px solid color-mix(in srgb, var(--foreground) 8%, transparent);
      padding: 16px;
      box-sizing: border-box;
    }

    .field-wrap svg {
      width: 100%;
      height: auto;
      display: block;
      overflow: visible;
    }

    .field-boundary {
      fill: #0e1730;
      stroke: color-mix(in srgb, var(--foreground) 25%, transparent);
      stroke-width: 1;
    }

    .deadzone-band {
      fill: rgba(231, 76, 60, 0.18);
    }

    .wall-line {
      stroke: #6fa8ff;
      stroke-width: 2;
    }

    .lane-guide {
      stroke: color-mix(in srgb, var(--foreground) 18%, transparent);
      stroke-width: 1;
      stroke-dasharray: 3 4;
    }

    .lane-guide.locked {
      stroke: #22d3ee;
      stroke-width: 1.5;
      stroke-dasharray: none;
      opacity: 0.6;
    }

    .lane-guide-label {
      fill: color-mix(in srgb, var(--foreground) 45%, transparent);
      font-size: 9px;
      text-anchor: middle;
    }

    .lane-guide-label.locked {
      fill: #22d3ee;
      font-weight: 700;
    }

    .master-marker {
      fill: #6fa8ff;
    }

    .master-label {
      fill: #6fa8ff;
      font-size: 9px;
      font-weight: 700;
      text-anchor: middle;
    }

    .trail-dot {
      fill: #22d3ee;
    }

    .player-dot {
      fill: #22d3ee;
      filter: drop-shadow(0 0 6px rgba(34, 211, 238, 0.9));
    }

    .player-dot.alarm {
      fill: #ffcc00;
      filter: drop-shadow(0 0 8px rgba(255, 204, 0, 0.9));
    }

    .velocity-arrow {
      stroke: #ffe066;
      stroke-width: 2;
      fill: none;
      marker-end: url(#arrowhead);
    }

    .readout {
      display: flex;
      gap: 18px;
      flex-wrap: wrap;
      margin-top: 14px;
      font-size: 13px;
      font-weight: 600;
      color: var(--foreground);
      font-variant-numeric: tabular-nums;
    }

    .readout .label {
      opacity: 0.6;
      font-weight: 500;
      margin-right: 4px;
    }

    .placeholder {
      fill: color-mix(in srgb, var(--foreground) 35%, transparent);
      font-size: 11px;
      text-anchor: middle;
    }
  `;

  constructor() {
    super();
    this.connected = false;
    this.laneDist = {};
    this.radarAngle = null;
    this.radarDist = null;
    this.radarTs = 0;
    this.deadzone = false;
    this.fusedX = null;
    this.fusedY = null;
    this.trail = [];
    this._ws = null;
    this._tickTimer = null;
    this._lastLaneSeen = {};
    // Which lane currently "owns" the fused position, or null when none
    // does. See _handleLaneDistance() for why this exists.
    this._activeLane = null;
  }

  connectedCallback() {
    super.connectedCallback();
    this._destroyed = false;
    this._initWebSocket();
    this._tickTimer = setInterval(() => this._pruneTrail(), 100);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this._destroyed = true;
    if (this._reconnectTimer) clearTimeout(this._reconnectTimer);
    if (this._ws) {
      this._ws.onclose = null;
      this._ws.close();
    }
    if (this._tickTimer) clearInterval(this._tickTimer);
  }

  _initWebSocket() {
    if (this._destroyed) return;
    this._ws = new WebSocket("ws://192.168.4.1:8080");

    this._ws.onopen = () => {
      this.connected = true;
    };

    this._ws.onclose = () => {
      this.connected = false;
      if (this._destroyed) return; // unmounted (tab switch) - don't reconnect a zombie
      this._reconnectTimer = setTimeout(() => this._initWebSocket(), 3000);
    };

    this._ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);

        if (data.deadzone !== undefined) {
          this.deadzone = data.deadzone;
          return;
        }

        if (data.radar !== undefined) {
          this._handleRadar(data.radar.angle, data.radar.dist);
          return;
        }

        if (data.col !== undefined) {
          const now = Date.now();
          this._lastLaneSeen = { ...this._lastLaneSeen, [data.col]: now };
          if (data.dist !== undefined) {
            this.laneDist = { ...this.laneDist, [data.col]: { value: data.dist, ts: now } };
            this._handleLaneDistance(data.col, data.dist, now);
          }
        }
      } catch (err) {
        console.error("Player position: failed to parse message", err);
      }
    };
  }

  // Just records the latest sweep sample for the status pill and for
  // _handleLaneDistance()'s X-refinement below - it does NOT touch
  // _activeLane or push a fused position on its own.
  //
  // An earlier version let an in-field radar reading (re)claim the lock
  // outright, treating it as an "absolute" fix. That broke badly on real
  // hardware: the servo sweeps continuously through its whole arc, and
  // almost every angle resolves to *some* in-field point even with nobody
  // on the field (the back wall, the enclosure) - so the lock was
  // reassigning on nearly every sweep step, jumping across all 3 lanes
  // with no player anywhere near two of them. The radar's role is now
  // purely supportive: it only ever refines the X coordinate for
  // whichever lane the arrays have already locked, and only when its
  // angle actually agrees with that lane - see _handleLaneDistance().
  _handleRadar(angleDeg, distCm) {
    this.radarAngle = angleDeg;
    this.radarDist = distCm;
    this.radarTs = Date.now();
  }

  // The 3 lane arrays are treated as mutually exclusive: only one lane is
  // ever allowed to "own" the fused position at a time (this._activeLane).
  // If a second lane starts reporting a detection while another lane
  // already holds the lock, that second reading is ignored outright and
  // the display keeps showing the locked lane's own movement - it does
  // NOT jump, blend, or pick whichever is closer. The lock is only
  // released once the lane that holds it stops detecting (echoes back
  // out of range/no-echo, or goes quiet long enough to time out), at
  // which point the next lane to report a real detection acquires it.
  _handleLaneDistance(col, distCm, now) {
    const detecting = distCm < NO_ECHO_CM && distCm >= DEPTH_MIN_CM && distCm <= DEPTH_MAX_CM;

    if (this._activeLane === null) {
      if (!detecting) return; // nothing locked and nothing worth locking onto
      this._activeLane = col;
    } else if (this._activeLane !== col) {
      // A different lane already owns the lock and (as far as we know)
      // is still detecting - simultaneous detections are exactly the
      // case we don't trust, so this reading is dropped.
      return;
    } else if (!detecting) {
      // The lane holding the lock just lost its detection - release it,
      // and hide whatever dot was showing rather than leave a stale fix
      // on screen for a lane that isn't detecting anything any more.
      this._activeLane = null;
      this._clearFused();
      return;
    }

    // We only ever plot a position once the radar backs up an X for the
    // lane the arrays locked, with a fresh, angle-agreeing sample. The
    // radar never decides WHICH lane is locked - see _handleRadar() - it
    // only ever supplies the X for a lane the arrays already committed
    // to. There used to be a fallback here (LANE_CENTERS_CM[col], the
    // lane's fixed physical center) so a dot would still show without
    // radar confirmation - but that meant a lane locking onto a static
    // object at rest (a wall, the enclosure, wiring in the sensor's
    // cone) rendered as an exact, confident-looking position dead center
    // in the lane, which is misleading. Without a radar-confirmed X we
    // genuinely don't know where across the lane the player is - only
    // that lane 1 (say) has locked - so now we simply show no fix at all
    // until the radar actually sweeps back over the locked lane.
    const radarFresh = now - this.radarTs < RADAR_FRESH_MS && this.radarDist < NO_ECHO_CM;
    if (!radarFresh || radarLaneGuess(this.radarAngle) !== col) return;

    const radarFix = radarToXY(this.radarAngle, this.radarDist);
    if (!inField(radarFix.x, radarFix.y)) return;

    this._pushFused(radarFix.x, distCm, now);
  }

  _pushFused(x, y, ts) {
    this.fusedX = x;
    this.fusedY = y;
    const next = [...this.trail, { x, y, ts }];
    this.trail = next.length > TRAIL_MAX_POINTS ? next.slice(-TRAIL_MAX_POINTS) : next;
  }

  // Hides the dot immediately - used when the lock releases (lane stopped
  // detecting, or timed out silently) rather than leaving the last plotted
  // point on screen looking like a live position.
  _clearFused() {
    this.fusedX = null;
    this.fusedY = null;
  }

  _pruneTrail() {
    const now = Date.now();

    // Belt-and-braces release: if the lane holding the lock stops sending
    // messages entirely (rather than sending an explicit "no detection"
    // reading), _handleLaneDistance never gets a chance to release it -
    // so also drop the lock on a plain heartbeat timeout. Only do this
    // once that lane has actually been heard from.
    if (this._activeLane !== null) {
      const lastSeen = this._lastLaneSeen[this._activeLane];
      if (lastSeen !== undefined && now - lastSeen > ACTIVE_TIMEOUT_MS) {
        this._activeLane = null;
        this._clearFused();
      }
    }

    const cutoff = now - TRAIL_MAX_AGE_MS;
    if (this.trail.some((p) => p.ts < cutoff)) {
      this.trail = this.trail.filter((p) => p.ts >= cutoff);
    } else {
      this.requestUpdate();
    }
  }

  // cm/s heading, computed from the two most recent trail points that are
  // at least 60ms apart (avoids a div-by-near-zero on back-to-back samples
  // that land in the same tick).
  _velocity() {
    const pts = this.trail;
    if (pts.length < 2) return null;
    const last = pts[pts.length - 1];
    let prev = null;
    for (let i = pts.length - 2; i >= 0; i--) {
      if (last.ts - pts[i].ts >= 60) {
        prev = pts[i];
        break;
      }
    }
    if (!prev) return null;
    const dt = (last.ts - prev.ts) / 1000;
    if (dt <= 0) return null;
    const vx = (last.x - prev.x) / dt;
    const vy = (last.y - prev.y) / dt;
    return { vx, vy, speed: Math.sqrt(vx * vx + vy * vy) };
  }

  _anyLaneActive() {
    const now = Date.now();
    return Object.values(this._lastLaneSeen).some((ts) => now - ts < ACTIVE_TIMEOUT_MS);
  }

  render() {
    const SCALE = 1.5; // px per cm
    const marginX = 24;
    const marginY = 24;
    const fieldW = PLAY_WIDTH_CM * SCALE;
    const fieldH = DEPTH_MAX_CM * SCALE;
    const vbW = fieldW + marginX * 2;
    const vbH = fieldH + marginY * 2 + 20;

    const toPx = (xCm, yCm) => ({
      px: marginX + xCm * SCALE,
      py: marginY + yCm * SCALE,
    });

    const now = Date.now();
    const hasFix = this.fusedX !== null && this.fusedY !== null;
    const vel = this._velocity();
    const master = toPx(MASTER_X_CM, 0);

    return html`
      <div class="shell-container">
        <div class="shell-inner">
          <h2>Player Position (Triangulated)</h2>

          ${this.deadzone
            ? html`<div class="deadzone-banner">⚠ Player in dead-zone (&lt; ${DEPTH_MIN_CM}cm)</div>`
            : null}

          <div class="status-row">
            <div class="status-pill">
              <span class="dot-indicator ${this.connected ? "online" : "offline"}"></span>
              WS ${this.connected ? "connected" : "disconnected"}
            </div>
            <div class="status-pill">
              <span class="dot-indicator ${now - this.radarTs < RADAR_FRESH_MS * 2 ? "online" : "offline"}"></span>
              Radar ${now - this.radarTs < RADAR_FRESH_MS * 2 ? "live" : "idle"}
            </div>
            <div class="status-pill">
              <span class="dot-indicator ${this._anyLaneActive() ? "online" : "offline"}"></span>
              Lanes ${this._anyLaneActive() ? "reporting" : "quiet"}
            </div>
          </div>

          <div class="field-wrap">
            <svg viewBox="0 0 ${vbW} ${vbH}">
              <defs>
                <marker
                  id="arrowhead"
                  markerWidth="6"
                  markerHeight="6"
                  refX="5"
                  refY="3"
                  orient="auto"
                >
                  ${svg`<path d="M0,0 L6,3 L0,6 Z" fill="#ffe066" />`}
                </marker>
              </defs>

              <!-- play field + dead-zone band -->
              <rect
                class="field-boundary"
                x=${marginX}
                y=${marginY}
                width=${fieldW}
                height=${fieldH}
              />
              <rect
                class="deadzone-band"
                x=${marginX}
                y=${marginY}
                width=${fieldW}
                height=${DEPTH_MIN_CM * SCALE}
              />

              <!-- wall, at the top edge -->
              <line
                class="wall-line"
                x1=${marginX}
                y1=${marginY}
                x2=${marginX + fieldW}
                y2=${marginY}
              />

              <!-- lane reference guides (context only - not a zone grid).
                   The currently-locked lane (see _activeLane) is picked out
                   so it's visible which array actually owns the fix. -->
              ${LANE_CENTERS_CM.map((laneX, i) => {
                const p1 = toPx(laneX, 0);
                const p2 = toPx(laneX, DEPTH_MAX_CM);
                const locked = this._activeLane === i ? "locked" : "";
                return svg`
                  <line class="lane-guide ${locked}" x1=${p1.px} y1=${p1.py} x2=${p2.px} y2=${p2.py} />
                  <text class="lane-guide-label ${locked}" x=${p2.px} y=${p2.py + 12}>Lane ${i}</text>
                `;
              })}

              <!-- Master/Hub marker, at the wall -->
              <circle class="master-marker" cx=${master.px} cy=${master.py} r="4" />
              <text class="master-label" x=${master.px} y=${master.py - 8}>Master</text>

              <!-- movement trail -->
              ${this.trail.map((p) => {
                const px = toPx(p.x, p.y);
                const age = now - p.ts;
                const opacity = Math.max(0.05, 1 - age / TRAIL_MAX_AGE_MS);
                return svg`<circle class="trail-dot" cx=${px.px} cy=${px.py} r="2.5" opacity=${opacity} />`;
              })}

              <!-- live position + heading -->
              ${hasFix
                ? (() => {
                    const p = toPx(this.fusedX, this.fusedY);
                    const arrow =
                      vel && vel.speed > 5
                        ? (() => {
                            const scale = 0.15;
                            const ex = p.px + vel.vx * scale;
                            const ey = p.py + vel.vy * scale;
                            return svg`<line class="velocity-arrow" x1=${p.px} y1=${p.py} x2=${ex} y2=${ey} />`;
                          })()
                        : null;
                    return svg`
                      ${arrow}
                      <circle class="player-dot ${this.deadzone ? "alarm" : ""}" cx=${p.px} cy=${p.py} r="7" />
                    `;
                  })()
                : svg`<text class="placeholder" x=${marginX + fieldW / 2} y=${marginY + fieldH / 2}>
                    waiting for a detection...
                  </text>`}
            </svg>
          </div>

          <div class="readout">
            <span><span class="label">X</span>${hasFix ? `${this.fusedX.toFixed(0)}cm` : "-"}</span>
            <span><span class="label">Y</span>${hasFix ? `${this.fusedY.toFixed(0)}cm` : "-"}</span>
            <span><span class="label">Speed</span>${vel ? `${vel.speed.toFixed(0)}cm/s` : "-"}</span>
          </div>
        </div>
      </div>
    `;
  }
}

customElements.define("player-position", PlayerPosition);

/*import { LitElement, html, css, svg } from "lit";

// --- Real-world geometry (all in cm) ---
const PLAY_WIDTH_CM = 150; // matches the 1.5m-wide play area in the brief
const DEPTH_MIN_CM = 60; // dead-zone boundary (Naveem's alarm threshold)
const DEPTH_MAX_CM = 200;
const NO_ECHO_CM = 999; // sentinel both sensors use for "nothing detected"

// Fixed x for each lane's own forward-facing sensor - lane sensors have no
// angular resolution of their own, so their x is just "where the box is
// bolted", splitting the 150cm width into 3 equal thirds.
const LANE_CENTERS_CM = [25, 75, 125];

// The Hub/Master IS lane 1 (see Master.ino: "The Hub acts as Column 1"),
// and the radar servo lives on that same box, so the radar's origin is
// lane 1's x position.
const MASTER_X_CM = LANE_CENTERS_CM[1];

const RADAR_MIN_ANGLE = 15; // must match RadarScanner.h
const RADAR_MAX_ANGLE = 165;

const ACTIVE_TIMEOUT_MS = 2500; // no heartbeat within this window = offline
const RADAR_FRESH_MS = 1200; // how long a radar fix is trusted for X before falling back to lane-center X
const TRAIL_MAX_AGE_MS = 3000;
const TRAIL_MAX_POINTS = 80;

// Converts a radar (angle, distance) reading into a real-world (x, y) point
// in cm, with the origin at the Master's position on the wall and y
// increasing away from the wall into the play area. angle=90 is "straight
// ahead", angle=15/165 are the sweep's two extremes toward each side.
function radarToXY(angleDeg, distCm) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: MASTER_X_CM - distCm * Math.cos(rad),
    y: distCm * Math.sin(rad),
  };
}

// Which of the 3 lanes a given sweep angle roughly falls under - splits
// the sweep arc into equal thirds, same convention used on the Sensor Map
// tab's radar panel.
function radarLaneGuess(angleDeg) {
  const span = RADAR_MAX_ANGLE - RADAR_MIN_ANGLE;
  const frac = (angleDeg - RADAR_MIN_ANGLE) / span;
  return Math.min(2, Math.max(0, Math.floor(frac * 3)));
}

// True only for a point actually inside the 3-lane play area (0-150cm wide,
// 60-190cm deep). The servo sweeps a wider ~150 degree arc than the play
// area actually spans, so at the extreme angles - or on a stray long echo
// off something behind/beside the rig - the raw polar reading can land
// outside the field entirely. That's not a player, so it must never be
// treated as one.
function inField(x, y) {
  return x >= 0 && x <= PLAY_WIDTH_CM && y >= DEPTH_MIN_CM && y <= DEPTH_MAX_CM;
}

class PlayerPosition extends LitElement {
  static properties = {
    connected: { type: Boolean, state: true },
    laneDist: { type: Object, state: true }, // {col: {value, ts}}
    radarAngle: { type: Number, state: true },
    radarDist: { type: Number, state: true },
    radarTs: { type: Number, state: true },
    deadzone: { type: Boolean, state: true },
    fusedX: { type: Number, state: true },
    fusedY: { type: Number, state: true },
    trail: { type: Array, state: true },
  };

  static styles = css`
    :host {
      display: block;
      font-family: var(--font-sans);
    }

    .shell-container {
      display: flex;
      flex-direction: row;
      min-height: 100vh;
      width: 100vw;
      justify-content: center;
      align-items: center;
      background: var(--background);
      box-sizing: border-box;
    }

    .shell-inner {
      max-width: 640px;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 24px;
      box-sizing: border-box;
      width: 100%;
    }

    h2 {
      margin: 0 0 16px 0;
      color: var(--foreground);
      width: 100%;
    }

    .status-row {
      display: flex;
      gap: 8px;
      margin-bottom: 16px;
      flex-wrap: wrap;
      width: 100%;
    }

    .status-pill {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      border-radius: 999px;
      background: var(--card);
      border: 1px solid color-mix(in srgb, var(--foreground) 10%, transparent);
      font-size: 12px;
      font-weight: 600;
      color: var(--foreground);
    }

    .dot-indicator {
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: #ccc;
      flex-shrink: 0;
    }

    .dot-indicator.online {
      background: #2ecc71;
      box-shadow: 0 0 6px #2ecc71;
    }

    .dot-indicator.offline {
      background: #e74c3c;
    }

    .deadzone-banner {
      background: #e74c3c;
      color: white;
      padding: 8px 14px;
      border-radius: 8px;
      margin-bottom: 14px;
      font-weight: 700;
      display: inline-block;
      width: 100%;
      box-sizing: border-box;
      text-align: center;
    }

    .field-wrap {
      position: relative;
      width: 100%;
      border-radius: 1.25rem;
      background: #0a0f1a;
      box-shadow: var(--shadow-board);
      outline: 1px solid color-mix(in srgb, var(--foreground) 8%, transparent);
      padding: 16px;
      box-sizing: border-box;
    }

    .field-wrap svg {
      width: 100%;
      height: auto;
      display: block;
      overflow: visible;
    }

    .field-boundary {
      fill: #0e1730;
      stroke: color-mix(in srgb, var(--foreground) 25%, transparent);
      stroke-width: 1;
    }

    .deadzone-band {
      fill: rgba(231, 76, 60, 0.18);
    }

    .wall-line {
      stroke: #6fa8ff;
      stroke-width: 2;
    }

    .lane-guide {
      stroke: color-mix(in srgb, var(--foreground) 18%, transparent);
      stroke-width: 1;
      stroke-dasharray: 3 4;
    }

    .lane-guide.locked {
      stroke: #22d3ee;
      stroke-width: 1.5;
      stroke-dasharray: none;
      opacity: 0.6;
    }

    .lane-guide-label {
      fill: color-mix(in srgb, var(--foreground) 45%, transparent);
      font-size: 9px;
      text-anchor: middle;
    }

    .lane-guide-label.locked {
      fill: #22d3ee;
      font-weight: 700;
    }

    .master-marker {
      fill: #6fa8ff;
    }

    .master-label {
      fill: #6fa8ff;
      font-size: 9px;
      font-weight: 700;
      text-anchor: middle;
    }

    .trail-dot {
      fill: #22d3ee;
    }

    .player-dot {
      fill: #22d3ee;
      filter: drop-shadow(0 0 6px rgba(34, 211, 238, 0.9));
    }

    .player-dot.alarm {
      fill: #ffcc00;
      filter: drop-shadow(0 0 8px rgba(255, 204, 0, 0.9));
    }

    .velocity-arrow {
      stroke: #ffe066;
      stroke-width: 2;
      fill: none;
      marker-end: url(#arrowhead);
    }

    .readout {
      display: flex;
      gap: 18px;
      flex-wrap: wrap;
      margin-top: 14px;
      font-size: 13px;
      font-weight: 600;
      color: var(--foreground);
      font-variant-numeric: tabular-nums;
    }

    .readout .label {
      opacity: 0.6;
      font-weight: 500;
      margin-right: 4px;
    }

    .placeholder {
      fill: color-mix(in srgb, var(--foreground) 35%, transparent);
      font-size: 11px;
      text-anchor: middle;
    }
  `;

  constructor() {
    super();
    this.connected = false;
    this.laneDist = {};
    this.radarAngle = null;
    this.radarDist = null;
    this.radarTs = 0;
    this.deadzone = false;
    this.fusedX = null;
    this.fusedY = null;
    this.trail = [];
    this._ws = null;
    this._tickTimer = null;
    this._lastLaneSeen = {};
    // Which lane currently "owns" the fused position, or null when none
    // does. See _handleLaneDistance() for why this exists.
    this._activeLane = null;
  }

  connectedCallback() {
    super.connectedCallback();
    this._initWebSocket();
    this._tickTimer = setInterval(() => this._pruneTrail(), 100);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this._ws) this._ws.close();
    if (this._tickTimer) clearInterval(this._tickTimer);
  }

  _initWebSocket() {
    this._ws = new WebSocket("ws://192.168.4.1:8080");

    this._ws.onopen = () => {
      this.connected = true;
    };

    this._ws.onclose = () => {
      this.connected = false;
      setTimeout(() => this._initWebSocket(), 3000);
    };

    this._ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);

        if (data.deadzone !== undefined) {
          this.deadzone = data.deadzone;
          return;
        }

        if (data.radar !== undefined) {
          this._handleRadar(data.radar.angle, data.radar.dist);
          return;
        }

        if (data.col !== undefined) {
          const now = Date.now();
          this._lastLaneSeen = { ...this._lastLaneSeen, [data.col]: now };
          if (data.dist !== undefined) {
            this.laneDist = { ...this.laneDist, [data.col]: { value: data.dist, ts: now } };
            this._handleLaneDistance(data.col, data.dist, now);
          }
        }
      } catch (err) {
        console.error("Player position: failed to parse message", err);
      }
    };
  }

  // Just records the latest sweep sample for the status pill and for
  // _handleLaneDistance()'s X-refinement below - it does NOT touch
  // _activeLane or push a fused position on its own.
  //
  // An earlier version let an in-field radar reading (re)claim the lock
  // outright, treating it as an "absolute" fix. That broke badly on real
  // hardware: the servo sweeps continuously through its whole arc, and
  // almost every angle resolves to *some* in-field point even with nobody
  // on the field (the back wall, the enclosure) - so the lock was
  // reassigning on nearly every sweep step, jumping across all 3 lanes
  // with no player anywhere near two of them. The radar's role is now
  // purely supportive: it only ever refines the X coordinate for
  // whichever lane the arrays have already locked, and only when its
  // angle actually agrees with that lane - see _handleLaneDistance().
  _handleRadar(angleDeg, distCm) {
    this.radarAngle = angleDeg;
    this.radarDist = distCm;
    this.radarTs = Date.now();
  }

  // The 3 lane arrays are treated as mutually exclusive: only one lane is
  // ever allowed to "own" the fused position at a time (this._activeLane).
  // If a second lane starts reporting a detection while another lane
  // already holds the lock, that second reading is ignored outright and
  // the display keeps showing the locked lane's own movement - it does
  // NOT jump, blend, or pick whichever is closer. The lock is only
  // released once the lane that holds it stops detecting (echoes back
  // out of range/no-echo, or goes quiet long enough to time out), at
  // which point the next lane to report a real detection acquires it.
  _handleLaneDistance(col, distCm, now) {
    const detecting = distCm < NO_ECHO_CM && distCm >= DEPTH_MIN_CM && distCm <= DEPTH_MAX_CM;

    if (this._activeLane === null) {
      if (!detecting) return; // nothing locked and nothing worth locking onto
      this._activeLane = col;
    } else if (this._activeLane !== col) {
      // A different lane already owns the lock and (as far as we know)
      // is still detecting - simultaneous detections are exactly the
      // case we don't trust, so this reading is dropped.
      return;
    } else if (!detecting) {
      // The lane holding the lock just lost its detection - release it,
      // and hide whatever dot was showing rather than leave a stale fix
      // on screen for a lane that isn't detecting anything any more.
      this._activeLane = null;
      this._clearFused();
      return;
    }

    // We only ever plot a position once the radar backs up an X for the
    // lane the arrays locked, with a fresh, angle-agreeing sample. The
    // radar never decides WHICH lane is locked - see _handleRadar() - it
    // only ever supplies the X for a lane the arrays already committed
    // to. There used to be a fallback here (LANE_CENTERS_CM[col], the
    // lane's fixed physical center) so a dot would still show without
    // radar confirmation - but that meant a lane locking onto a static
    // object at rest (a wall, the enclosure, wiring in the sensor's
    // cone) rendered as an exact, confident-looking position dead center
    // in the lane, which is misleading. Without a radar-confirmed X we
    // genuinely don't know where across the lane the player is - only
    // that lane 1 (say) has locked - so now we simply show no fix at all
    // until the radar actually sweeps back over the locked lane.
    const radarFresh = now - this.radarTs < RADAR_FRESH_MS && this.radarDist < NO_ECHO_CM;
    if (!radarFresh || radarLaneGuess(this.radarAngle) !== col) return;

    const radarFix = radarToXY(this.radarAngle, this.radarDist);
    if (!inField(radarFix.x, radarFix.y)) return;

    this._pushFused(radarFix.x, distCm, now);
  }

  _pushFused(x, y, ts) {
    this.fusedX = x;
    this.fusedY = y;
    const next = [...this.trail, { x, y, ts }];
    this.trail = next.length > TRAIL_MAX_POINTS ? next.slice(-TRAIL_MAX_POINTS) : next;
  }

  // Hides the dot immediately - used when the lock releases (lane stopped
  // detecting, or timed out silently) rather than leaving the last plotted
  // point on screen looking like a live position.
  _clearFused() {
    this.fusedX = null;
    this.fusedY = null;
  }

  _pruneTrail() {
    const now = Date.now();

    // Belt-and-braces release: if the lane holding the lock stops sending
    // messages entirely (rather than sending an explicit "no detection"
    // reading), _handleLaneDistance never gets a chance to release it -
    // so also drop the lock on a plain heartbeat timeout. Only do this
    // once that lane has actually been heard from.
    if (this._activeLane !== null) {
      const lastSeen = this._lastLaneSeen[this._activeLane];
      if (lastSeen !== undefined && now - lastSeen > ACTIVE_TIMEOUT_MS) {
        this._activeLane = null;
        this._clearFused();
      }
    }

    const cutoff = now - TRAIL_MAX_AGE_MS;
    if (this.trail.some((p) => p.ts < cutoff)) {
      this.trail = this.trail.filter((p) => p.ts >= cutoff);
    } else {
      this.requestUpdate();
    }
  }

  // cm/s heading, computed from the two most recent trail points that are
  // at least 60ms apart (avoids a div-by-near-zero on back-to-back samples
  // that land in the same tick).
  _velocity() {
    const pts = this.trail;
    if (pts.length < 2) return null;
    const last = pts[pts.length - 1];
    let prev = null;
    for (let i = pts.length - 2; i >= 0; i--) {
      if (last.ts - pts[i].ts >= 60) {
        prev = pts[i];
        break;
      }
    }
    if (!prev) return null;
    const dt = (last.ts - prev.ts) / 1000;
    if (dt <= 0) return null;
    const vx = (last.x - prev.x) / dt;
    const vy = (last.y - prev.y) / dt;
    return { vx, vy, speed: Math.sqrt(vx * vx + vy * vy) };
  }

  _anyLaneActive() {
    const now = Date.now();
    return Object.values(this._lastLaneSeen).some((ts) => now - ts < ACTIVE_TIMEOUT_MS);
  }

  render() {
    const SCALE = 1.5; // px per cm
    const marginX = 24;
    const marginY = 24;
    const fieldW = PLAY_WIDTH_CM * SCALE;
    const fieldH = DEPTH_MAX_CM * SCALE;
    const vbW = fieldW + marginX * 2;
    const vbH = fieldH + marginY * 2 + 20;

    const toPx = (xCm, yCm) => ({
      px: marginX + xCm * SCALE,
      py: marginY + yCm * SCALE,
    });

    const now = Date.now();
    const hasFix = this.fusedX !== null && this.fusedY !== null;
    const vel = this._velocity();
    const master = toPx(MASTER_X_CM, 0);

    return html`
      <div class="shell-container">
        <div class="shell-inner">
          <h2>Player Position (Triangulated)</h2>

          ${this.deadzone
            ? html`<div class="deadzone-banner">⚠ Player in dead-zone (&lt; ${DEPTH_MIN_CM}cm)</div>`
            : null}

          <div class="status-row">
            <div class="status-pill">
              <span class="dot-indicator ${this.connected ? "online" : "offline"}"></span>
              WS ${this.connected ? "connected" : "disconnected"}
            </div>
            <div class="status-pill">
              <span class="dot-indicator ${now - this.radarTs < RADAR_FRESH_MS * 2 ? "online" : "offline"}"></span>
              Radar ${now - this.radarTs < RADAR_FRESH_MS * 2 ? "live" : "idle"}
            </div>
            <div class="status-pill">
              <span class="dot-indicator ${this._anyLaneActive() ? "online" : "offline"}"></span>
              Lanes ${this._anyLaneActive() ? "reporting" : "quiet"}
            </div>
          </div>

          <div class="field-wrap">
            <svg viewBox="0 0 ${vbW} ${vbH}">
              <defs>
                <marker
                  id="arrowhead"
                  markerWidth="6"
                  markerHeight="6"
                  refX="5"
                  refY="3"
                  orient="auto"
                >
                  ${svg`<path d="M0,0 L6,3 L0,6 Z" fill="#ffe066" />`}
                </marker>
              </defs>

              <!-- play field + dead-zone band -->
              <rect
                class="field-boundary"
                x=${marginX}
                y=${marginY}
                width=${fieldW}
                height=${fieldH}
              />
              <rect
                class="deadzone-band"
                x=${marginX}
                y=${marginY}
                width=${fieldW}
                height=${DEPTH_MIN_CM * SCALE}
              />

              <!-- wall, at the top edge -->
              <line
                class="wall-line"
                x1=${marginX}
                y1=${marginY}
                x2=${marginX + fieldW}
                y2=${marginY}
              />

              <!-- lane reference guides (context only - not a zone grid).
                   The currently-locked lane (see _activeLane) is picked out
                   so it's visible which array actually owns the fix. -->
              ${LANE_CENTERS_CM.map((laneX, i) => {
                const p1 = toPx(laneX, 0);
                const p2 = toPx(laneX, DEPTH_MAX_CM);
                const locked = this._activeLane === i ? "locked" : "";
                return svg`
                  <line class="lane-guide ${locked}" x1=${p1.px} y1=${p1.py} x2=${p2.px} y2=${p2.py} />
                  <text class="lane-guide-label ${locked}" x=${p2.px} y=${p2.py + 12}>Lane ${i}</text>
                `;
              })}

              <!-- Master/Hub marker, at the wall -->
              <circle class="master-marker" cx=${master.px} cy=${master.py} r="4" />
              <text class="master-label" x=${master.px} y=${master.py - 8}>Master</text>

              <!-- movement trail -->
              ${this.trail.map((p) => {
                const px = toPx(p.x, p.y);
                const age = now - p.ts;
                const opacity = Math.max(0.05, 1 - age / TRAIL_MAX_AGE_MS);
                return svg`<circle class="trail-dot" cx=${px.px} cy=${px.py} r="2.5" opacity=${opacity} />`;
              })}

              <!-- live position + heading -->
              ${hasFix
                ? (() => {
                    const p = toPx(this.fusedX, this.fusedY);
                    const arrow =
                      vel && vel.speed > 5
                        ? (() => {
                            const scale = 0.15;
                            const ex = p.px + vel.vx * scale;
                            const ey = p.py + vel.vy * scale;
                            return svg`<line class="velocity-arrow" x1=${p.px} y1=${p.py} x2=${ex} y2=${ey} />`;
                          })()
                        : null;
                    return svg`
                      ${arrow}
                      <circle class="player-dot ${this.deadzone ? "alarm" : ""}" cx=${p.px} cy=${p.py} r="7" />
                    `;
                  })()
                : svg`<text class="placeholder" x=${marginX + fieldW / 2} y=${marginY + fieldH / 2}>
                    waiting for a detection...
                  </text>`}
            </svg>
          </div>

          <div class="readout">
            <span><span class="label">X</span>${hasFix ? `${this.fusedX.toFixed(0)}cm` : "-"}</span>
            <span><span class="label">Y</span>${hasFix ? `${this.fusedY.toFixed(0)}cm` : "-"}</span>
            <span><span class="label">Speed</span>${vel ? `${vel.speed.toFixed(0)}cm/s` : "-"}</span>
          </div>
        </div>
      </div>
    `;
  }
}

customElements.define("player-position", PlayerPosition);*/

/*import { LitElement, html, css, svg } from "lit";

// --- Real-world geometry (all in cm) ---
const PLAY_WIDTH_CM = 150; // matches the 1.5m-wide play area in the brief
const DEPTH_MIN_CM = 60; // dead-zone boundary (Naveem's alarm threshold)
const DEPTH_MAX_CM = 190;
const NO_ECHO_CM = 999; // sentinel both sensors use for "nothing detected"

// Fixed x for each lane's own forward-facing sensor - lane sensors have no
// angular resolution of their own, so their x is just "where the box is
// bolted", splitting the 150cm width into 3 equal thirds.
const LANE_CENTERS_CM = [25, 75, 125];

// The Hub/Master IS lane 1 (see Master.ino: "The Hub acts as Column 1"),
// and the radar servo lives on that same box, so the radar's origin is
// lane 1's x position.
const MASTER_X_CM = LANE_CENTERS_CM[1];

const RADAR_MIN_ANGLE = 15; // must match RadarScanner.h
const RADAR_MAX_ANGLE = 165;

const ACTIVE_TIMEOUT_MS = 2500; // no heartbeat within this window = offline
const RADAR_FRESH_MS = 1200; // how long a radar fix is trusted for X before falling back to lane-center X
const TRAIL_MAX_AGE_MS = 3000;
const TRAIL_MAX_POINTS = 80;

// Converts a radar (angle, distance) reading into a real-world (x, y) point
// in cm, with the origin at the Master's position on the wall and y
// increasing away from the wall into the play area. angle=90 is "straight
// ahead", angle=15/165 are the sweep's two extremes toward each side.
function radarToXY(angleDeg, distCm) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: MASTER_X_CM - distCm * Math.cos(rad),
    y: distCm * Math.sin(rad),
  };
}

// Which of the 3 lanes a given sweep angle roughly falls under - splits
// the sweep arc into equal thirds, same convention used on the Sensor Map
// tab's radar panel.
function radarLaneGuess(angleDeg) {
  const span = RADAR_MAX_ANGLE - RADAR_MIN_ANGLE;
  const frac = (angleDeg - RADAR_MIN_ANGLE) / span;
  return Math.min(2, Math.max(0, Math.floor(frac * 3)));
}

// True only for a point actually inside the 3-lane play area (0-150cm wide,
// 60-190cm deep). The servo sweeps a wider ~150 degree arc than the play
// area actually spans, so at the extreme angles - or on a stray long echo
// off something behind/beside the rig - the raw polar reading can land
// outside the field entirely. That's not a player, so it must never be
// treated as one.
function inField(x, y) {
  return x >= 0 && x <= PLAY_WIDTH_CM && y >= DEPTH_MIN_CM && y <= DEPTH_MAX_CM;
}

class PlayerPosition extends LitElement {
  static properties = {
    connected: { type: Boolean, state: true },
    laneDist: { type: Object, state: true }, // {col: {value, ts}}
    radarAngle: { type: Number, state: true },
    radarDist: { type: Number, state: true },
    radarTs: { type: Number, state: true },
    deadzone: { type: Boolean, state: true },
    fusedX: { type: Number, state: true },
    fusedY: { type: Number, state: true },
    trail: { type: Array, state: true },
  };

  static styles = css`
    :host {
      display: block;
      font-family: var(--font-sans);
    }

    .shell-container {
      display: flex;
      flex-direction: row;
      min-height: 100vh;
      width: 100vw;
      justify-content: center;
      align-items: center;
      background: var(--background);
      box-sizing: border-box;
    }

    .shell-inner {
      max-width: 640px;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 24px;
      box-sizing: border-box;
      width: 100%;
    }

    h2 {
      margin: 0 0 16px 0;
      color: var(--foreground);
      width: 100%;
    }

    .status-row {
      display: flex;
      gap: 8px;
      margin-bottom: 16px;
      flex-wrap: wrap;
      width: 100%;
    }

    .status-pill {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      border-radius: 999px;
      background: var(--card);
      border: 1px solid color-mix(in srgb, var(--foreground) 10%, transparent);
      font-size: 12px;
      font-weight: 600;
      color: var(--foreground);
    }

    .dot-indicator {
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: #ccc;
      flex-shrink: 0;
    }

    .dot-indicator.online {
      background: #2ecc71;
      box-shadow: 0 0 6px #2ecc71;
    }

    .dot-indicator.offline {
      background: #e74c3c;
    }

    .deadzone-banner {
      background: #e74c3c;
      color: white;
      padding: 8px 14px;
      border-radius: 8px;
      margin-bottom: 14px;
      font-weight: 700;
      display: inline-block;
      width: 100%;
      box-sizing: border-box;
      text-align: center;
    }

    .field-wrap {
      position: relative;
      width: 100%;
      border-radius: 1.25rem;
      background: #0a0f1a;
      box-shadow: var(--shadow-board);
      outline: 1px solid color-mix(in srgb, var(--foreground) 8%, transparent);
      padding: 16px;
      box-sizing: border-box;
    }

    .field-wrap svg {
      width: 100%;
      height: auto;
      display: block;
      overflow: visible;
    }

    .field-boundary {
      fill: #0e1730;
      stroke: color-mix(in srgb, var(--foreground) 25%, transparent);
      stroke-width: 1;
    }

    .deadzone-band {
      fill: rgba(231, 76, 60, 0.18);
    }

    .wall-line {
      stroke: #6fa8ff;
      stroke-width: 2;
    }

    .lane-guide {
      stroke: color-mix(in srgb, var(--foreground) 18%, transparent);
      stroke-width: 1;
      stroke-dasharray: 3 4;
    }

    .lane-guide.locked {
      stroke: #22d3ee;
      stroke-width: 1.5;
      stroke-dasharray: none;
      opacity: 0.6;
    }

    .lane-guide-label {
      fill: color-mix(in srgb, var(--foreground) 45%, transparent);
      font-size: 9px;
      text-anchor: middle;
    }

    .lane-guide-label.locked {
      fill: #22d3ee;
      font-weight: 700;
    }

    .master-marker {
      fill: #6fa8ff;
    }

    .master-label {
      fill: #6fa8ff;
      font-size: 9px;
      font-weight: 700;
      text-anchor: middle;
    }

    .trail-dot {
      fill: #22d3ee;
    }

    .player-dot {
      fill: #22d3ee;
      filter: drop-shadow(0 0 6px rgba(34, 211, 238, 0.9));
    }

    .player-dot.alarm {
      fill: #ffcc00;
      filter: drop-shadow(0 0 8px rgba(255, 204, 0, 0.9));
    }

    .velocity-arrow {
      stroke: #ffe066;
      stroke-width: 2;
      fill: none;
      marker-end: url(#arrowhead);
    }

    .readout {
      display: flex;
      gap: 18px;
      flex-wrap: wrap;
      margin-top: 14px;
      font-size: 13px;
      font-weight: 600;
      color: var(--foreground);
      font-variant-numeric: tabular-nums;
    }

    .readout .label {
      opacity: 0.6;
      font-weight: 500;
      margin-right: 4px;
    }

    .placeholder {
      fill: color-mix(in srgb, var(--foreground) 35%, transparent);
      font-size: 11px;
      text-anchor: middle;
    }
  `;

  constructor() {
    super();
    this.connected = false;
    this.laneDist = {};
    this.radarAngle = null;
    this.radarDist = null;
    this.radarTs = 0;
    this.deadzone = false;
    this.fusedX = null;
    this.fusedY = null;
    this.trail = [];
    this._ws = null;
    this._tickTimer = null;
    this._lastLaneSeen = {};
    // Which lane currently "owns" the fused position, or null when none
    // does. See _handleLaneDistance() for why this exists.
    this._activeLane = null;
  }

  connectedCallback() {
    super.connectedCallback();
    this._initWebSocket();
    this._tickTimer = setInterval(() => this._pruneTrail(), 100);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this._ws) this._ws.close();
    if (this._tickTimer) clearInterval(this._tickTimer);
  }

  _initWebSocket() {
    this._ws = new WebSocket("ws://192.168.4.1:8080");

    this._ws.onopen = () => {
      this.connected = true;
    };

    this._ws.onclose = () => {
      this.connected = false;
      setTimeout(() => this._initWebSocket(), 3000);
    };

    this._ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);

        if (data.deadzone !== undefined) {
          this.deadzone = data.deadzone;
          return;
        }

        if (data.radar !== undefined) {
          this._handleRadar(data.radar.angle, data.radar.dist);
          return;
        }

        if (data.col !== undefined) {
          const now = Date.now();
          this._lastLaneSeen = { ...this._lastLaneSeen, [data.col]: now };
          if (data.dist !== undefined) {
            this.laneDist = { ...this.laneDist, [data.col]: { value: data.dist, ts: now } };
            this._handleLaneDistance(data.col, data.dist, now);
          }
        }
      } catch (err) {
        console.error("Player position: failed to parse message", err);
      }
    };
  }

  // Just records the latest sweep sample for the status pill and for
  // _handleLaneDistance()'s X-refinement below - it does NOT touch
  // _activeLane or push a fused position on its own.
  //
  // An earlier version let an in-field radar reading (re)claim the lock
  // outright, treating it as an "absolute" fix. That broke badly on real
  // hardware: the servo sweeps continuously through its whole arc, and
  // almost every angle resolves to *some* in-field point even with nobody
  // on the field (the back wall, the enclosure) - so the lock was
  // reassigning on nearly every sweep step, jumping across all 3 lanes
  // with no player anywhere near two of them. The radar's role is now
  // purely supportive: it only ever refines the X coordinate for
  // whichever lane the arrays have already locked, and only when its
  // angle actually agrees with that lane - see _handleLaneDistance().
  _handleRadar(angleDeg, distCm) {
    this.radarAngle = angleDeg;
    this.radarDist = distCm;
    this.radarTs = Date.now();
  }

  // The 3 lane arrays are treated as mutually exclusive: only one lane is
  // ever allowed to "own" the fused position at a time (this._activeLane).
  // If a second lane starts reporting a detection while another lane
  // already holds the lock, that second reading is ignored outright and
  // the display keeps showing the locked lane's own movement - it does
  // NOT jump, blend, or pick whichever is closer. The lock is only
  // released once the lane that holds it stops detecting (echoes back
  // out of range/no-echo, or goes quiet long enough to time out), at
  // which point the next lane to report a real detection acquires it.
  _handleLaneDistance(col, distCm, now) {
    const detecting = distCm < NO_ECHO_CM && distCm >= DEPTH_MIN_CM && distCm <= DEPTH_MAX_CM;

    if (this._activeLane === null) {
      if (!detecting) return; // nothing locked and nothing worth locking onto
      this._activeLane = col;
    } else if (this._activeLane !== col) {
      // A different lane already owns the lock and (as far as we know)
      // is still detecting - simultaneous detections are exactly the
      // case we don't trust, so this reading is dropped.
      return;
    } else if (!detecting) {
      // The lane holding the lock just lost its detection - release it.
      this._activeLane = null;
      return;
    }

    // A fresh, angle-agreeing radar sample refines X for the lane the
    // arrays already locked; otherwise fall back to that lane's known
    // physical center. The radar never decides WHICH lane is locked -
    // see _handleRadar() - it only ever sharpens the X of a lane the
    // arrays already committed to.
    const radarFresh = now - this.radarTs < RADAR_FRESH_MS && this.radarDist < NO_ECHO_CM;
    let x = LANE_CENTERS_CM[col];
    if (radarFresh && radarLaneGuess(this.radarAngle) === col) {
      const radarFix = radarToXY(this.radarAngle, this.radarDist);
      if (inField(radarFix.x, radarFix.y)) x = radarFix.x;
    }

    this._pushFused(x, distCm, now);
  }

  _pushFused(x, y, ts) {
    this.fusedX = x;
    this.fusedY = y;
    const next = [...this.trail, { x, y, ts }];
    this.trail = next.length > TRAIL_MAX_POINTS ? next.slice(-TRAIL_MAX_POINTS) : next;
  }

  _pruneTrail() {
    const now = Date.now();

    // Belt-and-braces release: if the lane holding the lock stops sending
    // messages entirely (rather than sending an explicit "no detection"
    // reading), _handleLaneDistance never gets a chance to release it -
    // so also drop the lock on a plain heartbeat timeout. Only do this
    // once that lane has actually been heard from - the radar can also
    // claim the lock (see _handleRadar) for a lane that hasn't sent a
    // single message yet, and that must NOT be treated as "timed out".
    if (this._activeLane !== null) {
      const lastSeen = this._lastLaneSeen[this._activeLane];
      if (lastSeen !== undefined && now - lastSeen > ACTIVE_TIMEOUT_MS) {
        this._activeLane = null;
      }
    }

    const cutoff = now - TRAIL_MAX_AGE_MS;
    if (this.trail.some((p) => p.ts < cutoff)) {
      this.trail = this.trail.filter((p) => p.ts >= cutoff);
    } else {
      this.requestUpdate();
    }
  }

  // cm/s heading, computed from the two most recent trail points that are
  // at least 60ms apart (avoids a div-by-near-zero on back-to-back samples
  // that land in the same tick).
  _velocity() {
    const pts = this.trail;
    if (pts.length < 2) return null;
    const last = pts[pts.length - 1];
    let prev = null;
    for (let i = pts.length - 2; i >= 0; i--) {
      if (last.ts - pts[i].ts >= 60) {
        prev = pts[i];
        break;
      }
    }
    if (!prev) return null;
    const dt = (last.ts - prev.ts) / 1000;
    if (dt <= 0) return null;
    const vx = (last.x - prev.x) / dt;
    const vy = (last.y - prev.y) / dt;
    return { vx, vy, speed: Math.sqrt(vx * vx + vy * vy) };
  }

  _anyLaneActive() {
    const now = Date.now();
    return Object.values(this._lastLaneSeen).some((ts) => now - ts < ACTIVE_TIMEOUT_MS);
  }

  render() {
    const SCALE = 1.5; // px per cm
    const marginX = 24;
    const marginY = 24;
    const fieldW = PLAY_WIDTH_CM * SCALE;
    const fieldH = DEPTH_MAX_CM * SCALE;
    const vbW = fieldW + marginX * 2;
    const vbH = fieldH + marginY * 2 + 20;

    const toPx = (xCm, yCm) => ({
      px: marginX + xCm * SCALE,
      py: marginY + yCm * SCALE,
    });

    const now = Date.now();
    const hasFix = this.fusedX !== null && this.fusedY !== null;
    const vel = this._velocity();
    const master = toPx(MASTER_X_CM, 0);

    return html`
      <div class="shell-container">
        <div class="shell-inner">
          <h2>Player Position (Triangulated)</h2>

          ${this.deadzone
            ? html`<div class="deadzone-banner">⚠ Player in dead-zone (&lt; ${DEPTH_MIN_CM}cm)</div>`
            : null}

          <div class="status-row">
            <div class="status-pill">
              <span class="dot-indicator ${this.connected ? "online" : "offline"}"></span>
              WS ${this.connected ? "connected" : "disconnected"}
            </div>
            <div class="status-pill">
              <span class="dot-indicator ${now - this.radarTs < RADAR_FRESH_MS * 2 ? "online" : "offline"}"></span>
              Radar ${now - this.radarTs < RADAR_FRESH_MS * 2 ? "live" : "idle"}
            </div>
            <div class="status-pill">
              <span class="dot-indicator ${this._anyLaneActive() ? "online" : "offline"}"></span>
              Lanes ${this._anyLaneActive() ? "reporting" : "quiet"}
            </div>
          </div>

          <div class="field-wrap">
            <svg viewBox="0 0 ${vbW} ${vbH}">
              <defs>
                <marker
                  id="arrowhead"
                  markerWidth="6"
                  markerHeight="6"
                  refX="5"
                  refY="3"
                  orient="auto"
                >
                  ${svg`<path d="M0,0 L6,3 L0,6 Z" fill="#ffe066" />`}
                </marker>
              </defs>

              <!-- play field + dead-zone band -->
              <rect
                class="field-boundary"
                x=${marginX}
                y=${marginY}
                width=${fieldW}
                height=${fieldH}
              />
              <rect
                class="deadzone-band"
                x=${marginX}
                y=${marginY}
                width=${fieldW}
                height=${DEPTH_MIN_CM * SCALE}
              />

              <!-- wall, at the top edge -->
              <line
                class="wall-line"
                x1=${marginX}
                y1=${marginY}
                x2=${marginX + fieldW}
                y2=${marginY}
              />

              <!-- lane reference guides (context only - not a zone grid).
                   The currently-locked lane (see _activeLane) is picked out
                   so it's visible which array actually owns the fix. -->
              ${LANE_CENTERS_CM.map((laneX, i) => {
                const p1 = toPx(laneX, 0);
                const p2 = toPx(laneX, DEPTH_MAX_CM);
                const locked = this._activeLane === i ? "locked" : "";
                return svg`
                  <line class="lane-guide ${locked}" x1=${p1.px} y1=${p1.py} x2=${p2.px} y2=${p2.py} />
                  <text class="lane-guide-label ${locked}" x=${p2.px} y=${p2.py + 12}>Lane ${i}</text>
                `;
              })}

              <!-- Master/Hub marker, at the wall -->
              <circle class="master-marker" cx=${master.px} cy=${master.py} r="4" />
              <text class="master-label" x=${master.px} y=${master.py - 8}>Master</text>

              <!-- movement trail -->
              ${this.trail.map((p) => {
                const px = toPx(p.x, p.y);
                const age = now - p.ts;
                const opacity = Math.max(0.05, 1 - age / TRAIL_MAX_AGE_MS);
                return svg`<circle class="trail-dot" cx=${px.px} cy=${px.py} r="2.5" opacity=${opacity} />`;
              })}

              <!-- live position + heading -->
              ${hasFix
                ? (() => {
                    const p = toPx(this.fusedX, this.fusedY);
                    const arrow =
                      vel && vel.speed > 5
                        ? (() => {
                            const scale = 0.15;
                            const ex = p.px + vel.vx * scale;
                            const ey = p.py + vel.vy * scale;
                            return svg`<line class="velocity-arrow" x1=${p.px} y1=${p.py} x2=${ex} y2=${ey} />`;
                          })()
                        : null;
                    return svg`
                      ${arrow}
                      <circle class="player-dot ${this.deadzone ? "alarm" : ""}" cx=${p.px} cy=${p.py} r="7" />
                    `;
                  })()
                : svg`<text class="placeholder" x=${marginX + fieldW / 2} y=${marginY + fieldH / 2}>
                    waiting for a detection...
                  </text>`}
            </svg>
          </div>

          <div class="readout">
            <span><span class="label">X</span>${hasFix ? `${this.fusedX.toFixed(0)}cm` : "-"}</span>
            <span><span class="label">Y</span>${hasFix ? `${this.fusedY.toFixed(0)}cm` : "-"}</span>
            <span><span class="label">Speed</span>${vel ? `${vel.speed.toFixed(0)}cm/s` : "-"}</span>
          </div>
        </div>
      </div>
    `;
  }
}

customElements.define("player-position", PlayerPosition);*/

/*import { LitElement, html, css, svg } from "lit";

// --- Real-world geometry (all in cm) ---
const PLAY_WIDTH_CM = 150; // matches the 1.5m-wide play area in the brief
const DEPTH_MIN_CM = 60; // dead-zone boundary (Naveem's alarm threshold)
const DEPTH_MAX_CM = 190;
const NO_ECHO_CM = 999; // sentinel both sensors use for "nothing detected"

// Fixed x for each lane's own forward-facing sensor - lane sensors have no
// angular resolution of their own, so their x is just "where the box is
// bolted", splitting the 150cm width into 3 equal thirds.
const LANE_CENTERS_CM = [25, 75, 125];

// The Hub/Master IS lane 1 (see Master.ino: "The Hub acts as Column 1"),
// and the radar servo lives on that same box, so the radar's origin is
// lane 1's x position.
const MASTER_X_CM = LANE_CENTERS_CM[1];

const RADAR_MIN_ANGLE = 15; // must match RadarScanner.h
const RADAR_MAX_ANGLE = 165;

const ACTIVE_TIMEOUT_MS = 2500; // no heartbeat within this window = offline
const RADAR_FRESH_MS = 1200; // how long a radar fix is trusted for X before falling back to lane-center X
const TRAIL_MAX_AGE_MS = 3000;
const TRAIL_MAX_POINTS = 80;

// Converts a radar (angle, distance) reading into a real-world (x, y) point
// in cm, with the origin at the Master's position on the wall and y
// increasing away from the wall into the play area. angle=90 is "straight
// ahead", angle=15/165 are the sweep's two extremes toward each side.
function radarToXY(angleDeg, distCm) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: MASTER_X_CM - distCm * Math.cos(rad),
    y: distCm * Math.sin(rad),
  };
}

// Which of the 3 lanes a given sweep angle roughly falls under - splits
// the sweep arc into equal thirds, same convention used on the Sensor Map
// tab's radar panel.
function radarLaneGuess(angleDeg) {
  const span = RADAR_MAX_ANGLE - RADAR_MIN_ANGLE;
  const frac = (angleDeg - RADAR_MIN_ANGLE) / span;
  return Math.min(2, Math.max(0, Math.floor(frac * 3)));
}

class PlayerPosition extends LitElement {
  static properties = {
    connected: { type: Boolean, state: true },
    laneDist: { type: Object, state: true }, // {col: {value, ts}}
    radarAngle: { type: Number, state: true },
    radarDist: { type: Number, state: true },
    radarTs: { type: Number, state: true },
    deadzone: { type: Boolean, state: true },
    fusedX: { type: Number, state: true },
    fusedY: { type: Number, state: true },
    trail: { type: Array, state: true },
  };

  static styles = css`
    :host {
      display: block;
      font-family: var(--font-sans);
    }

    .shell-container {
      display: flex;
      flex-direction: row;
      min-height: 100vh;
      width: 100vw;
      justify-content: center;
      align-items: center;
      background: var(--background);
      box-sizing: border-box;
    }

    .shell-inner {
      max-width: 640px;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 24px;
      box-sizing: border-box;
      width: 100%;
    }

    h2 {
      margin: 0 0 16px 0;
      color: var(--foreground);
      width: 100%;
    }

    .status-row {
      display: flex;
      gap: 8px;
      margin-bottom: 16px;
      flex-wrap: wrap;
      width: 100%;
    }

    .status-pill {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      border-radius: 999px;
      background: var(--card);
      border: 1px solid color-mix(in srgb, var(--foreground) 10%, transparent);
      font-size: 12px;
      font-weight: 600;
      color: var(--foreground);
    }

    .dot-indicator {
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: #ccc;
      flex-shrink: 0;
    }

    .dot-indicator.online {
      background: #2ecc71;
      box-shadow: 0 0 6px #2ecc71;
    }

    .dot-indicator.offline {
      background: #e74c3c;
    }

    .deadzone-banner {
      background: #e74c3c;
      color: white;
      padding: 8px 14px;
      border-radius: 8px;
      margin-bottom: 14px;
      font-weight: 700;
      display: inline-block;
      width: 100%;
      box-sizing: border-box;
      text-align: center;
    }

    .field-wrap {
      position: relative;
      width: 100%;
      border-radius: 1.25rem;
      background: #0a0f1a;
      box-shadow: var(--shadow-board);
      outline: 1px solid color-mix(in srgb, var(--foreground) 8%, transparent);
      padding: 16px;
      box-sizing: border-box;
    }

    .field-wrap svg {
      width: 100%;
      height: auto;
      display: block;
      overflow: visible;
    }

    .field-boundary {
      fill: #0e1730;
      stroke: color-mix(in srgb, var(--foreground) 25%, transparent);
      stroke-width: 1;
    }

    .deadzone-band {
      fill: rgba(231, 76, 60, 0.18);
    }

    .wall-line {
      stroke: #6fa8ff;
      stroke-width: 2;
    }

    .lane-guide {
      stroke: color-mix(in srgb, var(--foreground) 18%, transparent);
      stroke-width: 1;
      stroke-dasharray: 3 4;
    }

    .lane-guide-label {
      fill: color-mix(in srgb, var(--foreground) 45%, transparent);
      font-size: 9px;
      text-anchor: middle;
    }

    .master-marker {
      fill: #6fa8ff;
    }

    .master-label {
      fill: #6fa8ff;
      font-size: 9px;
      font-weight: 700;
      text-anchor: middle;
    }

    .trail-dot {
      fill: #22d3ee;
    }

    .player-dot {
      fill: #22d3ee;
      filter: drop-shadow(0 0 6px rgba(34, 211, 238, 0.9));
    }

    .player-dot.alarm {
      fill: #ffcc00;
      filter: drop-shadow(0 0 8px rgba(255, 204, 0, 0.9));
    }

    .velocity-arrow {
      stroke: #ffe066;
      stroke-width: 2;
      fill: none;
      marker-end: url(#arrowhead);
    }

    .readout {
      display: flex;
      gap: 18px;
      flex-wrap: wrap;
      margin-top: 14px;
      font-size: 13px;
      font-weight: 600;
      color: var(--foreground);
      font-variant-numeric: tabular-nums;
    }

    .readout .label {
      opacity: 0.6;
      font-weight: 500;
      margin-right: 4px;
    }

    .placeholder {
      fill: color-mix(in srgb, var(--foreground) 35%, transparent);
      font-size: 11px;
      text-anchor: middle;
    }
  `;

  constructor() {
    super();
    this.connected = false;
    this.laneDist = {};
    this.radarAngle = null;
    this.radarDist = null;
    this.radarTs = 0;
    this.deadzone = false;
    this.fusedX = null;
    this.fusedY = null;
    this.trail = [];
    this._ws = null;
    this._tickTimer = null;
    this._lastLaneSeen = {};
  }

  connectedCallback() {
    super.connectedCallback();
    this._initWebSocket();
    this._tickTimer = setInterval(() => this._pruneTrail(), 100);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this._ws) this._ws.close();
    if (this._tickTimer) clearInterval(this._tickTimer);
  }

  _initWebSocket() {
    this._ws = new WebSocket("ws://192.168.4.1:8080");

    this._ws.onopen = () => {
      this.connected = true;
    };

    this._ws.onclose = () => {
      this.connected = false;
      setTimeout(() => this._initWebSocket(), 3000);
    };

    this._ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);

        if (data.deadzone !== undefined) {
          this.deadzone = data.deadzone;
          return;
        }

        if (data.radar !== undefined) {
          this._handleRadar(data.radar.angle, data.radar.dist);
          return;
        }

        if (data.col !== undefined) {
          const now = Date.now();
          this._lastLaneSeen = { ...this._lastLaneSeen, [data.col]: now };
          if (data.dist !== undefined) {
            this.laneDist = { ...this.laneDist, [data.col]: { value: data.dist, ts: now } };
            this._handleLaneDistance(data.col, data.dist, now);
          }
        }
      } catch (err) {
        console.error("Player position: failed to parse message", err);
      }
    };
  }

  // A fresh radar hit is the most accurate X we have, and at the instant
  // it arrives it's a complete 2D fix on its own - push it straight in.
  // The lane sensors then take over refining Y (much faster update rate)
  // until the next radar pass comes around to correct X again.
  _handleRadar(angleDeg, distCm) {
    const now = Date.now();
    this.radarAngle = angleDeg;
    this.radarDist = distCm;
    this.radarTs = now;
    if (distCm >= NO_ECHO_CM) return; // nothing in the sweep path this step

    const { x, y } = radarToXY(angleDeg, distCm);
    this._pushFused(x, y, now);
  }

  // Same "closest fresh reading wins" rule as the Sensor Map tab, just
  // without snapping the result into a 10cm zone bucket.
  _bestActiveLane() {
    let best = null;
    const now = Date.now();
    for (let col = 0; col < 3; col++) {
      const entry = this.laneDist[col];
      if (!entry) continue;
      if (now - entry.ts > ACTIVE_TIMEOUT_MS) continue;
      if (entry.value >= NO_ECHO_CM || entry.value > DEPTH_MAX_CM) continue;
      if (!best || entry.value < best.value) best = { col, value: entry.value };
    }
    return best;
  }

  _handleLaneDistance(col, distCm, now) {
    const best = this._bestActiveLane();
    if (!best || best.col !== col) return; // a different lane is the real detection right now
    if (distCm < DEPTH_MIN_CM) return; // dead-zone - the alarm banner covers this, don't plot it as a position

    // Trust a recent radar fix for X over the lane's fixed center, but
    // only when the radar's own angle agrees with the lane that's
    // actually firing - otherwise fall back to that lane's known
    // physical center so X is never left stale from a stale radar pass.
    const radarFresh = now - this.radarTs < RADAR_FRESH_MS && this.radarDist < NO_ECHO_CM;
    let x = LANE_CENTERS_CM[col];
    if (radarFresh && radarLaneGuess(this.radarAngle) === col) {
      x = radarToXY(this.radarAngle, this.radarDist).x;
    }

    this._pushFused(x, distCm, now);
  }

  _pushFused(x, y, ts) {
    this.fusedX = x;
    this.fusedY = y;
    const next = [...this.trail, { x, y, ts }];
    this.trail = next.length > TRAIL_MAX_POINTS ? next.slice(-TRAIL_MAX_POINTS) : next;
  }

  _pruneTrail() {
    const cutoff = Date.now() - TRAIL_MAX_AGE_MS;
    if (this.trail.some((p) => p.ts < cutoff)) {
      this.trail = this.trail.filter((p) => p.ts >= cutoff);
    } else {
      this.requestUpdate();
    }
  }

  // cm/s heading, computed from the two most recent trail points that are
  // at least 60ms apart (avoids a div-by-near-zero on back-to-back samples
  // that land in the same tick).
  _velocity() {
    const pts = this.trail;
    if (pts.length < 2) return null;
    const last = pts[pts.length - 1];
    let prev = null;
    for (let i = pts.length - 2; i >= 0; i--) {
      if (last.ts - pts[i].ts >= 60) {
        prev = pts[i];
        break;
      }
    }
    if (!prev) return null;
    const dt = (last.ts - prev.ts) / 1000;
    if (dt <= 0) return null;
    const vx = (last.x - prev.x) / dt;
    const vy = (last.y - prev.y) / dt;
    return { vx, vy, speed: Math.sqrt(vx * vx + vy * vy) };
  }

  _anyLaneActive() {
    const now = Date.now();
    return Object.values(this._lastLaneSeen).some((ts) => now - ts < ACTIVE_TIMEOUT_MS);
  }

  render() {
    const SCALE = 1.5; // px per cm
    const marginX = 24;
    const marginY = 24;
    const fieldW = PLAY_WIDTH_CM * SCALE;
    const fieldH = DEPTH_MAX_CM * SCALE;
    const vbW = fieldW + marginX * 2;
    const vbH = fieldH + marginY * 2 + 20;

    const toPx = (xCm, yCm) => ({
      px: marginX + xCm * SCALE,
      py: marginY + yCm * SCALE,
    });

    const now = Date.now();
    const hasFix = this.fusedX !== null && this.fusedY !== null;
    const vel = this._velocity();
    const master = toPx(MASTER_X_CM, 0);

    return html`
      <div class="shell-container">
        <div class="shell-inner">
          <h2>Player Position (Triangulated)</h2>

          ${this.deadzone
            ? html`<div class="deadzone-banner">⚠ Player in dead-zone (&lt; ${DEPTH_MIN_CM}cm)</div>`
            : null}

          <div class="status-row">
            <div class="status-pill">
              <span class="dot-indicator ${this.connected ? "online" : "offline"}"></span>
              WS ${this.connected ? "connected" : "disconnected"}
            </div>
            <div class="status-pill">
              <span class="dot-indicator ${now - this.radarTs < RADAR_FRESH_MS * 2 ? "online" : "offline"}"></span>
              Radar ${now - this.radarTs < RADAR_FRESH_MS * 2 ? "live" : "idle"}
            </div>
            <div class="status-pill">
              <span class="dot-indicator ${this._anyLaneActive() ? "online" : "offline"}"></span>
              Lanes ${this._anyLaneActive() ? "reporting" : "quiet"}
            </div>
          </div>

          <div class="field-wrap">
            <svg viewBox="0 0 ${vbW} ${vbH}">
              <defs>
                <marker
                  id="arrowhead"
                  markerWidth="6"
                  markerHeight="6"
                  refX="5"
                  refY="3"
                  orient="auto"
                >
                  ${svg`<path d="M0,0 L6,3 L0,6 Z" fill="#ffe066" />`}
                </marker>
              </defs>

              <!-- play field + dead-zone band -->
              <rect
                class="field-boundary"
                x=${marginX}
                y=${marginY}
                width=${fieldW}
                height=${fieldH}
              />
              <rect
                class="deadzone-band"
                x=${marginX}
                y=${marginY}
                width=${fieldW}
                height=${DEPTH_MIN_CM * SCALE}
              />

              <!-- wall, at the top edge -->
              <line
                class="wall-line"
                x1=${marginX}
                y1=${marginY}
                x2=${marginX + fieldW}
                y2=${marginY}
              />

              <!-- lane reference guides (context only - not a zone grid) -->
              ${LANE_CENTERS_CM.map((laneX, i) => {
                const p1 = toPx(laneX, 0);
                const p2 = toPx(laneX, DEPTH_MAX_CM);
                return svg`
                  <line class="lane-guide" x1=${p1.px} y1=${p1.py} x2=${p2.px} y2=${p2.py} />
                  <text class="lane-guide-label" x=${p2.px} y=${p2.py + 12}>Lane ${i}</text>
                `;
              })}

              <!-- Master/Hub marker, at the wall -->
              <circle class="master-marker" cx=${master.px} cy=${master.py} r="4" />
              <text class="master-label" x=${master.px} y=${master.py - 8}>Master</text>

              <!-- movement trail -->
              ${this.trail.map((p) => {
                const px = toPx(p.x, p.y);
                const age = now - p.ts;
                const opacity = Math.max(0.05, 1 - age / TRAIL_MAX_AGE_MS);
                return svg`<circle class="trail-dot" cx=${px.px} cy=${px.py} r="2.5" opacity=${opacity} />`;
              })}

              <!-- live position + heading -->
              ${hasFix
                ? (() => {
                    const p = toPx(this.fusedX, this.fusedY);
                    const arrow =
                      vel && vel.speed > 5
                        ? (() => {
                            const scale = 0.15;
                            const ex = p.px + vel.vx * scale;
                            const ey = p.py + vel.vy * scale;
                            return svg`<line class="velocity-arrow" x1=${p.px} y1=${p.py} x2=${ex} y2=${ey} />`;
                          })()
                        : null;
                    return svg`
                      ${arrow}
                      <circle class="player-dot ${this.deadzone ? "alarm" : ""}" cx=${p.px} cy=${p.py} r="7" />
                    `;
                  })()
                : svg`<text class="placeholder" x=${marginX + fieldW / 2} y=${marginY + fieldH / 2}>
                    waiting for a detection...
                  </text>`}
            </svg>
          </div>

          <div class="readout">
            <span><span class="label">X</span>${hasFix ? `${this.fusedX.toFixed(0)}cm` : "-"}</span>
            <span><span class="label">Y</span>${hasFix ? `${this.fusedY.toFixed(0)}cm` : "-"}</span>
            <span><span class="label">Speed</span>${vel ? `${vel.speed.toFixed(0)}cm/s` : "-"}</span>
          </div>
        </div>
      </div>
    `;
  }
}

customElements.define("player-position", PlayerPosition);*/