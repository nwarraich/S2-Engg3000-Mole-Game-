import { LitElement, css, html } from "lit";

class ScoreBoard extends LitElement {
  static properties = {
    score: { type: Number },
    target: { type: Number },
  };

  static styles = css`
    .progress-container {
      background: rgba(0, 174, 255, 0.73);
      border: 2px solid rgba(0, 174, 255, 0.63);
      width: 30px;
      height: 250px;
      border-radius: 15px;
      overflow: hidden;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);

      display: flex;
      flex-direction: column;
      justify-content: flex-end;
    }

    .progress-fill {
      background: var(--primary);
      width: 100%;
      border-radius: 12px;
      transition: height 0.3s cubic-bezier(0.4, 0, 0.2, 1); /* Smoother elastic fill easing */
    }
  `;

  render() {
    const progressRatio = Math.min(1, this.score / this.target);
    const progressHeight = `${progressRatio * 100}%`;

    return html`
      <div class="progress-container">
        <!-- Fills from bottom-to-top thanks to flex alignment -->
        <div class="progress-fill" style="height: ${progressHeight}"></div>
      </div>
    `;
  }
}

customElements.define("score-board", ScoreBoard);
