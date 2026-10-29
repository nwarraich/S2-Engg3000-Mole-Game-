// ONE shared definition of "where the player is", used by BOTH the Sensor Map
// (sensor-map.js) and the game page's hammer (canvas.js). Each page opens its
// own WebSocket, so to stay exactly in sync they must run the same logic on the
// same messages - this file is that logic.
//
// Inputs (from the Hub's WebSocket):
//   {"lock":N,"row":R}   which lane the firmware's lane-lock is on (-1 = none) and the
//                        row (1-3) the GAME is currently using for that lane (0 = none yet)
//   {"col":C,"dist":D}   each lane's live distance stream
//
// Output of resolvePlayer(): { lane, row, dist, deadzone } or null if nobody is locked.
//   - lane: the locked lane (never "whichever is closest" - that is what made the map
//     and the game disagree)
//   - row:  the zone the game is using (so the dot/hammer can never sit in a different
//     zone from the hole that is actually being whacked)
//   - dist: the sensed distance, smoothed, and kept inside that row's zone

export const MAX_CM = 190; // beyond this = not the player (same cut-off the map always used)
const ZONES = { 1: [60, 100], 2: [100, 140], 3: [140, MAX_CM] };
const HOLD_MS = 1500; // keep the last good reading through short dropouts (matches the firmware's lane-leave time)
const ROW_FRESH_MS = 1500; // how long a row from the firmware is trusted

export function createPlayerState() {
  return { lock: null, row: 0, rowAt: 0, good: {} };
}

export function resetPlayerState(st) {
  st.lock = null;
  st.row = 0;
  st.rowAt = 0;
  st.good = {};
}

// Call with EVERY parsed WebSocket message.
export function feedPlayerState(st, data, now = Date.now()) {
  if (data.lock !== undefined) {
    st.lock = data.lock;
    st.row = data.row || 0;
    st.rowAt = now;
    return;
  }
  if (data.col !== undefined && data.dist !== undefined && data.dist < MAX_CM) {
    const prev = st.good[data.col];
    // light smoothing so +/-1-2 cm sensor jitter doesn't shake the dot or hammer
    const value =
      prev && now - prev.ts < 600 ? prev.value + 0.4 * (data.dist - prev.value) : data.dist;
    st.good[data.col] = { value, ts: now };
  }
}

export function zoneOf(d) {
  if (d < 60) return 0; // dead-zone
  if (d < 100) return 1;
  if (d < 140) return 2;
  if (d < MAX_CM) return 3;
  return 0;
}

export function resolvePlayer(st, now = Date.now()) {
  const fresh = (c) => {
    const e = st.good[c];
    return e && now - e.ts <= HOLD_MS ? e : null;
  };

  let lane = null;
  if (st.lock !== null) {
    if (st.lock < 0) return null; // firmware says nobody holds the lock: nobody to show
    lane = st.lock;
  } else {
    // Firmware too old to report its lock: fall back to the closest fresh lane.
    for (const c of [0, 1, 2]) {
      const e = fresh(c);
      if (e && (lane === null || e.value < fresh(lane).value)) lane = c;
    }
  }
  if (lane === null) return null;

  const e = fresh(lane);
  if (!e) return null;

  let dist = e.value;
  const rowFromFw = st.lock !== null && st.row >= 1 && st.row <= 3 && now - st.rowAt <= ROW_FRESH_MS;
  const row = rowFromFw ? st.row : zoneOf(dist);
  if (row >= 1) {
    const [lo, hi] = ZONES[row];
    dist = Math.min(Math.max(dist, lo), hi - 0.01); // keep the sensed point inside the game's zone
  }
  return { lane, row, dist, deadzone: e.value < 60 };
}