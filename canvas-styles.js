import { css } from "lit";

export const canvasStyles = css`
  :host {
    display: block;
    font-family: var(--font-sans);
  }

  .level-placeholder {
    background: url("./media/star_icon.png");
    background-repeat: no-repeat;
    background-size: 50px;
    background-position: 55% center;
    width: 100px;
    height: 100px;
    margin: 0 auto;
    display: flex;
    align-items: center;
    justify-content: center;
    color: black;
    font-size: 20px;
    font-weight: bold;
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
  }
  .shell-sidebar {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(calc(-224px - 24px - 100%), -50%);
    width: 100px;
    display: flex;
    align-items: center;
    z-index: 100;
    flex-direction: column;
    text-align: center;
  }

  .game-shell {
    position: relative;
    max-width: 1000px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    background: var(--background);

    color: var(--foreground);
    padding: 24px;
    box-sizing: border-box;
    flex: 1;
  }

  /* ---------- Header stats ---------- */

  .stats {
    display: flex;
    width: 100%;
    max-width: 28rem;
    align-items: flex-end;
    justify-content: space-between;
    animation: fade-in 0.6s ease-out both;
  }

  .stat-block {
    display: flex;
    flex-direction: column;
    gap: 4px;
    height: 50px;
  }
  .stat-block.right {
    text-align: right;
  }

  .stat-label {
    font-size: 14px;
    font-weight: 700;
    text-transform: uppercase;
    line-height: 1;
    letter-spacing: 0.2em;
    color: var(--muted);
  }

  .stat-value {
    font-variant-numeric: tabular-nums;
  }
  .stat-value.score {
    font-size: 1.875rem;
    font-weight: 800;
  }
  .stat-value.time {
    font-size: 1.875rem;
    font-weight: 700;
    color: var(--primary);
  }

  .progress-level {
    background: url("./media/star_icon.png");
    background-repeat: no-repeat;
    width: 100px;
    height: 100px;
  }

  .score-stats {
    display: flex;
    flex-direction: row;
    gap: 20px;
    align-items: center;
  }

  /* ---------- Board ---------- */

  .board-wrap {
    position: relative;
    margin-top: 48px;

    background: red;
    width: 100%;
    max-width: 30rem;
    border-radius: 2.5rem;
    // background: var(--game-board);
    // box-shadow: var(--shadow-board);
    padding: 24px;
    box-sizing: border-box;
    cursor: none;

    // background: rgb(16, 160, 16);
    // background: url("media/grass.png");
    background: none;

    overflow: hidden;
  }

  .board {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    grid-auto-rows: min-content;
    gap: 16px;
    width: 100%;
    height: fit-content;
  }

  .hole {
    position: relative;
    display: flex;
    aspect-ratio: 1;
    width: 100%;
    align-items: flex-end;
    justify-content: center;
    overflow: hidden;
    border: none;
    padding: 0;
    cursor: none;
    background-image: url("/media/hole.png");
    background-size: contain;
    transform: scale(1.25);
    background-repeat: no-repeat;
    background-color: transparent;
    opacity: 0.8;
    transition: transform 0.15s ease;
  }
  .hole:active:not(:disabled) {
    transform: scale(0.95);
  }

  .hole-inner {
    position: relative;
    display: flex;
    height: 100%;
    width: 100%;
    align-items: flex-end;
    justify-content: center;
    overflow: visible !important; /* Allows mole to pop above the hole boundary */
    isolation: isolate;
  }

  .mole {
    display: none !important;
    width: 40%;
    aspect-ratio: 1 / 1;
    flex-direction: column;
    align-items: center;
    border-radius: 50% 50% 0 0;
    background: var(--mole);
    padding-top: 16px;
    box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.15);

    transform-origin: top center;

    /* Start position sitting just below the rim */
    transform: translateY(0%) scale(0.65);
    opacity: 0;

    box-sizing: border-box;
    overflow: hidden;
    z-index: 1;
  }
  .mole.up,
  .mole.hit,
  .mole.escaping {
    display: flex !important;
  }

  .mole.up {
    animation: mole-pop 0.4s var(--ease-elastic) both;
  }
  .mole.hit {
    animation: mole-hide 0.28s ease-in both;
  }
  .mole.escaping {
    animation: mole-hide 0.28s ease-in both;
  }

  .eyes {
    display: flex;
    gap: 8px;
  }
  .eyes span {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: color-mix(in srgb, var(--foreground) 80%, transparent);
  }
  .nose {
    margin-top: 8px;
    width: 12px;
    height: 8px;
    border-radius: 50%;
    background: var(--mole-nose);
  }

  .score-float {
    position: absolute;
    top: 33%;
    left: 50%;
    transform: translateX(-50%);
    font-size: 20px;
    font-weight: 700;
    color: white;
    pointer-events: none;
    animation: score-float 0.8s ease-out both;
  }

  .dust {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 10%;
    height: 20%;
    pointer-events: none;
  }
  .dust .speck {
    position: absolute;
    top: 50%;
    left: 50%;
    width: 8px;
    height: 6px;
    border-radius: 40% 60% 55% 45% / 50% 40% 60% 50%;
    background: var(--dirt);
    opacity: 0;
    animation: dust-burst 0.5s ease-out forwards;
  }
  .dust .speck:nth-child(1) {
    --dx: -20px;
    --dy: -4px;
    --rot: -140deg;
    width: 7px;
    height: 6px;
  }
  .dust .speck:nth-child(2) {
    --dx: 20px;
    --dy: -6px;
    --rot: 160deg;
    width: 9px;
    height: 7px;
  }
  .dust .speck:nth-child(3) {
    --dx: -12px;
    --dy: -18px;
    --rot: 200deg;
    width: 6px;
    height: 5px;
  }
  .dust .speck:nth-child(4) {
    --dx: 12px;
    --dy: -20px;
    --rot: -180deg;
    width: 8px;
    height: 6px;
  }
  .dust .speck:nth-child(5) {
    --dx: -26px;
    --dy: 6px;
    --rot: 120deg;
    width: 7px;
    height: 8px;
  }
  .dust .speck:nth-child(6) {
    --dx: 26px;
    --dy: 4px;
    --rot: -160deg;
    width: 9px;
    height: 6px;
  }

  .mole-progress {
    color: black;
  }

  .moles-left {
    color: var(--primary);
    font-weight: bold;
  }

  .moles-left {
    display: inline-block;
    transition: transform 0.15s ease;
  }

  /* Red pop and flash animation when losing progress */
  .moles-left.penalty-flash {
    animation: moles-left-danger 0.5s ease-out;
    color: #ff2222;
    text-shadow: 0 0 10px rgba(255, 0, 0, 0.7);
  }

  @keyframes moles-left-danger {
    0% {
      transform: scale(1);
      color: currentColor;
    }
    30% {
      transform: scale(1.6);
      color: #ff0000;
    }
    60% {
      transform: scale(1.2);
      color: #ff3333;
    }
    100% {
      transform: scale(1);
      color: currentColor;
    }
  }

  .moles-target {
    color: var(--primary);
  }

  /* ---------- Hammer cursor ---------- */

  .hammer-outer {
    position: fixed;
    top: 0;
    left: 0;
    width: 0;
    height: 0;
    pointer-events: none;
    z-index: 999;
    will-change: transform;
  }

  .hammer-icon {
    position: absolute;
    top: -104px;
    left: -12px;
    transform-origin: 80px 166px;
    transform: rotate(-18deg);
    opacity: 0;
    transition: opacity 0.15s ease;
    filter: drop-shadow(0 4px 4px rgb(0 0 0 / 0.25));
  }
  .hammer-icon.visible {
    opacity: 0.85;
  }
  .hammer-icon.swing {
    animation: hammer-swing 0.18s ease-in-out;
  }

  .blob {
    position: absolute;
    border-radius: 50%;
    filter: blur(24px);
    pointer-events: none;
  }
  .blob-a {
    bottom: -16px;
    left: -16px;
    height: 48px;
    width: 48px;
    background: color-mix(in srgb, var(--foreground) 5%, transparent);
  }
  .blob-b {
    top: -16px;
    right: -16px;
    height: 64px;
    width: 64px;
    background: color-mix(in srgb, var(--primary) 10%, transparent);
  }

  /* ---------- Footer / controls ---------- */

  .settings-sidebar-btn {
    border: none;
    padding: 8px 16px;
    border-radius: 999px;
    cursor: pointer;
    font-weight: 600;
    font-size: 13px;
    background: none;
    color: white;
    width: 50px;
    height: 50px;
    align-self: center;
    justify-content: start;

    background-image: url("./media/cogwheel.png");
    background-size: cover;
    background-repeat: no-repeat;
    background-position: center center;
    width: 40px;
    height: 40px;

    transition: transform 0.6s ease-in-out;
  }
  .settings-sidebar-btn:hover {
    transform: rotate(360deg);
  }
  .settings-sidebar-btn.button {
    background: white;
  }
  .settings-sidebar-btn.active {
    background: gray;

    transition: transform 0.2s ease;
  }
  .settings-sidebar-btn.active:active {
    background: gray;

    transform: rotate(45deg) scale(0.92);
  }

  .side-pane-view {
    width: fit-content;
  }

  .controls-sidebar.open {
    position: absolute;
    right: 0;
    width: 25%;
    height: 45rem;
    border-radius: 20px;
    padding: 0px;
    display: flex;
    flex-direction: column;
    align-items: center;
    background: rgba(0, 0, 0, 0.2);

    animation: settings-panel-open 0.35s cubic-bezier(0.34, 1.56, 0.64, 1) both;
  }
  .controls-sidebar.closed {
    position: absolute;
    right: 20px;
    width: 15%;
    height: 120px;
    border-radius: 20px;
    padding: 20px;
    display: flex;
    flex-direction: column;
    align-items: end;
    background: rgba(0, 0, 0, 0.2);
    // background: none;

    animation: settings-panel-close 0.25s ease-in both;
  }
  .controls-buttons {
    position: absolute;
    bottom: 30px;
    left: 50%;
    transform: translateX(-50%);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
  }
  .play {
    background-image: url("./media/play.png");
    background-size: contain;
    background-repeat: no-repeat;
    background-position: center center;
    width: 30px;
    height: 30px;
    z-index: 1000;
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
  }
  .pause {
    background-image: url("./media/pause.png");
    background-size: contain;
    background-repeat: no-repeat;
    background-position: center center;
    width: 30px;
    height: 30px;
    z-index: 1000;
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
  }

  .game-controls {
    display: flex;
    margin: 0 auto;
    align-items: center;
    justify-content: center;

    gap: 6px;
  }
  .sound-btn {
    border: none;
    border-radius: 20px;
    background-size: contain;
    background-repeat: no-repeat;
    background-position: center center;
    background-color: transparent;
    width: 30px;
    height: 30px;
    cursor: pointer;
    flex: none;
  }
  .sound-btn.on {
    background-image: url("./media/soundOn.jpg");
  }
  .sound-btn.off {
    background-image: url("./media/soundOff2.jpg");
  }
  .collapse-settings-btn {
    background: rgba(0, 0, 0, 0.1);
    width: 50px;
    height: 10px;
    display: flex;
    margin: 0 auto;
    border-radius: 20px;
    border-bottom: rgba(0, 0, 0, 0.1);

    background-image: url("./media/chevron-down.png");
    background-size: contain;
    background-repeat: no-repeat;
    background-position: center center;

    box-shadow: 0 25px 50px 6px white;
  }
  .collapse-settings-btn:hover {
    transform: translateY(-2px); /* Shift down and hold */
    transition: transform 0.2s ease-out;
    height: 11px;
  }
  .settings-btn {
    width: fit-content;
    height: 50px;
    position: relative;
    overflow: hidden;
    border-radius: 999px;
    border: none;
    cursor: pointer;
    background: var(--primary);
    padding: 16px 40px;
    font-weight: 700;
    color: var(--primary-foreground);
    box-shadow: var(--shadow-button);
    transition:
      transform 0.15s ease,
      box-shadow 0.15s ease;
  }
  .controls-column {
    display: grid;
    grid-template-columns: 0fr 0fr;
    gap: 8px;
  }
  .settings-btn:active {
    transform: translateY(8px);
    box-shadow: none;
  }
  .settings-btn span {
    font-size: 18px;
    text-transform: uppercase;
    letter-spacing: 0.15em;
  }

  .hint {
    display: flex;
    align-items: center;
    gap: 12px;
    color: var(--muted-foreground);
    z-index: 9999;
    padding: 2px;

    color: white;
  }
  .hint p {
    margin: 0;
    font-size: 14px;
    font-style: italic;
    font-family: var(--font-serif);
  }
  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--primary);
  }
  .dot.pulse {
    animation: pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
  }
  .dot.faded {
    background: color-mix(in srgb, var(--primary) 40%, transparent);
    margin: 0 auto;
    display: flex;
    margin-top: 2px;
    margin-bottom: 2px;
  }

  /* ---------- Game over overlay ---------- */

  .overlay {
    position: fixed;
    inset: 0;
    z-index: 50;
    display: flex;
    align-items: center;
    justify-content: center;
    background: color-mix(in srgb, var(--background) 80%, transparent);
    backdrop-filter: blur(4px);
    padding: 24px;
    animation: fade-in 0.6s ease-out both;
    box-sizing: border-box;
  }

  .overlay-card {
    width: 100%;
    max-width: 20rem;
    border-radius: 3rem;
    background: var(--card);
    padding: 55px;
    text-align: center;
    box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25);
    outline: 1px solid color-mix(in srgb, var(--foreground) 5%, transparent);
    box-sizing: border-box;
    gap: 5px;
    z-index: 9999;
  }

  .overlay-card h2 {
    margin: 0 0 8px;
    font-size: 1.875rem;
    font-weight: 800;
    color: var(--foreground);
  }
  .overlay-card .subtitle {
    margin: 0 0 24px;
    font-size: 14px;
    color: var(--muted-foreground);
  }
  .final-score {
    margin-bottom: 32px;
    font-size: 3rem;
    font-weight: 900;
    color: var(--primary);
  }
  .play-again {
    width: 100%;
    border: none;
    border-radius: 16px;
    cursor: pointer;
    background: var(--foreground);
    padding: 16px;
    font-weight: 700;
    color: white;
    transition: opacity 0.15s ease;
  }
  .play-again:hover {
    opacity: 0.9;
  }

  /* ---------- Ambient background blobs ---------- */

  .bg-blobs {
    position: fixed;
    inset: 0;
    z-index: -1;
    overflow: hidden;
    pointer-events: none;
  }
  .bg-blob-1 {
    position: absolute;
    top: 10%;
    left: 5%;
    width: 400px;
    height: 400px;
    border-radius: 50%;
    background: color-mix(in srgb, var(--primary) 5%, transparent);
    filter: blur(80px);
  }
  .bg-blob-2 {
    position: absolute;
    bottom: 5%;
    right: 0;
    width: 500px;
    height: 500px;
    border-radius: 50%;
    background: color-mix(in srgb, var(--foreground) 5%, transparent);
    filter: blur(80px);
  }

  /* ---------- Keyframes ---------- */

  @keyframes fade-in {
    0% {
      opacity: 0;
      transform: translateY(10px);
    }
    100% {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @keyframes mole-pop {
    0% {
      transform: translateY(0%) scale(0.6);
      opacity: 0; /* Completely invisible at start */
    }
    40% {
      opacity: 0; /* Hold invisible through 40% of the movement delay */
    }
    41% {
      opacity: 1; /* Instantly flash visible as he emerges up and out */
    }
    100% {
      transform: translateY(-82%) scale(0.7);
      opacity: 1;
    }
  }

  @keyframes mole-hide {
    0% {
      transform: translateY(-52%) scale(0.7);
      opacity: 1;
    }
    25% {
      transform: translateY(-46%) scale(0.78, 0.55);
      opacity: 1;
    }
    70% {
      opacity: 1;
    }
    100% {
      transform: translateY(0%) scale(0.65);
      opacity: 0; /* Fade out as he tucks back in */
    }
  }

  @keyframes hammer-swing {
    0% {
      transform: rotate(-18deg);
    }
    55% {
      transform: rotate(-90deg);
    }
    100% {
      transform: rotate(-18deg);
    }
  }

  @keyframes dust-burst {
    0% {
      transform: translate(-50%, -50%) translate(0, 0) rotate(0deg) scale(0.6);
      opacity: 0.9;
    }
    100% {
      transform: translate(-50%, -50%) translate(var(--dx), var(--dy))
        rotate(var(--rot, 180deg)) scale(1.3);
      opacity: 0;
    }
  }

  @keyframes score-float {
    0% {
      transform: translateX(-50%) translateY(0);
      opacity: 1;
    }
    100% {
      transform: translateX(-50%) translateY(-40px);
      opacity: 0;
    }
  }

  @keyframes pulse {
    0%,
    100% {
      opacity: 1;
    }
    50% {
      opacity: 0.5;
    }
  }

  /* ---------- Level Up Animation ---------- */

  .shell-sidebar.level-up-flash {
    animation: sidebar-shake 0.5s ease-in-out;
  }

  .shell-sidebar.level-up-flash ::part(score-bar),
  .shell-sidebar.level-up-flash score-board {
    position: relative;
  }

  /* Pseudo-element creates the vibrant gradient wave that shoots from bottom to top */
  .shell-sidebar.level-up-flash::after {
    content: "";
    position: absolute;
    inset: -20px -10px;
    border-radius: 16px;
    pointer-events: none;
    z-index: 10;
    background: linear-gradient(
      0deg,
      #ff007f 0%,
      #7928ca 30%,
      #00dfd8 60%,
      transparent 100%
    );
    background-size: 100% 300%;
    background-position: 0% 100%;
    mix-blend-mode: screen;
    animation: super-gradient-rise 1.2s cubic-bezier(0.25, 1, 0.5, 1) forwards;
  }

  @keyframes super-gradient-rise {
    0% {
      background-position: 0% 100%;
      opacity: 0;
    }
    15% {
      opacity: 1;
    }
    70% {
      opacity: 0.9;
    }
    100% {
      background-position: 0% 0%;
      opacity: 0;
    }
  }

  @keyframes sidebar-shake {
    0%,
    100% {
      transform: translate(calc(-224px - 24px - 100%), -50%) scale(1);
    }
    20% {
      transform: translate(calc(-224px - 24px - 100%), -54%) scale(1.1);
    }
    40% {
      transform: translate(calc(-224px - 24px - 100%), -48%) scale(0.95);
    }
    60% {
      transform: translate(calc(-224px - 24px - 100%), -52%) scale(1.05);
    }
    80% {
      transform: translate(calc(-224px - 24px - 100%), -49%) scale(0.98);
    }
  }

  @keyframes settings-panel-open {
    0% {
      transform: scaleY(1.15);
      opacity: 0;
    }
    100% {
      transform: scaleY(1);
      opacity: 1;
    }
  }

  @keyframes settings-panel-close {
    0% {
      transform: scaleY(1.2);
    }
    60% {
      transform: scaleY(0.92);
    }
    100% {
      transform: scaleY(1);
    }
  }

  .countdown-overlay {
    background: rgba(0, 0, 0, 0.45);
    backdrop-filter: blur(8px);
  }

  .countdown-number {
    font-size: 8rem;
    font-weight: 900;
    color: var(--primary);
    text-shadow: 0 0 30px color-mix(in srgb, var(--primary) 50%, transparent);
    animation: count-boom 1s cubic-bezier(0.175, 0.885, 0.32, 1.275) 4;
  }

  .countdown-number.go {
    color: #00dfd8;
    text-shadow: 0 0 40px rgba(0, 223, 216, 0.6);
  }

  @keyframes count-boom {
    0% {
      transform: scale(0.3);
      opacity: 0;
    }
    50% {
      transform: scale(1.4);
      opacity: 1;
    }
    100% {
      transform: scale(1);
      opacity: 1;
    }
  }

  @media (max-width: 900px) {
    .game-shell {
      transform: scale(0.8);
    }
  }

  @media (max-width: 600px) {
    .shell-sidebar {
      left: 58%;
    }
    .game-shell {
      transform: scale(0.55);
    }
  }

  @media (max-width: 400px) {
    .game-shell {
      transform: scale(0.4);
    }
  }

  .combo-badge {
    margin-top: 4px;
    font-size: 13px;
    font-weight: 800;
    letter-spacing: 0.08em;
    color: black;
    text-shadow: 0 0 12px rgba(238, 232, 235, 0.97);
  }

  .combo-badge.cool {
    color: lightgreen;
  }
  .combo-badge.warm {
    color: #ffd900;
  }
  .combo-badge.hot {
    color: #ff007f;
  }

  .combo-badge.combo-pop {
    animation: combo-pop 0.35s cubic-bezier(0.34, 1.56, 0.64, 1);
  }

  @keyframes combo-pop {
    0% {
      transform: scale(0.7);
      opacity: 0.4;
    }
    50% {
      transform: scale(1.25);
      opacity: 1;
    }
    100% {
      transform: scale(1);
      opacity: 1;
    }
  }

  .switch-mode {
    position: relative;
    border: none;
    cursor: pointer;
    background: black;
    color: white;
  }
  .switch-mode:active {
    box-shadow: none;
    background: gray;
  }
  .change-mode {
    width: 50px;
    height: 20px;
    margin: 0 auto;

    display: flex;
    align-items: center;
    justify-content: center;

    flex-direction: row;
    border: none;
    background: rgb(23, 22, 22);
    gap: 10px;
    border-radius: 5px;
    color: white;
    font-size: 14px;

    cursor: pointer;
    font-weight: 500;
  }

  .mode-3d:hover {
    background: rgb(58, 58, 58);
    border-top-right-radius: 5px;
    border-bottom-right-radius: 5px;
  }
  .mode-3d.clicked {
    background: orange;
    border-top-right-radius: 5px;
    border-bottom-right-radius: 5px;
  }

  .decor {
    position: absolute;
    background-repeat: no-repeat;
    background-size: contain;
    background-position: center;
    pointer-events: none;
    z-index: 1;
    opacity: 1;
  }

  .decor-tree-1 {
    background-image: url("./media/tree.png");
    width: 85px;
    height: 125px;
    top: 70px;
    left: 105px;
  }

  .decor-tree-2 {
    background-image: url("./media/tree.png");
    width: 65px;
    height: 100px;
    top: 5px;
    right: 122px;
    /* no flip — keep the source art as-is */
  }

  .decor-tree-3 {
    background-image: url("./media/tree.png");
    width: 130px;
    height: 165px;
    bottom: 50px;
    left: 90px;
    /* no flip — keep the source art as-is */
  }

  .decor-bush-1 {
    background-image: url("./media/bush.png");
    width: 55px;
    height: 35px;
    top: 38%;
    left: 115px;
  }
  .decor-bush-2 {
    background-image: url("./media/bush.png");
    width: 75px;
    height: 78px;
    bottom: 55px;
    right: -10px;
  }
  .decor-bush-3 {
    background-image: url("./media/bush.png");
    width: 30px;
    height: 53px;
    top: 15%;
    right: 142px;
  }
  .decor-bush-4 {
    background-image: url("./media/bush.png");
    width: 85px;
    height: 108px;
    bottom: 0px;
    left: 120px;
  }
  /* ---------- Deadzone Banner ---------- */

  .deadzone-alarm {
    position: absolute;
    top: -10px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    width: fit-content;
    color: white;
    text-align: center;
    pointer-events: none;
    z-index: 10;
  }

  .deadzone-text {
    font-weight: 800;
    font-size: 0.95rem;
    letter-spacing: 0.5px;
    margin-bottom: 6px;
    text-shadow:
      0 0 6px rgba(0, 0, 0, 0.9),
      0 0 2px red;

    filter: drop-shadow(0 0 10px rgba(255, 0, 0, 0.7));
    animation: pulse-deadzone 0.2s infinite alternate ease-in-out;
  }

  .deadzone-icon {
    width: 125px;
    height: 125px;
    background: url("./media/mole_alarm.png") no-repeat center / contain;

    filter: drop-shadow(0 0 10px rgba(255, 0, 0, 0.7));
    animation: pulse-deadzone 0.2s infinite alternate ease-in-out;
  }

  @keyframes pulse-deadzone {
    from {
      transform: scale(0.95);
      filter: drop-shadow(0 0 6px rgba(255, 0, 0, 0.5));
      opacity: 0.85;
    }
    to {
      transform: scale(1.18); /* Bigger pulse expansion */
      filter: drop-shadow(0 0 16px rgba(255, 0, 0, 0.95));
      opacity: 1;
    }
  }

  /* bomb */

  .bomb {
    position: absolute;
    bottom: 40%;
    left: 45%;
    width: 58%;
    height: 58%;
    transform: translateX(-50%);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 2;
    animation: bomb-pop 0.35s var(--ease-elastic) both;
    pointer-events: none;
  }

  .bomb img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  .bomb-score-float {
    position: absolute;
    top: 33%;
    left: 50%;
    transform: translateX(-50%);
    font-size: 20px;
    font-weight: 800;
    color: red;
    pointer-events: none;
    animation: bomb-score-float 0.8s ease-out both;
    z-index: 5;
  }

  .bomb-dust .speck {
    width: 18px; /* Increased from 10px */
    height: 18px; /* Increased from 10px */
    background: #2b180a; /* Darker, punchier dirt color */
    box-shadow: 0 0 8px rgba(0, 0, 0, 0.6);
    z-index: 10; /* Ensures it sits above bomb graphics */
  }

  /* Spread bomb dirt specks out */
  .bomb-dust .speck:nth-child(1) {
    --tx: -85px;
    --ty: -65px;
  }
  .bomb-dust .speck:nth-child(2) {
    --tx: 85px;
    --ty: -70px;
  }
  .bomb-dust .speck:nth-child(3) {
    --tx: -95px;
    --ty: 25px;
  }
  .bomb-dust .speck:nth-child(4) {
    --tx: 95px;
    --ty: 35px;
  }
  .bomb-dust .speck:nth-child(5) {
    --tx: -35px;
    --ty: -100px;
  }
  .bomb-dust .speck:nth-child(6) {
    --tx: 40px;
    --ty: -95px;
  }
  .bomb-dust .speck:nth-child(7) {
    --tx: -65px;
    --ty: 75px;
  }
  .bomb-dust .speck:nth-child(8) {
    --tx: 65px;
    --ty: 80px;
  }

  /* Screen Shake Effect */
  .shake {
    animation: camera-shake 0.35s ease-in-out;
  }

  @keyframes bomb-pop {
    0% {
      transform: translateX(-50%) scale(0);
      opacity: 0;
    }
    60% {
      transform: translateX(-50%) scale(1.15);
      opacity: 1;
    }
    100% {
      transform: translateX(-50%) scale(1);
      opacity: 1;
    }
  }

  @keyframes bomb-hit {
    0% {
      transform: translateX(-50%) scale(1);
      opacity: 1;
    }
    50% {
      transform: translateX(-50%) scale(1.3) rotate(8deg);
      opacity: 1;
    }
    100% {
      transform: translateX(-50%) scale(0);
      opacity: 0;
    }
  }

  @keyframes bomb-score-float {
    0% {
      transform: translateX(-50%) translateY(0);
      opacity: 1;
    }
    100% {
      transform: translateX(-50%) translateY(-40px);
      opacity: 0;
    }
  }

  @keyframes camera-shake {
    0%,
    100% {
      transform: translate(0, 0);
    }
    20% {
      transform: translate(-6px, 4px) rotate(-1deg);
    }
    40% {
      transform: translate(6px, -4px) rotate(1deg);
    }
    60% {
      transform: translate(-4px, -2px);
    }
    80% {
      transform: translate(4px, 2px);
    }
  }

  .shell-sidebar.shake-penalty {
    animation: sidebar-penalty-shake 0.35s ease-in-out;
  }

  @keyframes sidebar-penalty-shake {
    0%,
    100% {
      transform: translate(calc(-224px - 24px - 100%), -50%) scale(1);
    }
    20% {
      transform: translate(calc(-224px - 24px - 100% - 10px), -54%) scale(0.95);
      filter: drop-shadow(0 0 10px rgba(255, 0, 0, 0.9));
    }
    40% {
      transform: translate(calc(-224px - 24px - 100% + 10px), -46%) scale(0.95);
    }
    60% {
      transform: translate(calc(-224px - 24px - 100% - 5px), -52%) scale(0.98);
    }
    80% {
      transform: translate(calc(-224px - 24px - 100% + 5px), -48%) scale(0.98);
    }
  }
`;
