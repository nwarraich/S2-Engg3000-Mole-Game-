import { html } from "lit";

export function hammerCursorTemplate() {
  return html`
    <div id="hammer" class="hammer-outer">
      <div id="hammer-icon" class="hammer-icon">
        <svg viewBox="0 0 120 140" width="160" height="187">
          <!-- handle -->
          <rect
            x="52"
            y="56"
            width="16"
            height="68"
            rx="7"
            fill="#a0703f"
            stroke="#6b4423"
            stroke-width="2"
          />
          <line
            x1="58"
            y1="62"
            x2="58"
            y2="118"
            stroke="#7a5230"
            stroke-width="1.5"
            opacity="0.5"
          />
          <line
            x1="63"
            y1="64"
            x2="63"
            y2="116"
            stroke="#7a5230"
            stroke-width="1.5"
            opacity="0.4"
          />

          <!-- mallet head -->
          <rect
            x="6"
            y="8"
            width="108"
            height="56"
            rx="26"
            fill="#b8835a"
            stroke="#6b4423"
            stroke-width="3"
          />
          <!-- barrel end caps for a rounded, 3D wood-block look -->
          <ellipse
            cx="20"
            cy="36"
            rx="15"
            ry="29"
            fill="#c79770"
            stroke="#6b4423"
            stroke-width="2"
          />

          <!--
                <ellipse
                  cx="100"
                  cy="36"
                  rx="15"
                  ry="29"
                  fill="#8f5f38"
                  stroke="#6b4423"
                  stroke-width="2"
                />
              -->

          <!-- wood grain -->
          <path
            d="M 32 20 Q 60 16 88 20"
            stroke="#7a5230"
            stroke-width="2"
            fill="none"
            opacity="0.45"
          />
          <path
            d="M 32 36 Q 60 32 88 36"
            stroke="#7a5230"
            stroke-width="2"
            fill="none"
            opacity="0.45"
          />
          <path
            d="M 32 52 Q 60 48 88 52"
            stroke="#7a5230"
            stroke-width="2"
            fill="none"
            opacity="0.45"
          />
        </svg>
      </div>
    </div>
  `;
}
