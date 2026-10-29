import { LitElement, html, css, svg } from "lit";

// Renders the motor/radar sensor's sweep (ESP32_Master_System/Master/
// RadarScanner.h + HubWrapper::broadcastRadar()) as a classic sweeping
// radar display, and derives a simple "which way is the player moving"
// readout from it. Monitor-only, by design - this sensor's data never
// reaches the game or the lane lock (see LaneArbiter.h / HubWrapper.h's
// comments on broadcastRadar()). This component just displays what the
// radar sees; it doesn't feed anything back into the firmware.

// --- Must mirror the firmware's own geometry/constants exactly ------------
// (RadarScanner.h's sweep limits, PlayerDetector.h's DEPTH_MIN/MAX_CM, and
// the polar->cartesian + in-field test documented in
// claude/triangulation-algorithm.md, sections 2-3).
const RADAR_MIN_ANGLE = 15;
const RADAR_MAX_ANGLE = 165;
const MASTER_X_CM = 75; // lane 1 (Hub) center - the radar's own x-position
const PLAY_WIDTH_CM = 150;
const DEPTH_MIN_CM = 60;
const DEPTH_MAX_CM = 200;
const NO_ECHO_CM = 999;

function radarToXY(angleDeg, distCm) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: MASTER_X_CM - distCm * Math.cos(rad),
    y: distCm * Math.sin(rad),
  };
}

function inField(x, y) {
  return x >= 0 && x <= PLAY_WIDTH_CM && y >= DEPTH_MIN_CM && y <= DEPTH_MAX_CM;
}

// --- Direction-trend tuning -------------------------------------------
// How far back "recent" goes when deciding which way the player is
// trending. A full sweep pass (15deg-165deg at 5deg/20ms-ish, but only
// actually stepped once per radar turn slot - see HubWrapper's 4-slot
// schedule) takes a little over a second one-way, so this window spans
// roughly one full back-and-forth pass.
// The firmware steps the radar once per 13-slot pattern (~325 ms), so one
// one-way sweep of 10 steps takes ~3.3 s. The window has to cover about a
// full back-and-forth pass (~6.5 s) or there are rarely 3 echoes in it.
const TREND_WINDOW_MS = 7000;
const MIN_SAMPLES_FOR_TREND = 3;
// Minimum swing in the average sweep angle (old half of the window vs new
// half) before we call it a real left/right trend rather than noise/jitter
// around a stationary player.
// Sweep steps are 15 deg, so one step of difference must not count as a trend.
const ANGLE_TREND_THRESHOLD_DEG = 20;

// How long a radar-detected point stays visible in the fading trail, for
// the classic "afterglow" radar look.
// Slow sweep (one step per ~325 ms) -> keep dots visible for a full pass.
const BLIP_FADE_MS = 4000;
const MAX_BLIPS = 60;

const ACTIVE_TIMEOUT_MS = 2500; // no radar sample within this window = offline

class RadarSweep extends LitElement {
  static properties = {
    connected: { type: Boolean, state: true },
    _angle: { type: Number, state: true },
    _lastSampleTs: { type: Number, state: true },
  };

  static styles = css`
    :host {
      display: block;
      font-family: var(--font-sans);
      display: flex;
      justify-content: center;
      margin: 24px auto 0;
      align-items: center;
      text-align: center;
    }

    .shell-inner {
      width: 100%;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      box-sizing: border-box;
    }

    .status-row {
      display: flex;
      gap: 6px;
      margin: 0 auto;
      margin-bottom: 10px;
      justify-content: center;
      flex-wrap: wrap;
      width: 100%;
      max-width: 350px;
    }

    .status-pill {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 2px 12px;
      border-radius: 999px;
      background: var(--card);
      border: 1px solid color-mix(in srgb, var(--foreground) 10%, transparent);
      font-size: 12px;
      font-weight: 600;
      color: var(--foreground);
    }

    .dot {
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: #ccc;
      flex-shrink: 0;
    }

    .dot.online {
      background: #2ecc71;
      box-shadow: 0 0 6px #2ecc71;
    }

    .dot.offline {
      background: #e74c3c;
    }

    .direction-pill {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 6px 18px;
      border-radius: 999px;
      background: var(--card);
      border: 1px solid color-mix(in srgb, var(--foreground) 10%, transparent);
      font-size: 15px;
      font-weight: 800;
      color: var(--foreground);
      margin-bottom: 12px;
    }

    .readout {
      font-size: 12px;
      color: color-mix(in srgb, var(--foreground) 60%, transparent);
      margin: -6px 0 10px;
    }

    .direction-arrow {
      font-size: 18px;
      line-height: 1;
    }

    .board-wrap {
      position: relative;
      width: 100%;
      max-width: 28rem;
      border-radius: 20px;
      background: var(--game-board);
      box-shadow: var(--shadow-board);
      outline: 1px solid color-mix(in srgb, var(--foreground) 5%, transparent);
      padding: 14px;
      box-sizing: border-box;
    }

    .board-title {
      font-size: 13px;
      font-weight: 700;
      color: var(--foreground);
      margin: 0 0 10px;
      text-align: center;
    }

    svg {
      display: block;
      width: 100%;
      height: auto;
    }

    .lane-label {
      font-size: 9px;
      font-weight: 700;
      fill: color-mix(in srgb, var(--foreground) 55%, transparent);
      text-anchor: middle;
    }

    .range-ring {
      fill: none;
      stroke: color-mix(in srgb, var(--foreground) 12%, transparent);
      stroke-width: 1;
    }

    .angle-line {
      stroke: color-mix(in srgb, var(--foreground) 10%, transparent);
      stroke-width: 1;
    }

    .sweep-line {
      stroke: #2ecc71;
      stroke-width: 2;
      transition: none;
    }

    .sweep-line.stale {
      stroke: color-mix(in srgb, var(--foreground) 25%, transparent);
    }

    .origin-dot {
      fill: var(--foreground);
    }
  `;

  constructor() {
    super();
    this.connected = false;
    this._angle = (RADAR_MIN_ANGLE + RADAR_MAX_ANGLE) / 2;
    this._lastSampleTs = 0;
    this._lastDistCm = NO_ECHO_CM;
    this._blips = []; // { x, y, ts } in cm, screen-mapped at render time
    this._angleTrail = []; // { angle, ts } - accepted in-field samples only
    this._ws = null;
    this._destroyed = false;
    this._reconnectTimer = null;
    this._tickTimer = null;
  }

  connectedCallback() {
    super.connectedCallback();
    this._destroyed = false;
    this._initWebSocket();
    // Periodic re-render so the fading blip trail, staleness, and the
    // direction readout stay current even between incoming messages -
    // same pattern sensor-map.js uses for its own stale-check.
    this._tickTimer = setInterval(() => this.requestUpdate(), 150);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this._destroyed = true;
    if (this._tickTimer) clearInterval(this._tickTimer);
    if (this._reconnectTimer) clearTimeout(this._reconnectTimer);
    if (this._ws) {
      this._ws.onclose = null;
      this._ws.close();
    }
  }

  _initWebSocket() {
    if (this._destroyed) return;

    this._ws = new WebSocket("ws://192.168.4.1:8080");

    this._ws.onopen = () => {
      this.connected = true;
    };

    this._ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (!data.radar) return; // only care about the radar's own messages

        const angle = data.radar.angle;
        const dist = data.radar.dist;
        if (typeof angle !== "number" || typeof dist !== "number") return;

        const now = Date.now();
        this._angle = angle;
        this._lastDistCm = dist;
        this._lastSampleTs = now;

        const { x, y } = radarToXY(angle, dist);
        // Monitor shows EVERY echo the sensor actually returned (within the
        // drawn range), not only ones inside the play-field rectangle -
        // otherwise anything closer than DEPTH_MIN_CM, or at the outer
        // sweep angles (15/30/150/165 deg can never be "in field"), is
        // silently dropped and only the sweep line reacts.
        // `inFieldHit` just changes the dot colour (red = in play area,
        // amber = echo outside it, e.g. wall, too close, or off to the side).
        const echo = dist < NO_ECHO_CM && dist <= DEPTH_MAX_CM;
        const inFieldHit = echo && inField(x, y);

        if (echo) {
          this._blips.push({ x, y, ts: now, inFieldHit });
          if (this._blips.length > MAX_BLIPS) this._blips.shift();

          // Direction trend uses every echo, for the same reason.
          this._angleTrail.push({ angle, ts: now });
        }

        this.requestUpdate();
      } catch (err) {
        console.error("Radar sweep: failed to parse message", err);
      }
    };

    this._ws.onclose = () => {
      this.connected = false;
      if (this._destroyed) return;
      this._reconnectTimer = setTimeout(() => this._initWebSocket(), 3000);
    };
  }

  _isActive() {
    return this._lastSampleTs && Date.now() - this._lastSampleTs < ACTIVE_TIMEOUT_MS;
  }

  // Prunes the angle trail to the trend window and reports whether the
  // player is trending left, right, or holding still, purely from how the
  // radar's own detected angle has moved over the last couple of sweep
  // passes. See the module-level comment for why angle (not full X/Y) is
  // enough here - this is a "which way", not a precise tracker.
  _computeDirection() {
    const now = Date.now();
    this._angleTrail = this._angleTrail.filter((s) => now - s.ts <= TREND_WINDOW_MS);
    const trail = this._angleTrail;

    if (!this._isActive()) return { label: "Offline", arrow: "—" };
    if (trail.length < MIN_SAMPLES_FOR_TREND) {
      return { label: "No target", arrow: "•" };
    }

    const midTs = trail[0].ts + (now - trail[0].ts) / 2;
    const older = trail.filter((s) => s.ts < midTs);
    const newer = trail.filter((s) => s.ts >= midTs);
    if (older.length === 0 || newer.length === 0) {
      return { label: "Tracking…", arrow: "•" };
    }

    const avg = (arr) => arr.reduce((sum, s) => sum + s.angle, 0) / arr.length;
    const delta = avg(newer) - avg(older);

    // Higher angle = further along the sweep toward MAX_ANGLE, which maps
    // to higher X (lane 2 / right side) - see radarToXY() and
    // claude/triangulation-algorithm.md section 3.2.
    if (delta > ANGLE_TREND_THRESHOLD_DEG) return { label: "Moving Right", arrow: "▶" };
    if (delta < -ANGLE_TREND_THRESHOLD_DEG) return { label: "Moving Left", arrow: "◀" };
    return { label: "Stationary", arrow: "●" };
  }

  render() {
    const direction = this._computeDirection();
    const active = this._isActive();
    const now = Date.now();

    // --- SVG geometry ---------------------------------------------------
    // viewBox in local px. Origin (the radar's physical position) sits at
    // the bottom-center; "up" on screen = increasing Y (deeper into the
    // field), matching claude/triangulation-algorithm.md's coordinate
    // system, just flipped for screen space (SVG y grows downward).
    const W = 380; // wide enough for the full 200 cm semicircle (radius 180 px)
    const H = 200;
    const originX = W / 2;
    const originY = H - 8;
    const pxPerCm = (H - 20) / DEPTH_MAX_CM;

    const toScreen = (xCm, yCm) => ({
      sx: originX + (xCm - MASTER_X_CM) * pxPerCm,
      sy: originY - yCm * pxPerCm,
    });

    // Range rings at each zone boundary, matching Sensor Map's zones.
    const rings = [DEPTH_MIN_CM, 100, 140, DEPTH_MAX_CM];

    // Angle gridlines at the lane boundaries (15/65/115/165deg).
    const laneBoundaryAngles = [15, 65, 115, 165];
    const laneLabelAngles = [
      { angle: 40, label: "Lane 0" },
      { angle: 90, label: "Lane 1" },
      { angle: 140, label: "Lane 2" },
    ];

    // Current sweep line - always drawn, out to the last raw distance
    // (clamped for no-echo so it doesn't fly off the canvas).
    const sweepDistCm = Math.min(
      this._lastDistCm >= NO_ECHO_CM ? DEPTH_MAX_CM : this._lastDistCm,
      DEPTH_MAX_CM,
    );
    const sweepEnd = toScreen(...Object.values(radarToXY(this._angle, sweepDistCm)));
    const sweepStale = !active || now - this._lastSampleTs > 400;

    return html`
      <div class="shell-inner">
        <div class="status-row">
          <div class="status-pill">
            <span class="dot ${this.connected ? "online" : "offline"}"></span>
            WS ${this.connected ? "connected" : "disconnected"}
          </div>
          <div class="status-pill">
            <span class="dot ${active ? "online" : "offline"}"></span>
            Radar ${active ? "active" : "offline"}
          </div>
        </div>

        <div class="direction-pill">
          <span class="direction-arrow">${direction.arrow}</span>
          ${direction.label}
        </div>
        <div class="readout">
          ${active
            ? `Last sample: ${Math.round(this._angle)}\u00B0 \u00B7 ${this._lastDistCm >= NO_ECHO_CM ? "no echo" : this._lastDistCm.toFixed(0) + " cm"}`
            : "Waiting for radar data\u2026"}
        </div>

        <div class="board-wrap">
          <p class="board-title">Motor Sensor Sweep</p>
          <svg viewBox="0 0 ${W} ${H}">
            ${rings.map((r) => {
              const rPx = r * pxPerCm;
              return svg`<path
                class="range-ring"
                d="M ${originX - rPx} ${originY} A ${rPx} ${rPx} 0 0 1 ${originX + rPx} ${originY}"
              />`;
            })}
            ${laneBoundaryAngles.map((a) => {
              const p = toScreen(...Object.values(radarToXY(a, DEPTH_MAX_CM)));
              return svg`<line
                class="angle-line"
                x1="${originX}" y1="${originY}"
                x2="${p.sx}" y2="${p.sy}"
              />`;
            })}
            ${laneLabelAngles.map(({ angle, label }) => {
              const p = toScreen(...Object.values(radarToXY(angle, DEPTH_MAX_CM - 14)));
              return svg`<text class="lane-label" x="${p.sx}" y="${p.sy}">${label}</text>`;
            })}
            ${this._blips.map((b) => {
              const age = now - b.ts;
              if (age > BLIP_FADE_MS) return null;
              const opacity = Math.max(0, 1 - age / BLIP_FADE_MS);
              const p = toScreen(b.x, b.y);
              return b.inFieldHit
                ? svg`<circle cx="${p.sx}" cy="${p.sy}" r="5" fill="#ff3b3b" opacity="${opacity}" />`
                : svg`<circle cx="${p.sx}" cy="${p.sy}" r="4" fill="none" stroke="#f5a623" stroke-width="2" opacity="${opacity}" />`;
            })}
            <line
              class="sweep-line ${sweepStale ? "stale" : ""}"
              x1="${originX}" y1="${originY}"
              x2="${sweepEnd.sx}" y2="${sweepEnd.sy}"
            />
            <circle class="origin-dot" cx="${originX}" cy="${originY}" r="4" />
          </svg>
        </div>
      </div>
    `;
  }
}

customElements.define("radar-sweep", RadarSweep);
/*import { LitElement, html, css, svg } from "lit";

// Renders the motor/radar sensor's sweep (ESP32_Master_System/Master/
// RadarScanner.h + HubWrapper::broadcastRadar()) as a classic sweeping
// radar display, and derives a simple "which way is the player moving"
// readout from it. Monitor-only, by design - this sensor's data never
// reaches the game or the lane lock (see LaneArbiter.h / HubWrapper.h's
// comments on broadcastRadar()). This component just displays what the
// radar sees; it doesn't feed anything back into the firmware.

// --- Must mirror the firmware's own geometry/constants exactly ------------
// (RadarScanner.h's sweep limits, PlayerDetector.h's DEPTH_MIN/MAX_CM, and
// the polar->cartesian + in-field test documented in
// claude/triangulation-algorithm.md, sections 2-3).
const RADAR_MIN_ANGLE = 15;
const RADAR_MAX_ANGLE = 165;
const MASTER_X_CM = 75; // lane 1 (Hub) center - the radar's own x-position
const PLAY_WIDTH_CM = 150;
const DEPTH_MIN_CM = 60;
const DEPTH_MAX_CM = 200;
const NO_ECHO_CM = 999;

function radarToXY(angleDeg, distCm) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: MASTER_X_CM - distCm * Math.cos(rad),
    y: distCm * Math.sin(rad),
  };
}

function inField(x, y) {
  return x >= 0 && x <= PLAY_WIDTH_CM && y >= DEPTH_MIN_CM && y <= DEPTH_MAX_CM;
}

// --- Direction-trend tuning -------------------------------------------
// How far back "recent" goes when deciding which way the player is
// trending. A full sweep pass (15deg-165deg at 5deg/20ms-ish, but only
// actually stepped once per radar turn slot - see HubWrapper's 4-slot
// schedule) takes a little over a second one-way, so this window spans
// roughly one full back-and-forth pass.
const TREND_WINDOW_MS = 2500;
const MIN_SAMPLES_FOR_TREND = 3;
// Minimum swing in the average sweep angle (old half of the window vs new
// half) before we call it a real left/right trend rather than noise/jitter
// around a stationary player.
const ANGLE_TREND_THRESHOLD_DEG = 10;

// How long a radar-detected point stays visible in the fading trail, for
// the classic "afterglow" radar look.
const BLIP_FADE_MS = 1500;
const MAX_BLIPS = 40;

const ACTIVE_TIMEOUT_MS = 2500; // no radar sample within this window = offline

class RadarSweep extends LitElement {
  static properties = {
    connected: { type: Boolean, state: true },
    _angle: { type: Number, state: true },
    _lastSampleTs: { type: Number, state: true },
  };

  static styles = css`
    :host {
      display: block;
      font-family: var(--font-sans);
      display: flex;
      justify-content: center;
      margin: 24px auto 0;
      align-items: center;
      text-align: center;
    }

    .shell-inner {
      width: 100%;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      box-sizing: border-box;
    }

    .status-row {
      display: flex;
      gap: 6px;
      margin: 0 auto;
      margin-bottom: 10px;
      justify-content: center;
      flex-wrap: wrap;
      width: 100%;
      max-width: 350px;
    }

    .status-pill {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 2px 12px;
      border-radius: 999px;
      background: var(--card);
      border: 1px solid color-mix(in srgb, var(--foreground) 10%, transparent);
      font-size: 12px;
      font-weight: 600;
      color: var(--foreground);
    }

    .dot {
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: #ccc;
      flex-shrink: 0;
    }

    .dot.online {
      background: #2ecc71;
      box-shadow: 0 0 6px #2ecc71;
    }

    .dot.offline {
      background: #e74c3c;
    }

    .direction-pill {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 6px 18px;
      border-radius: 999px;
      background: var(--card);
      border: 1px solid color-mix(in srgb, var(--foreground) 10%, transparent);
      font-size: 15px;
      font-weight: 800;
      color: var(--foreground);
      margin-bottom: 12px;
    }

    .direction-arrow {
      font-size: 18px;
      line-height: 1;
    }

    .board-wrap {
      position: relative;
      width: 100%;
      max-width: 28rem;
      border-radius: 20px;
      background: var(--game-board);
      box-shadow: var(--shadow-board);
      outline: 1px solid color-mix(in srgb, var(--foreground) 5%, transparent);
      padding: 14px;
      box-sizing: border-box;
    }

    .board-title {
      font-size: 13px;
      font-weight: 700;
      color: var(--foreground);
      margin: 0 0 10px;
      text-align: center;
    }

    svg {
      display: block;
      width: 100%;
      height: auto;
    }

    .lane-label {
      font-size: 9px;
      font-weight: 700;
      fill: color-mix(in srgb, var(--foreground) 55%, transparent);
      text-anchor: middle;
    }

    .range-ring {
      fill: none;
      stroke: color-mix(in srgb, var(--foreground) 12%, transparent);
      stroke-width: 1;
    }

    .angle-line {
      stroke: color-mix(in srgb, var(--foreground) 10%, transparent);
      stroke-width: 1;
    }

    .sweep-line {
      stroke: #2ecc71;
      stroke-width: 2;
      transition: none;
    }

    .sweep-line.stale {
      stroke: color-mix(in srgb, var(--foreground) 25%, transparent);
    }

    .origin-dot {
      fill: var(--foreground);
    }
  `;

  constructor() {
    super();
    this.connected = false;
    this._angle = (RADAR_MIN_ANGLE + RADAR_MAX_ANGLE) / 2;
    this._lastSampleTs = 0;
    this._lastDistCm = NO_ECHO_CM;
    this._blips = []; // { x, y, ts } in cm, screen-mapped at render time
    this._angleTrail = []; // { angle, ts } - accepted in-field samples only
    this._ws = null;
    this._destroyed = false;
    this._reconnectTimer = null;
    this._tickTimer = null;
  }

  connectedCallback() {
    super.connectedCallback();
    this._destroyed = false;
    this._initWebSocket();
    // Periodic re-render so the fading blip trail, staleness, and the
    // direction readout stay current even between incoming messages -
    // same pattern sensor-map.js uses for its own stale-check.
    this._tickTimer = setInterval(() => this.requestUpdate(), 150);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this._destroyed = true;
    if (this._tickTimer) clearInterval(this._tickTimer);
    if (this._reconnectTimer) clearTimeout(this._reconnectTimer);
    if (this._ws) {
      this._ws.onclose = null;
      this._ws.close();
    }
  }

  _initWebSocket() {
    if (this._destroyed) return;

    this._ws = new WebSocket("ws://192.168.4.1:8080");

    this._ws.onopen = () => {
      this.connected = true;
    };

    this._ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (!data.radar) return; // only care about the radar's own messages

        const angle = data.radar.angle;
        const dist = data.radar.dist;
        if (typeof angle !== "number" || typeof dist !== "number") return;

        const now = Date.now();
        this._angle = angle;
        this._lastDistCm = dist;
        this._lastSampleTs = now;

        const { x, y } = radarToXY(angle, dist);
        const detecting = dist < NO_ECHO_CM && inField(x, y);

        if (detecting) {
          this._blips.push({ x, y, ts: now });
          if (this._blips.length > MAX_BLIPS) this._blips.shift();

          this._angleTrail.push({ angle, ts: now });
        }

        this.requestUpdate();
      } catch (err) {
        console.error("Radar sweep: failed to parse message", err);
      }
    };

    this._ws.onclose = () => {
      this.connected = false;
      if (this._destroyed) return;
      this._reconnectTimer = setTimeout(() => this._initWebSocket(), 3000);
    };
  }

  _isActive() {
    return this._lastSampleTs && Date.now() - this._lastSampleTs < ACTIVE_TIMEOUT_MS;
  }

  // Prunes the angle trail to the trend window and reports whether the
  // player is trending left, right, or holding still, purely from how the
  // radar's own detected angle has moved over the last couple of sweep
  // passes. See the module-level comment for why angle (not full X/Y) is
  // enough here - this is a "which way", not a precise tracker.
  _computeDirection() {
    const now = Date.now();
    this._angleTrail = this._angleTrail.filter((s) => now - s.ts <= TREND_WINDOW_MS);
    const trail = this._angleTrail;

    if (!this._isActive()) return { label: "Offline", arrow: "—" };
    if (trail.length < MIN_SAMPLES_FOR_TREND) {
      return { label: "No target", arrow: "•" };
    }

    const midTs = trail[0].ts + (now - trail[0].ts) / 2;
    const older = trail.filter((s) => s.ts < midTs);
    const newer = trail.filter((s) => s.ts >= midTs);
    if (older.length === 0 || newer.length === 0) {
      return { label: "Tracking…", arrow: "•" };
    }

    const avg = (arr) => arr.reduce((sum, s) => sum + s.angle, 0) / arr.length;
    const delta = avg(newer) - avg(older);

    // Higher angle = further along the sweep toward MAX_ANGLE, which maps
    // to higher X (lane 2 / right side) - see radarToXY() and
    // claude/triangulation-algorithm.md section 3.2.
    if (delta > ANGLE_TREND_THRESHOLD_DEG) return { label: "Moving Right", arrow: "▶" };
    if (delta < -ANGLE_TREND_THRESHOLD_DEG) return { label: "Moving Left", arrow: "◀" };
    return { label: "Stationary", arrow: "●" };
  }

  render() {
    const direction = this._computeDirection();
    const active = this._isActive();
    const now = Date.now();

    // --- SVG geometry ---------------------------------------------------
    // viewBox in local px. Origin (the radar's physical position) sits at
    // the bottom-center; "up" on screen = increasing Y (deeper into the
    // field), matching claude/triangulation-algorithm.md's coordinate
    // system, just flipped for screen space (SVG y grows downward).
    const W = 320;
    const H = 200;
    const originX = W / 2;
    const originY = H - 8;
    const pxPerCm = (H - 20) / DEPTH_MAX_CM;

    const toScreen = (xCm, yCm) => ({
      sx: originX + (xCm - MASTER_X_CM) * pxPerCm,
      sy: originY - yCm * pxPerCm,
    });

    // Range rings at each zone boundary, matching Sensor Map's zones.
    const rings = [DEPTH_MIN_CM, 100, 140, DEPTH_MAX_CM];

    // Angle gridlines at the lane boundaries (15/65/115/165deg).
    const laneBoundaryAngles = [15, 65, 115, 165];
    const laneLabelAngles = [
      { angle: 40, label: "Lane 0" },
      { angle: 90, label: "Lane 1" },
      { angle: 140, label: "Lane 2" },
    ];

    // Current sweep line - always drawn, out to the last raw distance
    // (clamped for no-echo so it doesn't fly off the canvas).
    const sweepDistCm = Math.min(
      this._lastDistCm >= NO_ECHO_CM ? DEPTH_MAX_CM : this._lastDistCm,
      DEPTH_MAX_CM,
    );
    const sweepEnd = toScreen(...Object.values(radarToXY(this._angle, sweepDistCm)));
    const sweepStale = !active || now - this._lastSampleTs > 400;

    return html`
      <div class="shell-inner">
        <div class="status-row">
          <div class="status-pill">
            <span class="dot ${this.connected ? "online" : "offline"}"></span>
            WS ${this.connected ? "connected" : "disconnected"}
          </div>
          <div class="status-pill">
            <span class="dot ${active ? "online" : "offline"}"></span>
            Radar ${active ? "active" : "offline"}
          </div>
        </div>

        <div class="direction-pill">
          <span class="direction-arrow">${direction.arrow}</span>
          ${direction.label}
        </div>

        <div class="board-wrap">
          <p class="board-title">Motor Sensor Sweep</p>
          <svg viewBox="0 0 ${W} ${H}">
            ${rings.map((r) => {
              const rPx = r * pxPerCm;
              return svg`<path
                class="range-ring"
                d="M ${originX - rPx} ${originY} A ${rPx} ${rPx} 0 0 1 ${originX + rPx} ${originY}"
              />`;
            })}
            ${laneBoundaryAngles.map((a) => {
              const p = toScreen(...Object.values(radarToXY(a, DEPTH_MAX_CM)));
              return svg`<line
                class="angle-line"
                x1="${originX}" y1="${originY}"
                x2="${p.sx}" y2="${p.sy}"
              />`;
            })}
            ${laneLabelAngles.map(({ angle, label }) => {
              const p = toScreen(...Object.values(radarToXY(angle, DEPTH_MAX_CM - 14)));
              return svg`<text class="lane-label" x="${p.sx}" y="${p.sy}">${label}</text>`;
            })}
            ${this._blips.map((b) => {
              const age = now - b.ts;
              if (age > BLIP_FADE_MS) return null;
              const opacity = Math.max(0, 1 - age / BLIP_FADE_MS);
              const p = toScreen(b.x, b.y);
              return svg`<circle cx="${p.sx}" cy="${p.sy}" r="4" fill="#ff3b3b" opacity="${opacity}" />`;
            })}
            <line
              class="sweep-line ${sweepStale ? "stale" : ""}"
              x1="${originX}" y1="${originY}"
              x2="${sweepEnd.sx}" y2="${sweepEnd.sy}"
            />
            <circle class="origin-dot" cx="${originX}" cy="${originY}" r="4" />
          </svg>
        </div>
      </div>
    `;
  }
}

customElements.define("radar-sweep", RadarSweep);*/