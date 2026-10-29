import { LitElement, html, css } from "lit";
import { createPlayerState, feedPlayerState, resetPlayerState, resolvePlayer } from "./player-state.js";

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
      display: flex;
      justify-content: center;
      margin: 0 auto;
      align-items: center;
      text-align: center;
    }

    .shell-container {
      position: relative;
      display: flex;
      flex-direction: row;
      width: fit-content;
      padding: 0px;
      justify-content: center;
      align-items: center;
      box-sizing: border-box;
    }

    .shell-inner {
      width: 100%;
      display: flex;
      margin: 0 auto;
      padding: 0px;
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
      gap: 2px;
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
      border-radius: 20px;
      background: var(--game-board);
      box-shadow: var(--shadow-board);
      outline: 1px solid color-mix(in srgb, var(--foreground) 5%, transparent);
      padding: 14px;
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
      position: relative; /* the player dot is positioned inside the grid itself */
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
      transition:
        left 0.06s linear,
        top 0.06s linear;
      pointer-events: none;
      z-index: 5;
    }

    .player-dot.alarm {
      background: #ffcc00;
      box-shadow: 0 0 18px #ffcc00;
      animation: pulse 0.6s infinite alternate;
    }

    @keyframes pulse {
      from {
        transform: translate(-50%, -50%) scale(1);
      }
      to {
        transform: translate(-50%, -50%) scale(1.3);
      }
    }
  `;

  constructor() {
    super();
    this.lastSeen = {};
    this.distances = {};
    this.deadzone = false;
    this.connected = false;
    this._player = createPlayerState(); // same shared logic as the game's hammer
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
        feedPlayerState(this._player, data);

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
      resetPlayerState(this._player);
      setTimeout(() => this._initWebSocket(), 3000);
    };
  }

  _isColumnActive(col) {
    const seen = this.lastSeen[col];
    return seen && Date.now() - seen < ACTIVE_TIMEOUT_MS;
  }

  // The sensed location - identical to what the game's hammer uses (player-state.js):
  // the lane the firmware's lock is on, with the distance kept inside the game's zone.
  _getActivePosition() {
    const p = resolvePlayer(this._player);
    return p ? { col: p.lane, value: p.dist, deadzone: p.deadzone } : null;
  }

  render() {
    const active = this._getActivePosition();
    const rowBins = Array.from({ length: ROWS }, (_, i) => i);

    return html`
      <div class="shell-container">
        <div class="shell-inner">
          <h3>Sensor Map &amp; Calibration</h3>

          ${this.deadzone
            ? html`<div class="deadzone-banner">
                ⚠ Player in dead-zone (&lt; ${ALARM_THRESHOLD_CM}cm)
              </div>`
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
                    class="dot ${this._isColumnActive(col)
                      ? "online"
                      : "offline"}"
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
                <span
                  class="legend-swatch"
                  style="background:${ZONE_COLORS[1]}"
                ></span>
                Zone 1 (60-100cm)
              </div>
              <div class="legend-item">
                <span
                  class="legend-swatch"
                  style="background:${ZONE_COLORS[2]}"
                ></span>
                Zone 2 (100-140cm)
              </div>
              <div class="legend-item">
                <span
                  class="legend-swatch"
                  style="background:${ZONE_COLORS[3]}"
                ></span>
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
                  ${COLUMNS.map(
                    (col) => html`<div class="col-header">Lane ${col}</div>`,
                  )}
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
                  ${active ? this._renderPlayerDot(active) : null}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  _renderPlayerDot(active) {
    // Positioned INSIDE .matrix so it lines up with the cells. (It used to be placed
    // relative to the wrapper that also contains the lane headers, which pushed it
    // about one row off from the highlighted cell.)
    const rowIndex = Math.min(
      ROWS - 1,
      Math.max(0, Math.floor((active.value - MIN_CM) / BIN_SIZE_CM)),
    );
    // 3 equal columns with a 4px gap; each row is 20px tall with a 4px gap.
    const left = `calc((100% - 8px) / 3 * ${active.col + 0.5} + ${active.col * 4}px)`;
    const top = rowIndex * 24 + 10;

    return html`
      <div
        class="player-dot ${active.deadzone ? "alarm" : ""}"
        style="left: ${left}; top: ${top}px;"
      ></div>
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
      display: flex;
      justify-content: center;
      margin: 0 auto;
      align-items: center;
      text-align: center;
    }

    .shell-container {
      position: relative;
      display: flex;
      flex-direction: row;
      width: fit-content;
      padding: 0px;
      justify-content: center;
      align-items: center;
      box-sizing: border-box;
    }

    .shell-inner {
      width: 100%;
      display: flex;
      margin: 0 auto;
      padding: 0px;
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
      gap: 2px;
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
      border-radius: 20px;
      background: var(--game-board);
      box-shadow: var(--shadow-board);
      outline: 1px solid color-mix(in srgb, var(--foreground) 5%, transparent);
      padding: 14px;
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
      transition:
        left 0.06s linear,
        top 0.06s linear;
      pointer-events: none;
      z-index: 5;
    }

    .player-dot.alarm {
      background: #ffcc00;
      box-shadow: 0 0 18px #ffcc00;
      animation: pulse 0.6s infinite alternate;
    }

    @keyframes pulse {
      from {
        transform: translate(-50%, -50%) scale(1);
      }
      to {
        transform: translate(-50%, -50%) scale(1.3);
      }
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
          <h3>Sensor Map &amp; Calibration</h3>

          ${this.deadzone
            ? html`<div class="deadzone-banner">
                ⚠ Player in dead-zone (&lt; ${ALARM_THRESHOLD_CM}cm)
              </div>`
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
                    class="dot ${this._isColumnActive(col)
                      ? "online"
                      : "offline"}"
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
                <span
                  class="legend-swatch"
                  style="background:${ZONE_COLORS[1]}"
                ></span>
                Zone 1 (60-100cm)
              </div>
              <div class="legend-item">
                <span
                  class="legend-swatch"
                  style="background:${ZONE_COLORS[2]}"
                ></span>
                Zone 2 (100-140cm)
              </div>
              <div class="legend-item">
                <span
                  class="legend-swatch"
                  style="background:${ZONE_COLORS[3]}"
                ></span>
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
                  ${COLUMNS.map(
                    (col) => html`<div class="col-header">Lane ${col}</div>`,
                  )}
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

customElements.define("sensor-map", SensorMap);
*/