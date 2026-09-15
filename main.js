
import { LitElement, html, css } from "lit";
import "./canvas.js";
import "./sensor-map.js";
import "./player-position.js";

class Main extends LitElement {
  static properties = {
    activeTab: { type: String, state: true },
  };

  static styles = css`
    :host {
      display: block;
      min-height: 100vh;
      width: 100%;
    }

    canvas-frame,
    sensor-map,
    player-position {
      display: block;
      min-height: 100vh;
    }

    .tab-bar {
      position: fixed;
      top: 12px;
      right: 12px;
      z-index: 1000;
      display: flex;
      gap: 8px;
      background: rgba(0, 0, 0, 0.6);
      padding: 6px;
      border-radius: 999px;
    }

    .tab-bar button {
      border: none;
      padding: 8px 16px;
      border-radius: 999px;
      cursor: pointer;
      font-weight: 600;
      font-size: 13px;
      background: transparent;
      color: white;
    }

    .tab-bar button.active {
      background: white;
      color: #111;
    }
  `;

  constructor() {
    super();
    this.activeTab = "game";
  }

  render() {
    return html`
      <div class="tab-bar">
        <button
          class="${this.activeTab === "game" ? "active" : ""}"
          @click=${() => (this.activeTab = "game")}
        >
          Game
        </button>
        <button
          class="${this.activeTab === "sensors" ? "active" : ""}"
          @click=${() => (this.activeTab = "sensors")}
        >
          Sensor Map
        </button>
        <button
          class="${this.activeTab === "position" ? "active" : ""}"
          @click=${() => (this.activeTab = "position")}
        >
          Position
        </button>
      </div>

      ${this.activeTab === "game"
        ? html`<canvas-frame></canvas-frame>`
        : this.activeTab === "sensors"
        ? html`<sensor-map></sensor-map>`
        : html`<player-position></player-position>`}
    `;
  }
}

customElements.define("main-game", Main);
/*import { LitElement, html, css } from "lit";
import "./canvas.js";
import "./sensor-map.js";

class Main extends LitElement {
  static properties = {
    activeTab: { type: String, state: true },
  };

  static styles = css`
    :host {
      display: block;
      min-height: 100vh;
      width: 100%;
    }

    canvas-frame,
    sensor-map {
      display: block;
      min-height: 100vh;
    }

    .tab-bar {
      position: fixed;
      top: 12px;
      right: 12px;
      z-index: 1000;
      display: flex;
      gap: 8px;
      background: rgba(0, 0, 0, 0.6);
      padding: 6px;
      border-radius: 999px;
    }

    .tab-bar button {
      border: none;
      padding: 8px 16px;
      border-radius: 999px;
      cursor: pointer;
      font-weight: 600;
      font-size: 13px;
      background: transparent;
      color: white;
    }

    .tab-bar button.active {
      background: white;
      color: #111;
    }
  `;

  constructor() {
    super();
    this.activeTab = "game";
  }

  render() {
    return html`
      <div class="tab-bar">
        <button
          class="${this.activeTab === "game" ? "active" : ""}"
          @click=${() => (this.activeTab = "game")}
        >
          Game
        </button>
        <button
          class="${this.activeTab === "sensors" ? "active" : ""}"
          @click=${() => (this.activeTab = "sensors")}
        >
          Sensor Map
        </button>
      </div>

      ${this.activeTab === "game"
        ? html`<canvas-frame></canvas-frame>`
        : html`<sensor-map></sensor-map>`}
    `;
  }
}

customElements.define("main-game", Main);*/
/*import { LitElement, html, css } from "lit";
import "./canvas.js";

class Main extends LitElement {
  static styles = css`
    :host {
      display: block;
      min-height: 100vh;
      width: 100%;
    }

    canvas-frame {
      display: block;
      min-height: 100vh;
    }
  `;

  render() {
    return html`<canvas-frame></canvas-frame>`;
  }
}

customElements.define("main-game", Main);*/
