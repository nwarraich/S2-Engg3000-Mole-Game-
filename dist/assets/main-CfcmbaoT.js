import{a as e,c as t,g as n,h as r,i,n as a,o,p as s,r as c,s as l,t as u,u as d}from"./sensor-map-CShe2Tpw.js";var f,p=n((()=>{l(),f=s`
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

  /* ---------- Shell layout ----------
     All three columns (progress sidebar, game board, controls panel) are
     real flex siblings now instead of being absolutely positioned with
     magic-number offsets. That means they can never overlap each other,
     and the layout can safely reflow (instead of being visually scaled)
     on smaller screens. */

  /* Vertical stack: the game fills the space up top and the controls sit as
     a real bottom row beneath it. Laying them out as a column (rather than
     floating the controls) means the controls reserve their own space, so
     the board and the hint line can never sit underneath them. */
  .shell-container {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-start;
    gap: 16px;
    /* Locked to exactly one viewport: the game flexes to fill the space and
       the controls pin to the bottom, so the page never scrolls and never
       exposes blank area below the fixed 100vh background. */
    height: 100vh;
    width: 100%;
    padding: 24px 16px;
    box-sizing: border-box;
    overflow: hidden;
    background: var(--background);
    cursor: none;
  }

  /* The level badge + vertical progress bar are absolutely positioned so
     they can never shift the board's centering. Rather than floating at the
     far-left viewport edge (where the tall bar looks stranded), the column
     hugs the left edge of the centered board and is vertically centered
     against it. The right edge is anchored just outside the board: the board
     is ~34rem wide, so its left edge sits ~272px left of center; 280px puts
     the bar a hair beyond that with a small gap. Vertical centering uses auto
     margins (not transform) so the shake / level-up animations remain free to
     use transform. */
  .shell-sidebar {
    position: absolute;
    top: 0;
    bottom: 200px;
    margin-block: auto;
    height: fit-content;
    right: calc(50% + 248px);
    width: 100px;
    display: flex;
    align-items: center;
    z-index: 100;
    flex-direction: column;
    gap: 8px;
    text-align: center;
  }

  .game-shell {
    position: relative;
    flex: 1 1 auto;
    width: 100%;
    max-width: 600px;
    min-width: 0;
    min-height: 0; /* allow the board to shrink instead of pushing controls off-screen */
    overflow: hidden; /* clip within its own box so it never spills onto the controls */
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    background: var(--background);

    color: var(--foreground);
    padding: 24px;
    box-sizing: border-box;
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

  .stat-label .best {
    letter-spacing: 0.1em;
    opacity: 0.7;
    font-variant-numeric: tabular-nums;
    transition:
      color 0.3s ease,
      opacity 0.3s ease;
  }
  .stat-label .best.beaten {
    opacity: 1;
    color: #ffd900;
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

  .stat-value.time-warning {
    color: #ff5a00;
    animation: timer-warning 1s ease-out infinite;
  }

  .stat-value.time-critical {
    color: #ff1744;
    animation: timer-critical 0.4s ease-in-out infinite;
  }

  .stat-value.time.paused {
    animation-play-state: paused;
  }

  /* The pop (peak scale) sits at 0% so it lines up with animationstart /
     animationiteration, which is when timeUrgentTick() plays the tick.
     Warning snaps to the peak and settles, then holds, so the pop reads as
     one beat; at 1s it also lands with each second of the countdown. */
  @keyframes timer-warning {
    0% {
      transform: scale(1.1);
    }

    35%,
    100% {
      transform: scale(1);
    }
  }

  @keyframes timer-critical {
    0%,
    100% {
      transform: scale(1.1);
    }

    30% {
      transform: scale(1.06);
    }

    60% {
      transform: scale(1);
    }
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
    margin-top: 32px;

    background: red;
    width: 100%;
    /* The board is square, so cap its width by the window height too:
       otherwise a short window clips the bottom rows. ~300px is what the
       stats header, hint and controls take up vertically. */
    max-width: min(30rem, max(220px, calc(100dvh - 300px)));
    border-radius: 2.5rem;
    padding: 24px;
    box-sizing: border-box;
    cursor: none;

    background: none;

    overflow: hidden;
  }

  .board {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    grid-auto-rows: min-content;
    gap: 20px;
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
    overflow: visible;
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
  /* Not in play yet at this level (see LEVEL_OPEN_HOLES in canvas.js). */
  .hole.locked {
    opacity: 0.2;
    filter: grayscale(1);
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
    /* Face features below are sized in cqw (% of this mole's width), so the
       eyes and nose scale with the mole instead of staying a fixed pixel
       size and drifting up its face on narrow screens. */
    container-type: inline-size;
    box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.15);

    transform-origin: top center;

    /* Start position sitting just below the rim */
    transform: translateY(0%) scale(0.65);
    opacity: 0;

    box-sizing: border-box;
    overflow: visible; /* Allows mole to pop above the hole boundary */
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
  /* Whacked: squash on impact, hold so the squinted eyes are visible,
     then duck. Finishes inside the 0.8 s hit effect, so timing is unchanged. */
  .mole.hit {
    animation: mole-whacked 0.65s ease-in both;
  }
  .mole.escaping {
    animation: mole-hide 0.28s ease-in both;
  }

  /* ---------- Pirate Helmet ---------- */

  .helmet {
    position: absolute;
    width: 42px;
    height: auto;

    left: 50%;
    top: -18px;

    transform: translateX(-50%);

    object-fit: contain;
    pointer-events: none;

    z-index: 10;
  }

  .helmet-hit {
    animation: helmet-knockoff 0.45s ease-out both;
  }

  .eyes {
    display: flex;
    gap: 15cqw;
    margin-top: 30cqw;
  }
  .eyes span {
    width: 12cqw;
    height: 12cqw;
    border-radius: 50%;
    background: color-mix(in srgb, var(--foreground) 80%, transparent);
  }
  /* Eyes squeeze shut into slanted slits when the mole is whacked. */
  .mole.hit .eyes span {
    height: 3.5cqw;
    margin-top: 4cqw;
    border-radius: 2cqw;
  }
  .mole.hit .eyes span:first-child {
    transform: rotate(20deg);
  }
  .mole.hit .eyes span:last-child {
    transform: rotate(-20deg);
  }
  .nose {
    margin-top: 15cqw;
    width: 23cqw;
    height: 15cqw;
    border-radius: 50%;
    background: var(--mole-nose);
  }

  .score-float {
    position: absolute;
    top: 33%;
    left: 26%; /* left of centre: the comic burst sits on the right */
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
    z-index: 2001;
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
    padding: 0;
    border-radius: 999px;
    cursor: pointer;
    background: none;
    align-self: center;

    /* A true square with border-box sizing so the cog's rotation origin is
       dead-center. (The shadow DOM doesn't inherit the page's global
       border-box reset, so this must be set explicitly — otherwise the old
       padding made the box a 72x56 rectangle and the spin looked off-axis.) */
    box-sizing: border-box;
    width: 40px;
    height: 40px;

    background-image: url("./media/cogwheel.png");
    background-size: contain;
    background-repeat: no-repeat;
    background-position: center center;
    transform-origin: center center;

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
    width: 100%;
    display: flex;
    justify-content: center;
  }

  /* Closed controls are the last item in the vertical stack — a normal
     in-flow bottom row that reserves its own space, so the board and hint
     never render underneath it. */
  .controls-sidebar {
    /* Above every overlay (pause, countdown, game over) so the controls and
       settings stay usable no matter what is showing. */
    position: relative;
    z-index: 2000;
    order: 3;
    width: fit-content;
    max-width: 480px;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    box-sizing: border-box;
    cursor: default;
  }
  /* Closed state: a subtle rounded backing so the control cluster reads as
     a single pill at the bottom of the board. */
  .controls-sidebar.closed {
    background: rgba(0, 0, 0, 0.1);
    padding: 10px 16px;
    border-radius: 20px;
  }
  /* Open state lifts out of the flow entirely and centers itself over the
     shell as a solid, viewport-capped panel. Out of flow, it can't push the
     board around. The huge-spread first shadow paints a full-viewport dim
     backdrop, so the game's score/hint text recedes behind it instead of
     poking out around the panel. */
  .controls-sidebar.open {
    position: fixed;
    inset: 0;
    margin: auto;
    width: min(480px, calc(100% - 32px));
    height: fit-content;
    max-height: calc(100vh - 32px);
    overflow-y: auto;
    padding: 12px;
    border-radius: 20px;
    background: var(--card, #ffffff42);
    box-shadow:
      0 0 0 100vmax rgba(0, 0, 0, 0.55),
      0 25px 50px -12px rgba(0, 0, 0, 0.45);
    transform-origin: center;
    animation: settings-panel-open 0.35s cubic-bezier(0.34, 1.56, 0.64, 1) both;
    /* Above the level bar and every overlay so nothing pokes through the
       panel or its dim backdrop while it is open. */
    z-index: 2000;
  }

  .controls-buttons {
    position: relative;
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

    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
  }

  .stop {
    background-image: url("./media/stop.png");
    background-size: contain;
    background-repeat: no-repeat;
    background-position: center center;
    width: 25px;
    height: 25px;
    border-radius: 5px;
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
  /* Hub link status, styled to match the sound button next to it. */
  .link-icon {
    width: 30px;
    height: 30px;
    flex: none;
    border-radius: 50%;
    background-color: white;
    background-size: 70%;
    background-repeat: no-repeat;
    background-position: center 60%;
  }
  .link-icon.on {
    background-image: url("./media/cone.png");
  }
  .link-icon.off {
    background-image: url("./media/discon.png");
  }
  .paused-overlay .paused-reason {
    font-size: 1.1rem;
    font-weight: 700;
    color: white;
    text-shadow: none;
    margin-top: 12px;
  }
  .sound-btn.on {
    background-image: url("./media/soundOn.jpg");
  }
  .sound-btn.off {
    background-image: url("./media/soundOff2.jpg");
  }
  .collapse-settings-btn {
    background: white(0, 0, 0, 0.94);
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
    position: relative;
    width: fit-content;
    height: 50px;
    display: flex;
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
  .start-btn {
    position: relative;
    height: 50px;
    display: flex;
    overflow: hidden;
    margin: 0 auto;
    justify-content: center;
    align-items: center;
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

    font-size: 18px;
  }
  .controls-column {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
  }
  .settings-btn:active,
  .start-btn:active {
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
    z-index: 9998;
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
    margin-bottom: 8px;
    font-size: 3rem;
    font-weight: 900;
    color: var(--primary);
  }
  .final-best {
    margin: 0 0 24px;
    font-size: 14px;
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--muted-foreground);
  }
  .final-best.new {
    color: #ffd900;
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

  @keyframes mole-whacked {
    0% {
      transform: translateY(-82%) scale(0.7);
      opacity: 1;
    }
    12% {
      transform: translateY(-72%) scale(0.8, 0.58);
    }
    26% {
      transform: translateY(-80%) scale(0.7);
    }
    55% {
      transform: translateY(-80%) scale(0.7);
      opacity: 1;
    }
    100% {
      transform: translateY(0%) scale(0.65);
      opacity: 0;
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

  @keyframes helmet-knockoff {
    0% {
      transform: translateX(-50%) translateY(0) rotate(0deg);
      opacity: 1;
    }

    15% {
      transform: translateX(-50%) translateY(0) rotate(-10deg);
    }

    35% {
      transform: translateX(-50%) translateY(-10px) rotate(15deg);
    }

    100% {
      transform: translateX(-50%) translateY(-100px) rotate(45deg);
      opacity: 0;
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

  /* Comic-book burst beside a whacked mole (POW!) or a hit bomb (BOOM!).
     Plays inside the existing 0.8 s hit effect, so it never changes game
     timing. Sits right of centre so the mole's face stays visible. System
     fonts, so it looks the same offline in the app. */
  .comic-burst {
    --burst-star: polygon(50% 0%, 61% 18%, 82% 8%, 78% 30%, 100% 35%, 83% 50%,
      100% 65%, 78% 70%, 82% 92%, 61% 82%, 50% 100%, 39% 82%, 18% 92%,
      22% 70%, 0% 65%, 17% 50%, 0% 35%, 22% 30%, 18% 8%, 39% 18%);
    position: absolute;
    top: -16%;
    left: 74%;
    width: 58%;
    aspect-ratio: 1;
    display: grid;
    place-items: center;
    pointer-events: none;
    z-index: 6;
    container-type: inline-size; /* lets the text scale with the burst */
    animation: comic-burst 0.75s cubic-bezier(0.34, 1.56, 0.64, 1) both;
  }
  .comic-burst::before,
  .comic-burst::after {
    content: "";
    position: absolute;
    clip-path: var(--burst-star);
  }
  .comic-burst::before {
    inset: 0;
    background: #1d1d1d; /* outline */
  }
  .comic-burst::after {
    inset: 7%;
    background: #ffd23f;
  }
  .comic-burst span {
    position: relative;
    z-index: 1;
    font-family: Impact, "Arial Black", "Helvetica Neue", sans-serif;
    font-weight: 900;
    font-size: 32cqw;
    letter-spacing: 0.02em;
    color: #e63946;
    -webkit-text-stroke: 0.06em #1d1d1d;
    text-shadow: 0.07em 0.07em 0 #1d1d1d;
    transform: rotate(-10deg);
  }
  .comic-burst.boom {
    top: -22%;
    left: 72%;
    width: 76%;
  }
  .comic-burst.boom::after {
    background: #ff8c1a;
  }
  .comic-burst.boom span {
    font-size: 23cqw;
    color: #ffe066;
  }
  /* The board frame clips anything above the top row, so its bursts sit
     lower right, beside the mole's body, clear of the eyes and the frame. */
  .comic-burst.top-row {
    top: 30%;
    left: 76%;
    width: 50%;
  }
  .comic-burst.boom.top-row {
    top: 22%;
    left: 74%;
    width: 62%;
  }

  @keyframes comic-burst {
    0% {
      transform: translateX(-50%) scale(0.2) rotate(-25deg);
      opacity: 0;
    }
    25% {
      transform: translateX(-50%) scale(1.15) rotate(-6deg);
      opacity: 1;
    }
    45% {
      transform: translateX(-50%) scale(1) rotate(-10deg);
    }
    80% {
      opacity: 1;
    }
    100% {
      transform: translateX(-50%) translateY(-10px) scale(0.95) rotate(-10deg);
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

  /* Sidebar is now a normal flex item, so its "shake" animations only
     need to scale/nudge it in place instead of re-deriving an absolute
     offset from the game shell's width. */
  @keyframes sidebar-shake {
    0%,
    100% {
      transform: scale(1);
    }
    20% {
      transform: scale(1.1);
    }
    40% {
      transform: scale(0.95);
    }
    60% {
      transform: scale(1.05);
    }
    80% {
      transform: scale(0.98);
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

  .paused-overlay {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.45);
    backdrop-filter: blur(8px);
    z-index: 1000;

    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;

    font-size: 5rem;
    font-weight: 900;
    color: var(--primary);
    text-shadow: 0 0 30px color-mix(in srgb, var(--primary) 50%, transparent);
  }

  .countdown-overlay {
    background: rgba(0, 0, 0, 0.45);
    backdrop-filter: blur(8px);
    z-index: 1000;
  }

  .countdown-number {
    font-size: 8rem;
    font-weight: 900;
    color: var(--primary);
    text-shadow: 0 0 30px color-mix(in srgb, var(--primary) 50%, transparent);
    animation: count-boom 1s cubic-bezier(0.175, 0.885, 0.32, 1.275) 4;
    z-index: 1001;
  }

  .countdown-number.go {
    color: #00dfd8;
    text-shadow: 0 0 40px rgba(0, 223, 216, 0.6);
    z-index: 1001;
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
    .shell-container {
      flex-direction: column;
      align-items: center;
      gap: 12px;
      padding: 16px;
    }
    /* Keep the same "hug the left of the board, vertically centered" feel as
       desktop (top/bottom/margin-block are inherited from the base rule). The
       board is narrower here, so the left anchor is clamped: it hugs the
       board's left edge where there's room (tablets / landscape) and pins to
       the left edge on very narrow phones instead of sliding off-screen. */
    /* Shrink the badge + bar with REAL dimensions (not transform) so the box
       actually gets smaller and stops bleeding into neighbouring elements.
       The narrower footprint also lets it keep hugging the board. */
    .shell-sidebar {
      right: auto;
      left: max(4px, calc(50% - 300px));
      width: 80px;
      flex: 0 0 auto;
      gap: 4px;
      z-index: 200;
      --sb-bar-width: 24px;
      --sb-bar-height: 190px;
    }
    .shell-sidebar .level-placeholder {
      width: 72px;
      height: 72px;
      background-size: 38px;
      font-size: 16px;
    }
    .game-shell {
      order: 2;
      flex: none;
      max-width: 480px;
      padding: 16px;
    }
    /* Shrink the game-over card as one proportional unit instead of letting
       its text wrap on smaller screens. */
    .overlay-card {
      transform: scale(0.9);
    }
    /* Buttons shrink too, via real padding/height/font so they reflow. */
    .start-btn,
    .settings-btn {
      height: 42px;
      padding: 10px 26px;
    }
    .start-btn span,
    .settings-btn span {
      font-size: 15px;
    }
    /* Full-width closed bar on small screens. */
    .controls-sidebar {
      width: 100%;
      max-width: 480px;
      margin: 0 auto;
    }
    .controls-sidebar.closed {
      width: 100%;
      align-items: center;

      border-radius: 20px;

      animation: settings-panel-close 0.25s ease-in both;
    }
    /* Open settings become a fixed bottom sheet pinned to the viewport and
       capped to its height with internal scroll. This stops the panel from
       extending the document past the shell (which previously exposed blank
       white page below when opened on a small/portrait screen). Explicitly
       release top/margin since the base rule pins them for its centered
       modal layout. */
    .controls-sidebar.open {
      position: fixed;
      inset: auto 0 0 0;
      margin: 0;
      width: 100%;
      max-width: 100%;
      max-height: 85vh;
      overflow-y: auto;
      border-radius: 20px 20px 0 0;
      /* Must stay above the level bar (z-index 200 on mobile) and every
         overlay, same as the desktop panel. */
      z-index: 2000;
    }
    .controls-buttons {
      flex-direction: row;
      flex-wrap: wrap;
      justify-content: center;
    }
  }

  @media (max-width: 480px) {
    .board {
      gap: 10px;
    }
    .board-wrap {
      margin-top: 24px;
      padding: 12px;
    }
    .stats {
      max-width: 100%;
    }
    .stat-value.score,
    .stat-value.time {
      font-size: 1.4rem;
    }
    .shell-sidebar {
      left: max(2px, calc(50% - 250px));
      width: 60px;
      --sb-bar-width: 20px;
      --sb-bar-height: 140px;
    }
    .shell-sidebar .level-placeholder {
      width: 54px;
      height: 54px;
      background-size: 28px;
      font-size: 13px;
    }
    .start-btn,
    .settings-btn {
      height: 36px;
      padding: 8px 20px;
    }
    .start-btn span,
    .settings-btn span {
      font-size: 13px;
    }
    .overlay-card {
      transform: scale(0.8);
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
    margin-top: 6px;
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
    left: 22%; /* left of centre: the comic burst sits on the right */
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
      transform: translateX(0) scale(1);
    }
    20% {
      transform: translateX(-10px) scale(0.95);
      filter: drop-shadow(0 0 10px rgba(255, 0, 0, 0.9));
    }
    40% {
      transform: translateX(10px) scale(0.95);
    }
    60% {
      transform: translateX(-5px) scale(0.98);
    }
    80% {
      transform: translateX(5px) scale(0.98);
    }
  }
`})),m=r((()=>{l();var e=class extends t{static properties={score:{type:Number},target:{type:Number}};static styles=s`
    .progress-container {
      background: rgba(0, 174, 255, 0.73);
      border: 2px solid rgba(0, 174, 255, 0.63);
      /* Real dimensions are driven by inherited vars (custom properties pierce
         the shadow DOM), so the parent can shrink the actual box on smaller
         screens instead of just visually scaling it. Defaults match the
         original 30x250 desktop size. */
      width: var(--sb-bar-width, 30px);
      height: var(--sb-bar-height, 250px);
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
  `;render(){let e=`${Math.min(1,this.score/this.target)*100}%`;return d`
      <div class="progress-container">
        <!-- Fills from bottom-to-top thanks to flex alignment -->
        <div class="progress-fill" style="height: ${e}"></div>
      </div>
    `}};customElements.define(`score-board`,e)}));function h(){return d`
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
  `}var g=n((()=>{l()})),_,v=n((()=>{_=class{constructor(){let e=window.AudioContext||window.webkitAudioContext;this.ctx=new e,this.buffers=new Map,this.activeSources=new Map,this.masterGain=this.ctx.createGain(),this.masterGain.connect(this.ctx.destination)}unlock(){this.ctx.state===`suspended`&&this.ctx.resume()}async loadSounds(e){let t=Object.entries(e);await Promise.all(t.map(async([e,t])=>{try{let n=await(await fetch(t)).arrayBuffer(),r=await this.ctx.decodeAudioData(n);this.buffers.set(e,r)}catch(t){console.error(`Failed to load sound: ${e}`,t)}}))}setVolume(e){this.unlock(),this.masterGain.gain.setValueAtTime(e,this.ctx.currentTime)}async play(e,t=1){this.ctx.state===`suspended`&&await this.ctx.resume();let n=this.buffers.get(e);if(!n)return;this.activeSources.has(e)&&this.stop(e);let r=this.ctx.createBufferSource(),i=this.ctx.createGain();r.buffer=n,i.gain.setValueAtTime(t,this.ctx.currentTime),r.connect(i),i.connect(this.masterGain),this.activeSources.set(e,r),r.onended=()=>{this.activeSources.delete(e)},r.start(0)}stop(e){let t=this.activeSources.get(e);if(t){try{t.stop(),t.disconnect()}catch{}this.activeSources.delete(e)}}isPlaying(e){return this.activeSources.has(e)}}})),y=r((()=>{l(),p(),m(),g(),i(),v();var n=30,r=90,s=9,u=10,y=20,b=2e3,x=Array.from({length:s},(e,t)=>t),S=[4,1,3,5,7,0,2,6,8],C=[5,6,7,8,9],w=[2,2,3,3,4];function T(e){return Math.min(Math.max(e,1),C.length)-1}function E(e){return S.slice(0,C[T(e)])}function D(e){return w[T(e)]}var O=[{streak:15,mult:20},{streak:8,mult:15},{streak:4,mult:6},{streak:3,mult:3},{streak:2,mult:2},{streak:0,mult:1}];function k(e){return O.find(t=>e>=t.streak).mult}function A(e){return e<=1?0:.05+.15000000000000002*Math.min(1,Math.max(0,(e-2)/3))**1.5}function j(e){let t=Math.max(0,Math.ceil(e)),n=Math.floor(t/60),r=t%60;return`${n}:${String(r).padStart(2,`0`)}`}function M(e){return e.toLocaleString()}var N=class extends t{static properties={level:{type:Number,state:!0},score:{type:Number,state:!0},highScore:{type:Number,state:!0},newBest:{type:Boolean,state:!0},level_targets:{type:[Number],state:!0},molesWhacked:{type:Number,state:!0},whackedTotal:{type:Number,state:!0},timeLeft:{type:Number,state:!0},mode2D:{type:Boolean,state:!1},playing:{type:Boolean,state:!0},pausedGame:{type:Boolean,state:!0},nextLevel:{type:Boolean,state:!0},gameOver:{type:Boolean,state:!0},activeHoles:{type:Object,state:!0},bombHoles:{type:Object,state:!0},helmetHoles:{type:Object,state:!0},helmetHitHoles:{type:Object,state:!0},hitEffects:{type:Object,state:!0},countdownVal:{type:Number,state:!0},streak:{type:Number,state:!0},won:{type:Boolean,state:!0},deadzoneAlert:{type:Boolean,state:!0},progressPenalty:{type:Boolean,state:!0},isSettingsOpen:{type:Boolean,state:!0},isMuted:{type:Boolean,state:!0},hubConnected:{type:Boolean,state:!0}};constructor(){super(),this.level=1,this.score=0,this.highScore=this.getHighScore(),this.newBest=!1,this.level_targets=[10,15,25,35,45],this.molesWhacked=0,this.whackedTotal=0,this.timeLeft=r,this.mode2D=!1,this.playing=!1,this.pausedGame=!1,this.nextLevel=!1,this.gameOver=!1,this.activeHoles=new Set,this.bombHoles=new Set,this.helmetHoles=new Set,this.helmetHitHoles=new Set,this.hitEffects={},this._hitPoints={},this.countdownVal=-1,this.deadzoneAlert=!1,this.isSettingsOpen=!1,this.isMuted=!1,this.hubConnected=!1,this._lastHubMsgAt=0,this._linkWatchdog=null,this.progressPenalty=!1,this._penaltyTimeout=null,this._tickInterval=null,this._spawnTimeout=null,this._hideTimeouts=new Set,this._hitTimeouts=new Set,this._moleTimers=new Map,this._hammerOuter=null,this._hammerIcon=null,this._onPointerMove=e=>this._updateHammerPosition(e),this._player=a(),this._hammerTarget=null,this._hammerPos=null,this._hammerRaf=null,this._sensorHammerOn=!1,this.sounds=new _,this.sounds.loadSounds({escape:`./fx/escape.wav`,explode:`./fx/explode.wav`,hit:`./fx/hit.wav`,levelup:`./fx/level_up.wav`,pop:`./fx/pop.wav`,countdown:`./fx/countdown.wav`,go:`./fx/GO_2.wav`,alarm:`./fx/alarm.wav`,helmet:`./fx/piratehat.wav`})}static styles=f;firstUpdated(){this._hammerOuter=this.renderRoot.getElementById(`hammer`),this._hammerIcon=this.renderRoot.getElementById(`hammer-icon`),this._hammerIcon?.addEventListener(`animationend`,()=>{this._hammerIcon.classList.remove(`swing`)})}_getLevelProgress(e){let t=this.level_targets.length;return Math.min(1,Math.max(0,(e-1)/(t-1)))}connectedCallback(){super.connectedCallback(),this._initWebSocket(),this._startLinkWatchdog();let e=()=>{this.sounds.unlock(),window.removeEventListener(`pointerdown`,e),window.removeEventListener(`keydown`,e)};window.addEventListener(`pointerdown`,e),window.addEventListener(`keydown`,e)}_initWebSocket(){this._ws=new WebSocket(`ws://192.168.4.1:8080`),this._ws.onopen=()=>{console.log(`🎮 Connected to local Whack-A-Mole ESP32 Server!`),this._lastHubMsgAt=performance.now()},this._ws.onmessage=e=>{this._lastHubMsgAt=performance.now(),this.hubConnected||this._setHubConnected(!0);try{let t=JSON.parse(e.data);if(t.deadzone!==void 0&&(this.deadzoneAlert=!!t.deadzone),c(this._player,t),(t.lock!==void 0||t.col!==void 0&&t.dist!==void 0)&&this._updateHammerTarget(),t.col!==void 0&&t.row>=1){let e=(t.row-1)*3+t.col;console.log(`⚡ ESP32 Sensor Hit! Col: ${t.col}, Row: ${t.row} -> Hole Index: ${e}`),this._moveHammerToHole(e),this.whack(e)}}catch(e){console.error(`Failed to parse WebSocket message:`,e)}},this._ws.onclose=()=>{console.warn(`WebSocket disconnected. Retrying in 3 seconds...`),this._setHubConnected(!1),setTimeout(()=>this._initWebSocket(),3e3)}}_startLinkWatchdog(){clearInterval(this._linkWatchdog),this._linkWatchdog=setInterval(()=>{if(this._expireHammer(),this._ws?.readyState!==WebSocket.OPEN||performance.now()-this._lastHubMsgAt<b)return;console.warn(`Hub silent for 2 s - treating link as lost, reconnecting...`),this._setHubConnected(!1);let e=this._ws;e.onopen=e.onmessage=e.onclose=null,e.close(),this._initWebSocket()},500)}_setHubConnected(t){this.hubConnected!==t&&(this.hubConnected=t,console.log(`[link] hub ${t?`connected`:`lost`} at t=${performance.now().toFixed(0)}ms`),t||(this.deadzoneAlert=!1,e(this._player),this.playing&&!this.pausedGame&&!this.gameOver&&this.pauseGame()))}disconnectedCallback(){super.disconnectedCallback(),this._clearAllTimers(),clearInterval(this._linkWatchdog),this._hammerRaf&&cancelAnimationFrame(this._hammerRaf),this._ws&&this._ws.close()}_updateHammerTarget(){if(!this.playing||this.pausedGame||this.gameOver)return;let e=o(this._player);if(!e)return;let t=this._hammerTargetFor(e.lane,e.dist);t&&(this._hammerTarget=t,this._sensorHammerOn=!0,this._hammerRaf||=requestAnimationFrame(()=>this._hammerFollow()))}_hammerTargetFor(e,t){let n=this.renderRoot.querySelectorAll(`.hole`);if(n.length<9)return null;let r=e=>{let t=n[e].getBoundingClientRect();return t.width>0&&t.height>0?{x:t.left+t.width/2,y:t.top+t.height/2}:null},i=r(e),a=r(3+e),o=r(6+e);if(!i||!a||!o)return null;let s=Math.min(Math.max(t,80),165),c=(e,t,n)=>({x:e.x+(t.x-e.x)*n,y:e.y+(t.y-e.y)*n});return s<=120?c(i,a,(s-80)/40):c(a,o,(s-120)/45)}_hammerFollow(){if(this._hammerRaf=null,!this._hammerTarget||!this._hammerOuter)return;this._hammerPos||={...this._hammerTarget};let e=this._hammerTarget.x-this._hammerPos.x,t=this._hammerTarget.y-this._hammerPos.y;this._hammerPos.x+=e*.25,this._hammerPos.y+=t*.25,this._hammerOuter.style.transform=`translate3d(${this._hammerPos.x}px, ${this._hammerPos.y}px, 0)`,this._showHammer(),(Math.abs(e)>.5||Math.abs(t)>.5)&&(this._hammerRaf=requestAnimationFrame(()=>this._hammerFollow()))}_expireHammer(){this._sensorHammerOn&&(o(this._player)||(this._sensorHammerOn=!1,this._hammerTarget=null,this._hideHammer()))}_updateHammerPosition(e){this._hammerOuter&&(this._hammerOuter.style.transform=`translate3d(${e.clientX+20}px, ${e.clientY+40}px, 0)`)}_showHammer(){this._hammerIcon?.classList.add(`visible`)}_hideHammer(){this._hammerIcon?.classList.remove(`visible`)}_swingHammer(){this._hammerIcon&&this.playing&&(this._hammerIcon.classList.remove(`swing`),this._hammerIcon.offsetWidth,this._hammerIcon.classList.add(`swing`))}_clearAllTimers(){clearInterval(this._tickInterval),clearTimeout(this._spawnTimeout),this._hideTimeouts.forEach(e=>clearTimeout(e)),this._hitTimeouts.forEach(e=>clearTimeout(e)),this._hideTimeouts.clear(),this._hitTimeouts.clear(),this._moleTimers.clear(),(this.renderRoot?.querySelector(`.board`))?.classList.remove(`shake`),clearTimeout(this._penaltyTimeout),this.progressPenalty=!1,this.countdownVal=-1}startGame(){this._clearAllTimers(),this.score=0,this.level=1,this.streak=0,this.molesWhacked=0,this.whackedTotal=0,this.timeLeft=r,this.activeHoles=new Set,this.hitEffects={},this.bombHoles=new Set,this.helmetHoles=new Set,this.helmetHitHoles=new Set,this.gameOver=!1,this.won=!1,this.playing=!0,this._tickInterval=setInterval(()=>this._tick(),1e3),this._spawnTimeout=setTimeout(()=>this._spawnMole(),400),this.sounds.unlock(),this.highScore=this.getHighScore(),this.newBest=!1}pauseGame(){if(this.pausedGame=!this.pausedGame,this.countdownVal>=0)clearInterval(this._tickInterval),this.pausedGame||(this._tickInterval=setInterval(()=>this._countdownTick(),1e3));else if(!this.pausedGame){clearTimeout(this._spawnTimeout);let e=this.getSpawnDelay(this.level);this._spawnTimeout=setTimeout(()=>this._spawnMole(),e)}}_switchMode(){this.mode2D=!this.mode2D,this.dispatchEvent(new CustomEvent(`toggle-change`,{detail:{checked:this.mode2D},bubbles:!0,composed:!0}))}menu(){this._clearAllTimers(),this.score=0,this.gameOver=!1,this.playing=!1,this.won=!1,this.level=1,this.streak=0,this.activeHoles=new Set,this.bombHoles=new Set,this.helmetHoles=new Set,this.helmetHitHoles=new Set,this.hitEffects={},this.molesWhacked=0,this.whackedTotal=0,this.pausedGame=!1}_countdownTick(){this.countdownVal>0?(--this.countdownVal,this.countdownVal===0?this.sounds.play(`go`,.8):this.sounds.play(`countdown`)):(clearInterval(this._tickInterval),this.countdownVal=-1,this._tickInterval=setInterval(()=>this._tick(),1e3),this._spawnTimeout=setTimeout(()=>this._spawnMole(),400))}_tick(){if(this.pausedGame)return;let e=this.timeLeft-1;e<=0?(this.timeLeft=0,this._endGame()):this.timeLeft=e}_endGame(){this.playing=!1,this.activeHoles=new Set,this.bombHoles=new Set,this.hitEffects={},this.gameOver=!0,this.pausedGame=!1,this.streak=0,this._clearAllTimers(),this.saveScore(this.score)}_winGame(){this.playing=!1,this.activeHoles=new Set,this.bombHoles=new Set,this.hitEffects={},this.won=!0,this.gameOver=!0,this.pausedGame=!1,this.streak=0,this._clearAllTimers(),this.saveScore(this.score)}_spawnMole(){if(!this.playing||this.nextLevel||this.pausedGame)return;if(this.activeHoles.size<D(this.level)){let e=E(this.level).filter(e=>!this.activeHoles.has(e)&&!this.hitEffects[e]);if(e.length>0){let t=e[Math.floor(Math.random()*e.length)],n=new Set(this.activeHoles);if(n.add(t),this.activeHoles=n,Math.random()<A(this.level)){let e=new Set(this.bombHoles);e.add(t),this.bombHoles=e}else if(this.level>=2&&Math.random()<.2){let e=new Set(this.helmetHoles);e.add(t),this.helmetHoles=e}this._scheduleHide(t),this.sounds.play(`pop`)}}let e=this.getSpawnDelay(this.level);this._spawnTimeout=setTimeout(()=>this._spawnMole(),e)}_scheduleHide(e){let t=setTimeout(()=>{if(this._hideTimeouts.delete(t),this._moleTimers.get(e)!==t)return;if(this._moleTimers.delete(e),this.pausedGame){this._scheduleHide(e);return}if(!this.playing||this.nextLevel||!this.activeHoles.has(e))return;let n=new Set(this.activeHoles);if(n.delete(e),this.activeHoles=n,this.bombHoles.has(e)){let t=new Set(this.bombHoles);t.delete(e),this.bombHoles=t}else this._escapingHoles=this._escapingHoles||new Set,this._escapingHoles.add(e),this.streak=0,this.sounds.play(`escape`),setTimeout(()=>this._escapingHoles?.delete(e),400)},this.getHideDelay(this.level));this._moleTimers.set(e,t),this._hideTimeouts.add(t)}_screenShake(){let e=this.renderRoot.querySelector(`.board`);e&&(e.classList.remove(`shake`),e.offsetWidth,e.classList.add(`shake`),e.addEventListener(`animationend`,()=>{e.classList.remove(`shake`)},{once:!0}))}_shakeSidebar(){let e=this.renderRoot.querySelector(`.shell-sidebar`);e&&(e.classList.remove(`shake-penalty`),e.offsetWidth,e.classList.add(`shake-penalty`),e.addEventListener(`animationend`,()=>e.classList.remove(`shake-penalty`),{once:!0}))}whack(e){if(this._reachedMax()&&this._winGame(),!this.playing||!this.activeHoles.has(e)||this.nextLevel||this.countdownVal>=0||this.pausedGame)return;let t=this.bombHoles.has(e),n=this.helmetHoles.has(e);this._moleTimers.delete(e);let r=this.renderRoot.querySelectorAll(`.hole`)[e];if(r&&this._hammerOuter){let e=r.getBoundingClientRect();if(e.width>0&&e.height>0){let t=e.left+e.width/2,n=e.top+e.height/2;this._hammerOuter.style.transform=`translate3d(${t}px, ${n}px, 0)`,this._hammerPos={x:t,y:n},this._showHammer()}}if(this._swingHammer(),t){let t=new Set(this.activeHoles);t.delete(e),this.activeHoles=t,this.score=Math.max(0,this.score-y),this.molesWhacked=Math.max(0,this.molesWhacked-2),this.streak=0,this._screenShake(),this._shakeSidebar(),this.sounds.play(`explode`),this.progressPenalty=!1,clearTimeout(this._penaltyTimeout),this.updateComplete.then(()=>{this.progressPenalty=!0,this._penaltyTimeout=setTimeout(()=>{this.progressPenalty=!1},600)}),this.hitEffects={...this.hitEffects,[e]:{time:Date.now(),isBomb:!0}};let n=setTimeout(()=>{this._hitTimeouts.delete(n);let t=new Set(this.bombHoles);t.delete(e),this.bombHoles=t;let r={...this.hitEffects};delete r[e],this.hitEffects=r},800);this._hitTimeouts.add(n);return}if(n){let t=new Set(this.helmetHoles);t.delete(e),this.helmetHoles=t;let n=new Set(this.helmetHitHoles);n.add(e),this.helmetHitHoles=n,this.sounds.play(`helmet`);let r=setTimeout(()=>{this.helmetHitHoles=new Set([...this.helmetHitHoles].filter(t=>t!==e))},450);this._hitTimeouts.add(r);return}this.sounds.play(`hit`);let i=new Set(this.activeHoles);i.delete(e),this.activeHoles=i,this.streak+=1,this.molesWhacked+=1,this.whackedTotal+=1;let a=u*k(this.streak);this.score+=a,this._hitPoints[e]=a,this.updateComplete.then(()=>this._pulseCombo()),this.hitEffects={...this.hitEffects,[e]:Date.now(),points:a},this.level<=this.level_targets.length&&this.molesWhacked>=this.level_targets[this.level-1]&&(this.nextLevel=!0);let o=setTimeout(()=>{this._hitTimeouts.delete(o);let t={...this.hitEffects};delete t[e],this.hitEffects=t,delete this._hitPoints[e]},800);this._hitTimeouts.add(o)}_moveHammerToHole(e){let t=this.renderRoot.querySelectorAll(`.hole`)[e];if(t&&this._hammerOuter){let e=t.getBoundingClientRect();if(e.width>0&&e.height>0){let t=e.left+e.width/2,n=e.top+e.height/2;this._hammerOuter.style.transform=`translate3d(${t}px, ${n}px, 0)`,this._hammerPos={x:t,y:n},this._showHammer()}}}_reachedMax(){return this.level>this.level_targets.length}_pulseCombo(){let e=this.renderRoot.querySelector(`.combo-badge`);e&&(e.classList.remove(`combo-pop`),e.offsetWidth,e.classList.add(`combo-pop`))}loadBar(){if(this.playing||(this._clearAllTimers(),this.nextLevel=!1),this.nextLevel){if(this.levelUp(),this.nextLevel=!1,this.gameOver)return this.loadBar();clearInterval(this._tickInterval),clearTimeout(this._spawnTimeout),this.activeHoles=new Set,this.countdownVal=3,this.sounds.play(`countdown`),this._tickInterval=setInterval(()=>{this._countdownTick()},1e3)}return d`<div class="shell-sidebar">
      <div class="level-placeholder">${this.level}</div>
      <score-board
        .score=${this.molesWhacked}
        .target=${this.level_targets[this.level-1]}
      ></score-board>
    </div>`}getSpawnDelay(e){let t;t=e===1?0:e===2?.25:.25+.75*((e-2)/(this.level_targets.length-2));let n=1e3-600*t,r=400-200*t;return Math.random()*r+n}animateLoadBar(){let e=this.renderRoot.querySelector(`.shell-sidebar`);e&&(e.classList.remove(`level-up-flash`),e.offsetWidth,e.classList.add(`level-up-flash`),setTimeout(()=>{e.classList.remove(`level-up-flash`)},1200))}levelUp(){this.level+=1,this.molesWhacked=0,this.sounds.play(`levelup`),this._reachedMax()?this._winGame():(this.animateLoadBar(),this.timeLeft=n+4*this.level)}getHideDelay(e){let t=this._getLevelProgress(e)**1.5,n=3600-2400*t,r=600-300*t;return Math.random()*r+n}_dead_zone(){if(this.playing&&this.deadzoneAlert)return!this.playing&&this.gameOver||this.won?void 0:(this.sounds.isPlaying(`alarm`)||this.sounds.play(`alarm`,.5),d`
        <div class="deadzone-alarm">
          <div class="deadzone-icon"></div>
          <span class="deadzone-text">TOO CLOSE! STEP BACK!!</span>
        </div>
      `);this.sounds.isPlaying(`alarm`)&&this.sounds.stop(`alarm`)}_toggleSettingsView(){this.isSettingsOpen=!this.isSettingsOpen}_toggleSound(){this.isMuted=!this.isMuted,this.sounds.setVolume(+!this.isMuted)}_controlsSideBar(){return d`<div
      class="controls-sidebar ${this.isSettingsOpen?`open`:`closed`}"
      @mouseenter=${()=>this._hideHammer()}
      @mouseleave=${()=>this._showHammer()}
    >
      ${this.isSettingsOpen?d`<button
            class="collapse-settings-btn"
            @click=${()=>this._toggleSettingsView()}
          ></button>`:``}
      ${this.isSettingsOpen?d`<div class="side-pane-view"><sensor-map></sensor-map></div>`:``}
      <div class="controls-buttons">
        <div class="controls-column">
          ${!this.playing&&!this.gameOver?d`
                <button class="start-btn" @click=${()=>this.startGame()}>
                  <span>Play!</span>
                </button>
              `:``}
          ${this.playing&&!this.gameOver?d`
                <button class="settings-btn" @click=${()=>this.pauseGame()}>
                  <span class="${this.pausedGame?`play`:`pause`}"></span>
                </button>
                <button class="settings-btn" @click=${()=>this.menu()}>
                  <span class="stop"></span>
                </button>
              `:``}
        </div>

        <div class="game-controls">
          ${this.isSettingsOpen?``:d`<button
                class="settings-sidebar-btn"
                @click=${()=>this._toggleSettingsView()}
              ></button>`}
          <span
            class="link-icon ${this.hubConnected?`on`:`off`}"
            role="img"
            aria-label=${this.hubConnected?`Sensor hub connected`:`Sensor hub disconnected`}
            title=${this.hubConnected?`Sensor hub connected`:`Sensor hub disconnected`}
          ></span>
          <button
            class="sound-btn ${this.isMuted?`off`:`on`}"
            @click=${()=>this._toggleSound()}
          ></button>
        </div>
      </div>
    </div>`}_footer(){return d`${this.playing?d`
          <div class="hint">
            <div class="dot pulse"></div>
            <p>Whack the moles before they hide!</p>
            <div class="dot pulse"></div>
          </div>
        `:!this.playing&&!this.gameOver?d`
            <div class="hint">
              <div class="dot faded"></div>
              <p>The friendliest moles in the neighborhood.</p>
              <div class="dot faded"></div>
            </div>
          `:``}`}timeUrgentTick(e){e.target===e.currentTarget&&this.timeLeft<=10&&!this.pausedGame&&this.playing&&this.sounds.play(`countdown`,.5)}render(){return d`
      <div
        class="shell-container"
        @pointermove=${this._onPointerMove}
        @pointerenter=${()=>this._showHammer()}
        @pointerleave=${()=>this._hideHammer()}
      >
        ${this.pausedGame?d`<div class="paused-overlay">
              <div>Paused</div>
              ${this.hubConnected?``:d`<div class="paused-reason">
                    Sensor hub disconnected - reconnecting...
                  </div>`}
            </div>`:``}
        ${this.playing?this.loadBar():``}

        <div class="game-shell">
          ${this._dead_zone()}
          ${this.playing?d`
                <header class="stats">
                  <div class="stat-block left">
                    <span class="stat-label"
                      >Score
                      <span
                        class="best ${this.score>this.highScore?`beaten`:``}"
                        >· Best
                        ${M(Math.max(this.score,this.highScore))}</span
                      ></span
                    >
                    <div class="score-stats">
                      <div class="stat-value score">
                        ${M(this.score)}
                      </div>
                      ${this.streak>=2?d`<div
                            class="combo-badge ${this.streak<4?`cool`:this.streak<8?`warm`:`hot`}"
                          >
                            ×${k(this.streak)} COMBO
                          </div>`:``}
                    </div>
                    <div class="mole-progress">
                      <span
                        class="moles-left ${this.progressPenalty?`penalty-flash`:``}"
                        >${this.level_targets[this.level-1]-this.molesWhacked}</span
                      >
                      to go!
                    </div>
                  </div>
                  <div class="stat-block right">
                    <span class="stat-label">Time Left</span>

                    <div
                      class=${(this.timeLeft<=5?`stat-value time time-critical`:this.timeLeft<=10?`stat-value time time-warning`:`stat-value time`)+(this.pausedGame?` paused`:``)}
                      @animationstart=${this.timeUrgentTick}
                      @animationiteration=${this.timeUrgentTick}
                    >
                      ${j(this.timeLeft)}
                    </div>
                  </div>
                </header>
              `:d``}

          <main class="board-wrap">
            <div class="board">
              ${x.map(e=>this._renderHole(e))}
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

          ${h()} ${this._footer()}
          ${this.gameOver?d`
                <div class="overlay">
                  <div class="overlay-card">
                    <h2>${this.won?`You Win!`:`Great Harvest!`}</h2>
                    <p class="subtitle">
                      ${this.won?`You cleared all ${this.level_targets.length} levels! Final tally:`:d`You bashed ${this.whackedTotal} moles back into
                          their cozy tunnels.`}
                    </p>
                    <div class="final-score">${M(this.score)}</div>
                    <p class="final-best ${this.newBest?`new`:``}">
                      ${this.newBest?`New best!`:`Best: ${M(this.highScore)}`}
                    </p>
                    <button class="play-again" @click=${()=>this.startGame()}>
                      Play Again
                    </button>
                    <div class="dot faded"></div>
                    <button class="play-again" @click=${()=>this.menu()}>
                      Menu
                    </button>
                  </div>
                </div>
              `:``}
          ${this.countdownVal>=0&&!this.pausedGame?d`
                <div class="overlay countdown-overlay">
                  <div
                    class="countdown-number ${this.countdownVal===0?`go`:``}"
                  >
                    ${this.countdownVal===0?`GO!`:this.countdownVal}
                  </div>
                </div>
              `:``}

          <div class="bg-blobs">
            <div class="bg-blob-1"></div>
            <div class="bg-blob-2"></div>
          </div>
        </div>
        ${this._controlsSideBar()}
      </div>
    `}getHighScore(){return Number(localStorage.getItem(`previous_highscore`))||0}saveScore(e){this.newBest=e>0&&e>this.getHighScore(),this.newBest&&(localStorage.setItem(`previous_highscore`,String(e)),this.highScore=e)}_renderHole(e){let t=this.activeHoles.has(e),n=this.bombHoles.has(e),r=this.helmetHoles.has(e),i=this.helmetHitHoles.has(e),a=r||i,o=this.hitEffects[e],s=!!this.hitEffects[e],c=s&&o.isBomb,l=this._escapingHoles?.has(e),f=`mole${t&&!n?` up`:``}${s&&!c?` hit`:``}${l?` escaping`:``}`,p=this.playing&&!E(this.level).includes(e);return d`
      <button
        class="hole${p?` locked`:``}"
        ?disabled=${!t}
        aria-label=${t?`Whack the mole`:`Empty hole`}
        @click=${()=>this.whack(e)}
        @mouseenter=${()=>{this.mode2D||this.whack(e)}}
      >
        <div class="hole-inner">
          ${n?d`
                <div class="bomb">
                  <img src="./media/bomb.png" alt="Bomb" />
                </div>
              `:``}

          <div class=${f}>
            ${a?d`
                  <img
                    class="helmet ${i?`helmet-hit`:``}"
                    src="./media/pirate.png"
                    alt="Pirate Helmet"
                  />
                `:``}
            <div class="eyes"><span></span><span></span></div>
            <div class="nose"></div>
          </div>

          ${s&&!c?d`
                <div class="dust">
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                  <span class="speck"></span>
                </div>
                <div class="score-float">
                  +${this._hitPoints[e]||u}
                </div>
                <div class="comic-burst pow${e<3?` top-row`:``}">
                  <span>POW!</span>
                </div>
              `:``}
          ${c?d`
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
                <div class="comic-burst boom${e<3?` top-row`:``}">
                  <span>BOOM!</span>
                </div>
              `:``}
        </div>
      </button>
    `}};customElements.define(`canvas-frame`,N)})),b=r((()=>{l(),y(),u();var e=class extends t{static properties={activeTab:{type:String,state:!0}};static styles=s`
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
  `;constructor(){super(),this.activeTab=`game`}render(){return d`
      <!--
      <div class="tab-bar">
        <button
          class="${this.activeTab===`game`?`active`:``}"
          @click=${()=>this.activeTab=`game`}
        >
          Game
        </button>
        <button
          class="${this.activeTab===`sensors`?`active`:``}"
          @click=${()=>this.activeTab=`sensors`}
        >
          Sensor Map
        </button>
      </div>
      -->

      ${this.activeTab===`game`?d`<canvas-frame></canvas-frame>`:d`<sensor-map></sensor-map>`}
    `}};customElements.define(`main-game`,e)}));r((()=>{b()}))();