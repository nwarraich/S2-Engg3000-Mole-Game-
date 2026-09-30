#!/usr/bin/env python3
"""
Software simulation of the firmware logic in LaneArbiter.h and
PlayerDetector.h (row hysteresis), plus Monte-Carlo models of sensor noise,
loop() timing jitter, and UDP packet loss, used to produce SIMULATED
(not hardware-measured) numbers for test-cases-and-numerical-data.md.

Every function here is a direct, line-for-line port of the real firmware
logic (same constants, same state machine), driven by synthetic noisy
input instead of a real sensor. The noise models themselves are stated
assumptions (documented at each call site), not measurements - real
hardware trials (Part B of the doc) are still what should replace these
numbers once available.

Deterministic: fixed random seed so results are reproducible exactly.
"""
import random
import statistics

random.seed(42)

# ---- Firmware constants (mirrored exactly from the .h files) -------------
DEPTH_MIN_CM = 60.0
DEPTH_MAX_CM = 200.0
NO_ECHO_CM = 999.0
ACQUIRE_HIT_COUNT = 2
RELEASE_MISS_COUNT = 3
LOCK_TIMEOUT_MS = 400
HYSTERESIS_CM = 8.0
SLOT_DURATION_MS = 25
NUM_LANES = 3
LANE_CYCLE_MS = SLOT_DURATION_MS * NUM_LANES  # 75ms
SPEED_OF_SOUND_CM_PER_US_ASSUMED = 0.0343


class LaneArbiter:
    """Direct port of LaneArbiter.h"""
    def __init__(self):
        self.active_lane = -1
        self.last_seen = [0, 0, 0]
        self.miss_streak = 0
        self.hit_streak = [0, 0, 0]

    def note_lane_distance(self, col, dist_cm, now_ms):
        self.last_seen[col] = now_ms
        detecting = dist_cm < NO_ECHO_CM and DEPTH_MIN_CM <= dist_cm <= DEPTH_MAX_CM

        if self.active_lane == -1:
            if not detecting:
                self.hit_streak[col] = 0
                return
            self.hit_streak[col] += 1
            if self.hit_streak[col] >= ACQUIRE_HIT_COUNT:
                self.active_lane = col
                self.miss_streak = 0
                self.hit_streak = [0, 0, 0]
        elif self.active_lane != col:
            return
        elif not detecting:
            self.miss_streak += 1
            if self.miss_streak >= RELEASE_MISS_COUNT:
                self.active_lane = -1
                self.miss_streak = 0
        else:
            self.miss_streak = 0

    def tick(self, now_ms):
        if self.active_lane == -1:
            return
        if now_ms - self.last_seen[self.active_lane] > LOCK_TIMEOUT_MS:
            self.active_lane = -1


def get_row_from_distance(d, last_row):
    """Direct port of PlayerDetector::getRowFromDistance (hysteresis logic)."""
    if d < 0:
        return -2, -2
    if d < 60.0:
        return -1, -1
    if d < 100.0:
        row_raw = 1
    elif d < 140.0:
        row_raw = 2
    elif d < 200.0:
        row_raw = 3
    else:
        row_raw = 0

    row = row_raw
    if last_row >= 1 and row_raw >= 1 and abs(row_raw - last_row) == 1:
        lower_row = min(last_row, row_raw)
        boundary = 100.0 if lower_row == 1 else 140.0
        if abs(d - boundary) < HYSTERESIS_CM:
            row = last_row
    return row, row


def get_row_naive(d):
    """Week-6 behaviour: no hysteresis, hard cutoffs only."""
    if d < 0:
        return -2
    if d < 60.0:
        return -1
    if d < 100.0:
        return 1
    if d < 140.0:
        return 2
    if d < 190.0:
        return 3
    return 0


# ---- TC-01: lane-lock stability, stationary player, 60s ------------------
def sim_tc01(trial_seconds=60, true_dist_cm=100.0, noise_std_cm=1.5,
             dropout_prob=0.05):
    n_samples = int(trial_seconds * 1000 / LANE_CYCLE_MS)
    arb = LaneArbiter()
    reassignments_away = 0
    t = 0
    prev_lock_after_acquire = None
    for i in range(n_samples):
        t += LANE_CYCLE_MS
        # lane 1 = the stationary player's lane; lanes 0/2 idle (no echo)
        if random.random() < dropout_prob:
            d1 = NO_ECHO_CM  # simulated specular-reflection dropout
        else:
            d1 = true_dist_cm + random.gauss(0, noise_std_cm)
        arb.note_lane_distance(0, NO_ECHO_CM, t)
        arb.note_lane_distance(1, d1, t)
        arb.note_lane_distance(2, NO_ECHO_CM, t)
        arb.tick(t)
        if prev_lock_after_acquire == 1 and arb.active_lane != 1:
            reassignments_away += 1
        if arb.active_lane == 1:
            prev_lock_after_acquire = 1
    return n_samples, reassignments_away


# ---- TC-02: row hysteresis flicker, stationary at each boundary ----------
def sim_tc02(trial_seconds=60, true_dist_cm=100.0, noise_std_cm=1.5):
    n_samples = int(trial_seconds * 1000 / LANE_CYCLE_MS)
    last_row_hyst = 0
    last_row_naive = None
    flips_hyst = 0
    flips_naive = 0
    for i in range(n_samples):
        d = true_dist_cm + random.gauss(0, noise_std_cm)
        row_h, last_row_hyst = get_row_from_distance(d, last_row_hyst)
        row_n = get_row_naive(d)
        if last_row_naive is not None and row_n != last_row_naive:
            flips_naive += 1
        last_row_naive = row_n
        if i > 0 and row_h != prev_row_h:
            flips_hyst += 1
        prev_row_h = row_h
    return n_samples, flips_naive, flips_hyst


# ---- TC-03: cross-talk / loop() timing jitter -----------------------------
def sim_tc03(trial_seconds=60, loop_jitter_ms=(0.5, 3.0)):
    """
    Models tickSlotSchedule() being driven by an Interval.check() that only
    fires on the next loop() pass after SLOT_DURATION_MS has elapsed - not a
    hardware timer interrupt. loop() iteration time is modeled as a uniform
    random delay (representing webSocket.loop()/pollRemoteNodes() work).
    """
    t = 0.0
    current_col = 0
    last_slot_change = 0.0
    slot_durations = []
    overlaps = 0
    last_ping_time = {0: None, 1: None, 2: None}
    end = trial_seconds * 1000.0
    while t < end:
        t += random.uniform(*loop_jitter_ms)
        if t - last_slot_change >= SLOT_DURATION_MS:
            slot_durations.append(t - last_slot_change)
            last_slot_change = t
            current_col = (current_col + 1) % NUM_LANES
            # this lane "pings" (20ms max echo window) starting now
            for other_col, other_time in last_ping_time.items():
                if other_col == current_col or other_time is None:
                    continue
                if abs(t - other_time) < 20.0:
                    overlaps += 1
            last_ping_time[current_col] = t
    return statistics.mean(slot_durations), statistics.pstdev(slot_durations), overlaps


# ---- TC-04: acquire/release latency Monte Carlo ---------------------------
def sim_tc04(n_trials=1000):
    acquire_latencies = []
    release_latencies = []
    for _ in range(n_trials):
        # phase = how far into this lane's 75ms cycle the event happens
        phase = random.uniform(0, LANE_CYCLE_MS)
        # Acquire: needs 2 consecutive in-range samples after the event
        first_sample_delay = LANE_CYCLE_MS - phase
        acquire_latency = first_sample_delay + (ACQUIRE_HIT_COUNT - 1) * LANE_CYCLE_MS
        acquire_latencies.append(acquire_latency)
        # Release: needs 3 consecutive non-detections after the event
        release_latency = first_sample_delay + (RELEASE_MISS_COUNT - 1) * LANE_CYCLE_MS
        release_latencies.append(release_latency)
    return acquire_latencies, release_latencies


# ---- TC-05: radar sweep timing with loop() jitter -------------------------
def sim_tc05(n_sweeps=200, nominal_interval_ms=175, jitter_std_ms=4.0, steps=10):
    sweep_times = []
    for _ in range(n_sweeps):
        total = 0.0
        for _ in range(steps):
            total += max(1.0, random.gauss(nominal_interval_ms, jitter_std_ms))
        sweep_times.append(total)
    return statistics.mean(sweep_times), statistics.pstdev(sweep_times)


# ---- TC-06: sensor accuracy (quantization + timing-jitter noise model) ---
def sim_tc06(true_distances=(80.0, 120.0, 160.0), n_trials=200,
             timing_jitter_us_std=10.0, temp_c=25.0):
    results = {}
    v_assumed = SPEED_OF_SOUND_CM_PER_US_ASSUMED
    v_actual = (331.3 + 0.606 * temp_c) / 10000.0  # m/s -> cm/us
    for true_d in true_distances:
        ideal_duration_us = true_d * 2 / v_actual
        measured = []
        for _ in range(n_trials):
            noisy_duration = ideal_duration_us + random.gauss(0, timing_jitter_us_std)
            d_reported = noisy_duration * v_assumed / 2.0
            measured.append(d_reported)
        results[true_d] = (statistics.mean(measured), statistics.pstdev(measured))
    return results


# ---- TC-07: turn-token loss Monte Carlo -----------------------------------
def sim_tc07(expected_tokens=800, assumed_loss_rate=0.01, n_trials=1000):
    received_counts = [
        sum(1 for _ in range(expected_tokens) if random.random() > assumed_loss_rate)
        for _ in range(n_trials)
    ]
    return statistics.mean(received_counts), statistics.pstdev(received_counts)


if __name__ == "__main__":
    print("=== TC-01: lane-lock stability, stationary player, 60s, n=1 run ===")
    n, reassign = sim_tc01()
    print(f"samples={n}, reassignments away from locked lane={reassign}")

    print("\n=== TC-02: row hysteresis flicker, stationary at 100cm boundary, 60s ===")
    n, flips_naive, flips_hyst = sim_tc02(true_dist_cm=100.0)
    print(f"samples={n}, flips WITHOUT hysteresis={flips_naive}, flips WITH hysteresis={flips_hyst}")
    n, flips_naive2, flips_hyst2 = sim_tc02(true_dist_cm=140.0)
    print(f"[140cm boundary] samples={n}, flips WITHOUT hysteresis={flips_naive2}, flips WITH hysteresis={flips_hyst2}")

    print("\n=== TC-03: cross-talk / real loop() jitter, 60s ===")
    mean_slot, std_slot, overlaps = sim_tc03()
    print(f"mean actual slot duration={mean_slot:.3f}ms (nominal 25ms), std={std_slot:.3f}ms, overlaps={overlaps}")

    print("\n=== TC-04: acquire/release latency Monte Carlo, n=1000 ===")
    acq, rel = sim_tc04()
    print(f"acquire: mean={statistics.mean(acq):.1f}ms min={min(acq):.1f} max={max(acq):.1f}")
    print(f"release: mean={statistics.mean(rel):.1f}ms min={min(rel):.1f} max={max(rel):.1f}")

    print("\n=== TC-05: radar sweep timing, n=200 sweeps ===")
    mean_sweep, std_sweep = sim_tc05()
    print(f"mean one-way sweep={mean_sweep:.1f}ms ({mean_sweep/1000:.3f}s), std={std_sweep:.1f}ms")

    print("\n=== TC-06: sensor accuracy at 25C ambient, n=200 samples/distance ===")
    acc = sim_tc06()
    for d, (mean_m, std_m) in acc.items():
        print(f"true={d}cm -> reported mean={mean_m:.2f}cm (error={mean_m-d:+.2f}cm), std={std_m:.2f}cm")

    print("\n=== TC-07: turn-token loss, assumed 1% UDP loss, n=1000 trials ===")
    mean_recv, std_recv = sim_tc07()
    print(f"expected=800, mean received={mean_recv:.1f}, std={std_recv:.2f}, mean loss%={100*(800-mean_recv)/800:.2f}%")