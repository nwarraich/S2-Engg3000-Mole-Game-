import { LitElement, html, css } from "lit";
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

customElements.define("main-game", Main);
