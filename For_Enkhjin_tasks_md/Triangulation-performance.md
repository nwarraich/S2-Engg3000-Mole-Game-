# Performance Changes vs. Week 6 Baseline

**System:** ENGG3000 Whack-a-Mole — ESP32 Master + 2 Aggregate boards
**Author:** Enkhjin Gan-Erdene, Group 6
**Scope:** Everything changed in the sensing/arbitration/radar firmware since the Week 6 (post-MVP) codebase, with the underlying physical/sensor data behind each change.


---

## 1. Sensor & physical reference data

These constants are shared by every distance-sensing subsystem (all 3 lane sensors and the radar) and are unchanged by this sprint's work — they're the physical grounding for everything below.

| Quantity | Value used in firmware | Notes |
|---|---|---|
| Speed of sound | `0.0343 cm/µs` (343 m/s) | Standard assumption for ~20°C, dry air. Real speed of sound is `331.3 + 0.606×T(°C)` m/s — at 25°C that's ~346.8 m/s, about 1.1% faster than assumed. At these ranges (60–200cm) that's roughly a 1–2cm systematic error, which is small but worth naming as a known limitation/assumption in your CDR writeup. |
| Ultrasonic time-of-flight formula | `distance = pulse_duration_µs × 0.0343 / 2` | The `/2` accounts for the pulse travelling to the object and back. |
| Echo timeout | `pulseIn(echo, HIGH, 20000)` → 20ms | Sets the *theoretical* max detectable range: `20000µs × 0.0343cm/µs / 2 ≈ 343cm`. No echo within 20ms returns the sentinel `999.0` ("nothing there"). |
| Usable software range | 60–200cm (see §2) | Well inside the sensor's physical ceiling — the 200cm cap is a play-area limit, not a sensor limit. |
| Trigger pulse | 10µs HIGH after a 2µs LOW settle | Standard HC-SR04-class trigger timing. |
| Servo (radar) | 50Hz PWM, 500–2400µs pulse width, 16-bit LEDC duty resolution | SG90-class hobby servo, driven directly via the ESP32's own LEDC peripheral — no servo library dependency. |
| Radar sweep arc | 15°–165° (150° of a theoretical 180°) | Deliberately kept off the two hard end-stops — most SG90-class servos are mechanically noisy/inaccurate right at 0°/180°. |

---

## 2. What existed at Week 6 vs. now

At Week 6, the system had: 3 independent ultrasonic sensors (one per lane) each polling on their own uncoordinated internal timer, raw whack events forwarded straight to the game with **no arbitration at all**, and no motion/radar sensor of any kind. Everything below either replaces a Week 6 mechanism or is new.

| Area | Week 6 | Now | Why |
|---|---|---|---|
| Per-lane sensor poll rate | `checkInterval = 10ms` | `checkInterval = 60ms` | 10ms was faster than the sensor's own physical settling time (2µs+10µs trigger, up to 20ms echo wait) could reliably support once 3 sensors had to share a schedule — see next row. |
| Sensor timing coordination | None — each of the 3 boards pinged independently, whenever its own 10ms timer fired | Master broadcasts a `"S,<col>,<seq>"` turn token every 25ms; only the named lane is allowed to ping that turn | At Week 6, any two lanes' ultrasonic pulses could physically overlap in the air (cross-talk) at any moment — this was the direct cause of readings "jumping" even with a player standing still. Turn-gating makes concurrent pings impossible by construction. Net effect: each lane still gets pinged once every **75ms** (25ms × 3 lanes), close to the original interval, but now collision-free. |
| Lane-to-lane arbitration | **None.** Whichever lane's whack packet arrived at the Hub last is what the game saw. | `LaneArbiter.h` (new file): a single `activeLane` lock. Acquiring a free lock needs `ACQUIRE_HIT_COUNT = 2` consecutive in-range readings; releasing a held lock needs `RELEASE_MISS_COUNT = 3` consecutive non-detections; a belt-and-braces `LOCK_TIMEOUT_MS = 400` releases it if the holder goes silent. | This is the fix for the game registering two lanes at once (e.g. a player near a lane boundary, or sensor noise on an idle neighbour). Asymmetric by design — acquiring is fast (2 hits), losing the lock is deliberately slower (3 misses) so a currently-tracked player isn't bumped by noise. |
| Row jitter within a locked lane | Hard cutoffs only (`<100cm`→row1, `<140cm`→row2, `<190cm`→row3) | Schmitt-trigger hysteresis: once settled in a row, the reading must clear the 100cm/140cm boundary by `HYSTERESIS_CM = 8.0` before switching | A player standing still near exactly 100cm or 140cm would flicker between two rows every reading purely from ultrasonic noise (~±1-2cm jitter is normal for this sensor class). 8cm of hysteresis absorbs that noise without adding noticeable lag to a genuine row change. |
| Row far-boundary | 190cm hard cutoff | 200cm hard cutoff | Matches the updated play-area depth used elsewhere in the system (`DEPTH_MAX_CM`) — was inconsistent at Week 6. |
| What feeds the lock's release timing | Nothing — no lock existed | Only genuinely fresh measurements (`"F,"` packets), never the resent `"D,"` display stream | Early in this sprint, the lock briefly used the same 80ms display-distance stream to time out releases. Problem: that stream re-sends the *last cached* value every 80ms even if the sensor hasn't been given a turn to re-measure (e.g. a lost turn-token packet over WiFi). One stale "not detecting" value could get recounted 2-3 times by the release-miss counter, releasing the lock on a player who hadn't moved. Splitting genuinely-new readings (`"F,"`) from the display-only stream (`"D,"`, unchanged at 80ms) fixed this. |
| Aggregate boards' WiFi power mode | Default (modem sleep enabled) | `WiFi.setSleep(false)` | Trades some power draw for lower, more consistent WiFi latency on the turn-token round trip. **This is a real trade-off against the "battery > 1 hour" performance benchmark and should be measured** — see §4. |
| Motion/direction sensing | **Did not exist.** | New servo-swept "radar" sensor (`RadarScanner.h`), Master board only — see §3 | New subsystem added this sprint, entirely separate from lane detection/scoring. |

---

## 3. New subsystem: the radar/motor sensor

This has no Week 6 equivalent to diff against — it's new. Included here because its own tuning changed mid-sprint and the numbers are useful reference data for the report.

- **Sweep:** servo steps across 15°–165° (150°) and back, ultrasonic distance measured at each step, same time-of-flight formula as the lane sensors (§1).
- **Step size:** changed from `STEP_DEG = 5°` (30 steps per one-way sweep) to `STEP_DEG = 15°` (10 steps per one-way sweep) this sprint, after field-testing showed 5° was too slow to track a player's actual walking speed across the lanes — by the time the servo finished a full sweep, the player had already moved past where it last looked.
  - At 15°, a full one-way sweep takes roughly a third as long as it did at 5°, for a small loss in angular precision (±15° vs ±5°). That precision loss doesn't matter for this system's actual job: the radar only needs to say *which third* of the 150° arc (i.e. which of the 3 lanes) a reflection came from — each lane's angular bucket is 50° wide, far coarser than either step size.
- **Position math (triangulation):** `x = MASTER_X_CM − r·cos(θ)`, `y = r·sin(θ)`, unchanged by the step-size tuning — this is evaluated per individual sample and has no dependency on how far apart consecutive angles are. Documented fully in `claude/triangulation-algorithm.md`.
- **Turn-gating relative to the lane schedule:** this was iterated on several times this sprint (a shared 4-way slot, then a sparse pattern sharing the lane round-robin) before landing on a fully independent timer that never writes to the lane schedule's state at all — the two systems now share zero mutable state. **Important for your report:** confirm which version of this gating is actually flashed on your board before quoting a radar refresh rate, since this changed more than once during testing and only the step-size change (§ above) was confirmed as the one currently deployed as of this writing.

---

## 4. Trade-offs and limitations worth naming in the CDR

These are the report the rubric is actually looking for you write ("has it gotten better, and what did that cost") — I'm flagging them rather than writing them up as bare wins, since a couple of these changes have a real cost attached:

1. **WiFi.setSleep(false) vs. the >1 hour battery benchmark.** Disabling modem sleep on both Aggregate boards measurably increases their idle current draw (a few tens of mA typical for ESP32 WiFi modem sleep vs. active). This was necessary for consistent low-latency turn-token reception, but it works *against* the "current consumption and battery data show life > 1 hour" performance benchmark in the spec. Worth an actual current-draw measurement (multimeter or a INA219-type sensor) comparing sleep-enabled vs. disabled, since right now this is a known trade-off, not a measured one.
2. **Radar angular resolution vs. its own direction-trend detector.** The frontend's "Moving Left/Right" readout uses a 10° threshold to decide a real trend vs. noise (`ANGLE_TREND_THRESHOLD_DEG`). That threshold was set when the servo stepped in 5° increments; now that it steps in 15° increments, a single step can exceed the threshold on its own, so a stationary player could occasionally flicker the direction label. Recommend either bumping that threshold to ~20-25° or, better, capturing a short stationary-player trial and counting false trend flags as an actual number for the report.
3. **Speed-of-sound assumption.** As noted in §1, the fixed `0.0343 cm/µs` constant assumes ~20°C air. If your demo room runs warmer, every distance reading is a systematic 1-2cm under-read — small, but worth a one-line mention as a documented assumption rather than an unstated error source.

## 5. Suggested empirical measurements for the CDR write-up

The rubric wants measured V1→V2 improvement, not just "it feels better." Three quick trials would give you real numbers to put in the report instead of "tolerable" / "more stable":

| Metric | How to measure | What it demonstrates |
|---|---|---|
| Lane-lock reassignments per 60s, player standing still in one lane | Count `[Hub Master] Dropped whack` log lines / watch `activeLane` over serial for 60s | Direct before/after evidence for the jumping fix (§2, LaneArbiter) |
| Row flicker count per 60s, player standing still near a row boundary (~100cm or ~140cm) | Count row-changed events over serial for 60s, with a player deliberately standing at the boundary | Direct evidence for the row hysteresis fix |
| Radar full-sweep time (one-way, 15°→165°) | Stopwatch or serial timestamp at `currentAngle==165` events | Confirms whether sweep speed is actually fast enough to track a person walking lane-to-lane at a normal pace |

