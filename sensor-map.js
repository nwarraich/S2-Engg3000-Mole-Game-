import { LitElement, html, css, svg } from "lit";

const COLUMNS = [0, 1, 2];
const ACTIVE_TIMEOUT_MS = 2500; // no heartbeat within this window = offline

// Fine-grained matrix range/resolution
const MIN_CM = 60;
const MAX_CM = 200;
const BIN_SIZE_CM = 10;
const ROWS = Math.ceil((MAX_CM - MIN_CM) / BIN_SIZE_CM);

// Matches PlayerDetector.h's actual zone thresholds
const ALARM_THRESHOLD_CM = 60;

function getZoneFromDistance(d) {
  if (d < 60) return 0; // deadzone
  if (d < 100) return 1;
  if (d < 140) return 2;
  if (d < 190) return 3;
  return 0; // out of range
}

// Which zone a given row-bin's starting cm value falls into, for coloring
function getZoneForBin(fromCm) {
  return getZoneFromDistance(fromCm + 0.1);
}

const ZONE_COLORS = {
  0: "#7a1f1f", // deadzone/alarm
  1: "#1f3a5f", // zone 1
  2: "#1f5f3a", // zone 2
  3: "#5f4a1f", // zone 3
};

// --- Radar sweep (Master-only servo + 2nd ultrasonic sensor) ---
const RADAR_MIN_ANGLE = 15; // matches RadarScanner.h's servo bounds
const RADAR_MAX_ANGLE = 165;
const RADAR_MAX_CM = 200; // outer ring; a little past MAX_CM for headroom
const RADAR_NO_ECHO_CM = 999; // RadarScanner.h's "nothing in range" sentinel
const RADAR_TRAIL_MS = 2500; // how long a blip stays visible before fading out
const RADAR_STALE_MS = 1500; // no radar packet within this window = "no signal"

function radarPolarToXY(angleDeg, distCm, cx, cy, maxRadiusPx) {
  const clamped = Math.min(distCm, RADAR_MAX_CM);
  const r = (clamped / RADAR_MAX_CM) * maxRadiusPx;
  const rad = (angleDeg * Math.PI) / 180;
  // angle=0 -> left horizon, angle=90 -> straight up, angle=180 -> right horizon
  const x = cx - r * Math.cos(rad);
  const y = cy - r * Math.sin(rad);
  return { x, y };
}

class SensorMap extends LitElement {
  static properties = {
    lastSeen: { type: Object, state: true },
    distances: { type: Object, state: true },
    deadzone: { type: Boolean, state: true },
    connected: { type: Boolean, state: true },
    radarAngle: { type: Number, state: true },
    radarDistance: { type: Number, state: true },
    radarLastSeen: { type: Number, state: true },
    radarTrail: { type: Array, state: true },
  };

  static styles = css`
    :host {
      display: block;
      font-family: var(--font-sans);
    }

    .shell-container {
      position: relative;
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
      max-width: 1000px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 24px;
      box-sizing: border-box;
      width: 100%;
    }

    h2 {
      margin: 0 0 16px 0;
      color: var(--foreground);
      width: 100%;
      max-width: 28rem;
    }

    .status-row {
      display: flex;
      gap: 8px;
      margin-bottom: 16px;
      flex-wrap: wrap;
      width: 100%;
      max-width: 28rem;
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

    .deadzone-banner {
      background: #e74c3c;
      color: white;
      padding: 8px 14px;
      border-radius: 8px;
      margin-bottom: 14px;
      font-weight: 700;
      display: inline-block;
      width: 100%;
      max-width: 28rem;
      box-sizing: border-box;
      text-align: center;
    }

    .board-wrap {
      position: relative;
      width: 100%;
      max-width: 28rem;
      border-radius: 2.5rem;
      background: var(--game-board);
      box-shadow: var(--shadow-board);
      outline: 1px solid color-mix(in srgb, var(--foreground) 5%, transparent);
      padding: 24px;
      box-sizing: border-box;
    }

    .legend {
      display: flex;
      gap: 12px;
      margin-bottom: 14px;
      flex-wrap: wrap;
    }

    .legend-item {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 11px;
      font-weight: 700;
      color: var(--foreground);
    }

    .legend-swatch {
      width: 12px;
      height: 12px;
      border-radius: 3px;
    }

    .board {
      display: flex;
      align-items: flex-start;
      gap: 10px;
    }

    .row-labels {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding-top: 28px;
    }

    .row-label {
      height: 20px;
      display: flex;
      align-items: center;
      font-size: 11px;
      font-weight: 700;
      color: var(--foreground);
      white-space: nowrap;
    }

    .matrix-wrapper {
      position: relative;
      flex: 1;
    }

    .col-headers {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 4px;
      margin-bottom: 6px;
    }

    .col-header {
      text-align: center;
      font-weight: 800;
      font-size: 14px;
      color: var(--foreground);
    }

    .matrix {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      grid-auto-rows: 20px;
      gap: 4px;
    }

    .square {
      border-radius: 4px;
      opacity: 0.55;
    }

    .square.occupied {
      opacity: 1;
      box-shadow: inset 0 0 0 2px #ffcc00;
    }

    .player-dot {
      position: absolute;
      width: 22px;
      height: 22px;
      border-radius: 50%;
      background: #ff3b3b;
      box-shadow: 0 0 14px #ff3b3b;
      transform: translate(-50%, -50%);
      transition: left 0.06s linear, top 0.06s linear;
      pointer-events: none;
      z-index: 5;
    }

    .player-dot.alarm {
      background: #ffcc00;
      box-shadow: 0 0 18px #ffcc00;
      animation: pulse 0.6s infinite alternate;
    }

    @keyframes pulse {
      from { transform: translate(-50%, -50%) scale(1); }
      to { transform: translate(-50%, -50%) scale(1.3); }
    }

    /* --- Radar sweep panel --- */
    .radar-wrap {
      position: relative;
      width: 100%;
      max-width: 28rem;
      margin-top: 18px;
      border-radius: 1.5rem;
      background: #04140a;
      box-shadow: var(--shadow-board);
      outline: 1px solid color-mix(in srgb, #39ff6a 25%, transparent);
      padding: 18px 20px 12px;
      box-sizing: border-box;
    }

    .radar-header {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      margin-bottom: 10px;
      flex-wrap: wrap;
      gap: 6px;
    }

    .radar-title {
      font-size: 13px;
      font-weight: 700;
      color: #baffcf;
      letter-spacing: 0.02em;
    }

    .radar-reading {
      font-size: 11px;
      font-weight: 600;
      color: #7dd99a;
      font-variant-numeric: tabular-nums;
    }

    .radar-reading.stale {
      color: #7a8c81;
    }

    .radar-svg-wrap {
      width: 100%;
    }

    .radar-svg-wrap svg {
      width: 100%;
      height: auto;
      display: block;
      overflow: visible;
    }

    .radar-ring {
      fill: none;
      stroke: #1c5c34;
      stroke-width: 1;
    }

    .radar-spoke {
      stroke: #1c5c34;
      stroke-width: 1;
    }

    .radar-lane-divider {
      stroke: #2f8a52;
      stroke-width: 1;
      stroke-dasharray: 4 3;
    }

    .radar-lane-label {
      fill: #6fae83;
      font-size: 7px;
      font-weight: 700;
      text-anchor: middle;
    }

    .radar-ring-label {
      fill: #3f7d57;
      font-size: 6px;
      text-anchor: middle;
    }

    .radar-sweep {
      stroke: #39ff6a;
      stroke-width: 2;
      filter: drop-shadow(0 0 4px rgba(57, 255, 106, 0.8));
    }

    .radar-blip {
      fill: #ff5a4d;
      filter: drop-shadow(0 0 3px rgba(255, 90, 77, 0.9));
    }

    .radar-baseline {
      stroke: #1c5c34;
      stroke-width: 1;
    }
  `;

  constructor() {
    super();
    this.lastSeen = {};
    this.distances = {};
    this.deadzone = false;
    this.connected = false;
    this.radarAngle = null;
    this.radarDistance = null;
    this.radarLastSeen = 0;
    this.radarTrail = [];
    this._ws = null;
    this._staleCheckTimer = null;
  }

  connectedCallback() {
    super.connectedCallback();
    // Guards the reconnect loop below against this exact component instance
    // outliving its own disconnectedCallback() - see the note there for why
    // that used to leak a live WebSocket to the ESP32 every time the user
    // switched tabs.
    this._destroyed = false;
    this._initWebSocket();
    // 100ms (not 200) so the radar sweep line and fading blips read as a
    // smooth animation rather than a stepped one.
    this._staleCheckTimer = setInterval(() => this._pruneRadarTrail(), 100);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this._destroyed = true;
    if (this._reconnectTimer) clearTimeout(this._reconnectTimer);
    if (this._ws) {
      this._ws.onclose = null;
      this._ws.close();
    }
    if (this._staleCheckTimer) clearInterval(this._staleCheckTimer);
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

        if (data.deadzone !== undefined) {
          this.deadzone = data.deadzone;
          return;
        }

        if (data.radar !== undefined) {
          const { angle, dist } = data.radar;
          const now = Date.now();
          this.radarAngle = angle;
          this.radarDistance = dist;
          this.radarLastSeen = now;
          if (dist < RADAR_NO_ECHO_CM) {
            // Cap trail length defensively - at ~1 sample/45ms this is
            // roughly 9s of history, well past RADAR_TRAIL_MS already
            // pruning most of it, but bounds memory if that ever changes.
            const next = [...this.radarTrail, { angle, dist, ts: now }];
            this.radarTrail = next.length > 200 ? next.slice(-200) : next;
          }
          return;
        }

        if (data.col !== undefined) {
          this.lastSeen = { ...this.lastSeen, [data.col]: Date.now() };

          if (data.dist !== undefined) {
            this.distances = {
              ...this.distances,
              [data.col]: { value: data.dist, ts: Date.now() },
            };
          }
        }
      } catch (err) {
        console.error("Sensor map: failed to parse message", err);
      }
    };

    this._ws.onclose = () => {
      this.connected = false;
      if (this._destroyed) return; // unmounted (tab switch) - don't reconnect a zombie
      this._reconnectTimer = setTimeout(() => this._initWebSocket(), 3000);
    };
  }

  // Drops trail points older than RADAR_TRAIL_MS and forces a re-render, so
  // blips visibly fade out and the lane "online/offline" pills (which are
  // computed from Date.now() at render time) update even between messages.
  _pruneRadarTrail() {
    const cutoff = Date.now() - RADAR_TRAIL_MS;
    if (this.radarTrail.some((p) => p.ts < cutoff)) {
      this.radarTrail = this.radarTrail.filter((p) => p.ts >= cutoff);
    } else {
      this.requestUpdate();
    }
  }

  _isRadarActive() {
    return this.radarLastSeen && Date.now() - this.radarLastSeen < RADAR_STALE_MS;
  }

  // Which of the 3 lanes the current sweep angle roughly falls under, for
  // the "help out the 3 lanes" cross-check - splits the sweep arc into
  // three equal thirds rather than claiming precise lane geometry.
  _radarLaneGuess(angleDeg) {
    const span = RADAR_MAX_ANGLE - RADAR_MIN_ANGLE;
    const frac = (angleDeg - RADAR_MIN_ANGLE) / span;
    return Math.min(2, Math.max(0, Math.floor(frac * 3)));
  }

  _isColumnActive(col) {
    const seen = this.lastSeen[col];
    return seen && Date.now() - seen < ACTIVE_TIMEOUT_MS;
  }

  _getActivePosition() {
    let best = null;
    for (const col of COLUMNS) {
      const entry = this.distances[col];
      if (!entry) continue;
      if (Date.now() - entry.ts > ACTIVE_TIMEOUT_MS) continue;
      if (entry.value >= 999) continue;
      if (entry.value > MAX_CM) continue;
      if (!best || entry.value < best.value) {
        best = { col, value: entry.value };
      }
    }
    return best;
  }

  render() {
    const active = this._getActivePosition();
    const rowBins = Array.from({ length: ROWS }, (_, i) => i);

    return html`
      <div class="shell-container">
        <div class="shell-inner">
          <h2>Sensor Map &amp; Calibration</h2>

          ${this.deadzone
            ? html`<div class="deadzone-banner">⚠ Player in dead-zone (&lt; ${ALARM_THRESHOLD_CM}cm)</div>`
            : null}

          <div class="status-row">
            <div class="status-pill">
              <span class="dot ${this.connected ? "online" : "offline"}"></span>
              WS ${this.connected ? "connected" : "disconnected"}
            </div>
            ${COLUMNS.map(
              (col) => html`
                <div class="status-pill">
                  <span
                    class="dot ${this._isColumnActive(col) ? "online" : "offline"}"
                  ></span>
                  Lane ${col}
                  ${this._isColumnActive(col)
                    ? `${this.distances[col]?.value.toFixed(1) ?? "-"}cm`
                    : "offline"}
                </div>
              `,
            )}
          </div>

          <div class="board-wrap">
            <div class="legend">
              <div class="legend-item">
                <span class="legend-swatch" style="background:${ZONE_COLORS[1]}"></span>
                Zone 1 (60-100cm)
              </div>
              <div class="legend-item">
                <span class="legend-swatch" style="background:${ZONE_COLORS[2]}"></span>
                Zone 2 (100-140cm)
              </div>
              <div class="legend-item">
                <span class="legend-swatch" style="background:${ZONE_COLORS[3]}"></span>
                Zone 3 (140-190cm)
              </div>
            </div>

            <div class="board">
              <div class="row-labels">
                ${rowBins.map((i) => {
                  const from = MIN_CM + i * BIN_SIZE_CM;
                  const to = from + BIN_SIZE_CM;
                  return html`<div class="row-label">${from}-${to}cm</div>`;
                })}
              </div>

              <div class="matrix-wrapper">
                <div class="col-headers">
                  ${COLUMNS.map((col) => html`<div class="col-header">Lane ${col}</div>`)}
                </div>

                <div class="matrix">
                  ${rowBins.map((i) => {
                    const from = MIN_CM + i * BIN_SIZE_CM;
                    const zone = getZoneForBin(from);
                    return COLUMNS.map((col) => {
                      const isOccupied =
                        active &&
                        active.col === col &&
                        Math.floor((active.value - MIN_CM) / BIN_SIZE_CM) === i;
                      return html`
                        <div
                          class="square ${isOccupied ? "occupied" : ""}"
                          style="background:${ZONE_COLORS[zone]}"
                        ></div>
                      `;
                    });
                  })}
                </div>

                ${active ? this._renderPlayerDot(active) : null}
              </div>
            </div>
          </div>

          ${this._renderRadar()}
        </div>
      </div>
    `;
  }

  _renderPlayerDot(active) {
    const colIndex = active.col;
    const rowIndex = Math.min(
      ROWS - 1,
      Math.max(0, Math.floor((active.value - MIN_CM) / BIN_SIZE_CM)),
    );

    const colWidthPct = 100 / 3;
    const xPct = colIndex * colWidthPct + colWidthPct / 2;
    const y = rowIndex * (20 + 4) + 10;
    const isAlarm = active.value < ALARM_THRESHOLD_CM;

    return html`
      <div
        class="player-dot ${isAlarm ? "alarm" : ""}"
        style="left: ${xPct}%; top: ${y}px;"
      ></div>
    `;
  }

  // Sweeping radar display for the Master's servo-mounted 2nd ultrasonic
  // sensor (see RadarScanner.h). This is a cross-check on top of the 3
  // fixed lane sensors above, not a replacement for them - it sweeps the
  // whole play area from one point, which helps confirm which lane a
  // player is really in and is the groundwork for a future moving-target
  // mode. Modelled on the classic servo+ultrasonic "radar" sweep visual
  // (e.g. https://www.hackster.io/blinknbuild/esp32-ultrasonic-radar-a-real-time-visualizer-with-process-8815de).
  _renderRadar() {
    const cx = 160;
    const cy = 168;
    const R = 148;
    const rings = [50, 100, 150, 200];
    const spokeAngles = [30, 60, 90, 120, 150];
    const laneDividerAngles = [
      RADAR_MIN_ANGLE + (RADAR_MAX_ANGLE - RADAR_MIN_ANGLE) / 3,
      RADAR_MIN_ANGLE + ((RADAR_MAX_ANGLE - RADAR_MIN_ANGLE) * 2) / 3,
    ];
    const laneLabelAngles = [
      RADAR_MIN_ANGLE + (RADAR_MAX_ANGLE - RADAR_MIN_ANGLE) / 6,
      90,
      RADAR_MAX_ANGLE - (RADAR_MAX_ANGLE - RADAR_MIN_ANGLE) / 6,
    ];

    const active = this._isRadarActive();
    const now = Date.now();

    return html`
      <div class="radar-wrap">
        <div class="radar-header">
          <span class="radar-title">Radar Sweep (Master)</span>
          <span class="radar-reading ${active ? "" : "stale"}">
            ${active && this.radarAngle !== null
              ? this.radarDistance >= RADAR_NO_ECHO_CM
                ? `${this.radarAngle.toFixed(0)}° · no echo`
                : `${this.radarAngle.toFixed(0)}° · ${this.radarDistance.toFixed(0)}cm`
              : "no signal"}
          </span>
        </div>

        <div class="radar-svg-wrap">
          <svg viewBox="0 0 320 180">
            <!--
              NOTE: every dynamic piece below uses lit's svg\`\` tag, not
              html\`\`. Lit parses each tagged-template literal as its own
              standalone fragment; a nested html\`<circle .../>\` has no
              enclosing <svg> at parse time, so the browser creates it in
              the HTML namespace instead of the SVG one and it silently
              never renders (zero layout size). svg\`\` tells lit to parse
              the fragment in the SVG namespace instead.
            -->
            ${rings.map((ring) => {
              const r = (ring / RADAR_MAX_CM) * R;
              return svg`
                <path
                  class="radar-ring"
                  d="M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}"
                />
                <text class="radar-ring-label" x=${cx} y=${cy - r - 2}>${ring}cm</text>
              `;
            })}

            <line class="radar-baseline" x1=${cx - R} y1=${cy} x2=${cx + R} y2=${cy} />

            ${spokeAngles.map((a) => {
              const p = radarPolarToXY(a, RADAR_MAX_CM, cx, cy, R);
              return svg`<line class="radar-spoke" x1=${cx} y1=${cy} x2=${p.x} y2=${p.y} />`;
            })}

            ${laneDividerAngles.map((a) => {
              const p = radarPolarToXY(a, RADAR_MAX_CM, cx, cy, R);
              return svg`<line
                class="radar-lane-divider"
                x1=${cx}
                y1=${cy}
                x2=${p.x}
                y2=${p.y}
              />`;
            })}

            ${laneLabelAngles.map((a, i) => {
              const p = radarPolarToXY(a, RADAR_MAX_CM + 14, cx, cy, R);
              return svg`<text class="radar-lane-label" x=${p.x} y=${p.y}>Lane ${i}</text>`;
            })}

            ${this.radarTrail.map((pt) => {
              const p = radarPolarToXY(pt.angle, pt.dist, cx, cy, R);
              const age = now - pt.ts;
              const opacity = Math.max(0.08, 1 - age / RADAR_TRAIL_MS);
              return svg`<circle class="radar-blip" cx=${p.x} cy=${p.y} r="3" opacity=${opacity} />`;
            })}

            ${active && this.radarAngle !== null
              ? (() => {
                  const p = radarPolarToXY(this.radarAngle, RADAR_MAX_CM, cx, cy, R);
                  return svg`<line
                    class="radar-sweep"
                    x1=${cx}
                    y1=${cy}
                    x2=${p.x}
                    y2=${p.y}
                  />`;
                })()
              : null}
          </svg>
        </div>
      </div>
    `;
  }
}

customElements.define("sensor-map", SensorMap);
/*import { LitElement, html, css } from "lit";

const COLUMNS = [0, 1, 2];
const ACTIVE_TIMEOUT_MS = 2500; // no heartbeat within this window = offline

// Fine-grained matrix range/resolution
const MIN_CM = 60;
const MAX_CM = 190;
const BIN_SIZE_CM = 10;
const ROWS = Math.ceil((MAX_CM - MIN_CM) / BIN_SIZE_CM);

// Matches PlayerDetector.h's actual zone thresholds
const ALARM_THRESHOLD_CM = 60;

function getZoneFromDistance(d) {
  if (d < 60) return 0; // deadzone
  if (d < 100) return 1;
  if (d < 140) return 2;
  if (d < 190) return 3;
  return 0; // out of range
}

// Which zone a given row-bin's starting cm value falls into, for coloring
function getZoneForBin(fromCm) {
  return getZoneFromDistance(fromCm + 0.1);
}

const ZONE_COLORS = {
  0: "#7a1f1f", // deadzone/alarm
  1: "#1f3a5f", // zone 1
  2: "#1f5f3a", // zone 2
  3: "#5f4a1f", // zone 3
};

class SensorMap extends LitElement {
  static properties = {
    lastSeen: { type: Object, state: true },
    distances: { type: Object, state: true },
    deadzone: { type: Boolean, state: true },
    connected: { type: Boolean, state: true },
  };

  static styles = css`
    :host {
      display: block;
      font-family: var(--font-sans);
    }

    .shell-container {
      position: relative;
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
      max-width: 1000px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 24px;
      box-sizing: border-box;
      width: 100%;
    }

    h2 {
      margin: 0 0 16px 0;
      color: var(--foreground);
      width: 100%;
      max-width: 28rem;
    }

    .status-row {
      display: flex;
      gap: 8px;
      margin-bottom: 16px;
      flex-wrap: wrap;
      width: 100%;
      max-width: 28rem;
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

    .deadzone-banner {
      background: #e74c3c;
      color: white;
      padding: 8px 14px;
      border-radius: 8px;
      margin-bottom: 14px;
      font-weight: 700;
      display: inline-block;
      width: 100%;
      max-width: 28rem;
      box-sizing: border-box;
      text-align: center;
    }

    .board-wrap {
      position: relative;
      width: 100%;
      max-width: 28rem;
      border-radius: 2.5rem;
      background: var(--game-board);
      box-shadow: var(--shadow-board);
      outline: 1px solid color-mix(in srgb, var(--foreground) 5%, transparent);
      padding: 24px;
      box-sizing: border-box;
    }

    .legend {
      display: flex;
      gap: 12px;
      margin-bottom: 14px;
      flex-wrap: wrap;
    }

    .legend-item {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 11px;
      font-weight: 700;
      color: var(--foreground);
    }

    .legend-swatch {
      width: 12px;
      height: 12px;
      border-radius: 3px;
    }

    .board {
      display: flex;
      align-items: flex-start;
      gap: 10px;
    }

    .row-labels {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding-top: 28px;
    }

    .row-label {
      height: 20px;
      display: flex;
      align-items: center;
      font-size: 11px;
      font-weight: 700;
      color: var(--foreground);
      white-space: nowrap;
    }

    .matrix-wrapper {
      position: relative;
      flex: 1;
    }

    .col-headers {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 4px;
      margin-bottom: 6px;
    }

    .col-header {
      text-align: center;
      font-weight: 800;
      font-size: 14px;
      color: var(--foreground);
    }

    .matrix {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      grid-auto-rows: 20px;
      gap: 4px;
    }

    .square {
      border-radius: 4px;
      opacity: 0.55;
    }

    .square.occupied {
      opacity: 1;
      box-shadow: inset 0 0 0 2px #ffcc00;
    }

    .player-dot {
      position: absolute;
      width: 22px;
      height: 22px;
      border-radius: 50%;
      background: #ff3b3b;
      box-shadow: 0 0 14px #ff3b3b;
      transform: translate(-50%, -50%);
      transition: left 0.06s linear, top 0.06s linear;
      pointer-events: none;
      z-index: 5;
    }

    .player-dot.alarm {
      background: #ffcc00;
      box-shadow: 0 0 18px #ffcc00;
      animation: pulse 0.6s infinite alternate;
    }

    @keyframes pulse {
      from { transform: translate(-50%, -50%) scale(1); }
      to { transform: translate(-50%, -50%) scale(1.3); }
    }
  `;

  constructor() {
    super();
    this.lastSeen = {};
    this.distances = {};
    this.deadzone = false;
    this.connected = false;
    this._ws = null;
    this._staleCheckTimer = null;
  }

  connectedCallback() {
    super.connectedCallback();
    this._initWebSocket();
    this._staleCheckTimer = setInterval(() => this.requestUpdate(), 200);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this._ws) this._ws.close();
    if (this._staleCheckTimer) clearInterval(this._staleCheckTimer);
  }

  _initWebSocket() {
    this._ws = new WebSocket("ws://192.168.4.1:8080");

    this._ws.onopen = () => {
      this.connected = true;
    };

    this._ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);

        if (data.deadzone !== undefined) {
          this.deadzone = data.deadzone;
          return;
        }

        if (data.col !== undefined) {
          this.lastSeen = { ...this.lastSeen, [data.col]: Date.now() };

          if (data.dist !== undefined) {
            this.distances = {
              ...this.distances,
              [data.col]: { value: data.dist, ts: Date.now() },
            };
          }
        }
      } catch (err) {
        console.error("Sensor map: failed to parse message", err);
      }
    };

    this._ws.onclose = () => {
      this.connected = false;
      setTimeout(() => this._initWebSocket(), 3000);
    };
  }

  _isColumnActive(col) {
    const seen = this.lastSeen[col];
    return seen && Date.now() - seen < ACTIVE_TIMEOUT_MS;
  }

  _getActivePosition() {
    let best = null;
    for (const col of COLUMNS) {
      const entry = this.distances[col];
      if (!entry) continue;
      if (Date.now() - entry.ts > ACTIVE_TIMEOUT_MS) continue;
      if (entry.value >= 999) continue;
      if (entry.value > MAX_CM) continue;
      if (!best || entry.value < best.value) {
        best = { col, value: entry.value };
      }
    }
    return best;
  }

  render() {
    const active = this._getActivePosition();
    const rowBins = Array.from({ length: ROWS }, (_, i) => i);

    return html`
      <div class="shell-container">
        <div class="shell-inner">
          <h2>Sensor Map &amp; Calibration</h2>

          ${this.deadzone
            ? html`<div class="deadzone-banner">⚠ Player in dead-zone (&lt; ${ALARM_THRESHOLD_CM}cm)</div>`
            : null}

          <div class="status-row">
            <div class="status-pill">
              <span class="dot ${this.connected ? "online" : "offline"}"></span>
              WS ${this.connected ? "connected" : "disconnected"}
            </div>
            ${COLUMNS.map(
              (col) => html`
                <div class="status-pill">
                  <span
                    class="dot ${this._isColumnActive(col) ? "online" : "offline"}"
                  ></span>
                  Lane ${col}
                  ${this._isColumnActive(col)
                    ? `${this.distances[col]?.value.toFixed(1) ?? "-"}cm`
                    : "offline"}
                </div>
              `,
            )}
          </div>

          <div class="board-wrap">
            <div class="legend">
              <div class="legend-item">
                <span class="legend-swatch" style="background:${ZONE_COLORS[1]}"></span>
                Zone 1 (60-100cm)
              </div>
              <div class="legend-item">
                <span class="legend-swatch" style="background:${ZONE_COLORS[2]}"></span>
                Zone 2 (100-140cm)
              </div>
              <div class="legend-item">
                <span class="legend-swatch" style="background:${ZONE_COLORS[3]}"></span>
                Zone 3 (140-190cm)
              </div>
            </div>

            <div class="board">
              <div class="row-labels">
                ${rowBins.map((i) => {
                  const from = MIN_CM + i * BIN_SIZE_CM;
                  const to = from + BIN_SIZE_CM;
                  return html`<div class="row-label">${from}-${to}cm</div>`;
                })}
              </div>

              <div class="matrix-wrapper">
                <div class="col-headers">
                  ${COLUMNS.map((col) => html`<div class="col-header">Lane ${col}</div>`)}
                </div>

                <div class="matrix">
                  ${rowBins.map((i) => {
                    const from = MIN_CM + i * BIN_SIZE_CM;
                    const zone = getZoneForBin(from);
                    return COLUMNS.map((col) => {
                      const isOccupied =
                        active &&
                        active.col === col &&
                        Math.floor((active.value - MIN_CM) / BIN_SIZE_CM) === i;
                      return html`
                        <div
                          class="square ${isOccupied ? "occupied" : ""}"
                          style="background:${ZONE_COLORS[zone]}"
                        ></div>
                      `;
                    });
                  })}
                </div>

                ${active ? this._renderPlayerDot(active) : null}
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  _renderPlayerDot(active) {
    const colIndex = active.col;
    const rowIndex = Math.min(
      ROWS - 1,
      Math.max(0, Math.floor((active.value - MIN_CM) / BIN_SIZE_CM)),
    );

    const colWidthPct = 100 / 3;
    const xPct = colIndex * colWidthPct + colWidthPct / 2;
    const y = rowIndex * (20 + 4) + 10;
    const isAlarm = active.value < ALARM_THRESHOLD_CM;

    return html`
      <div
        class="player-dot ${isAlarm ? "alarm" : ""}"
        style="left: ${xPct}%; top: ${y}px;"
      ></div>
    `;
  }
}

customElements.define("sensor-map", SensorMap);*/