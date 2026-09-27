# Player-Position Triangulation: Algorithm & Calculations

This documents the sensor-fusion system behind the "Position" tab (`player-position.js`) and the lane-arbitration logic that also gates real whacks in the game (`LaneArbiter.h`). It reflects the current, working design after the radar-jumping bug fix.

## 1. Sensors involved

| Sensor | Location | Gives | Update rate |
|---|---|---|---|
| 3× fixed ultrasonic | One per lane (lane 0, 1/Master, 2) | Distance only, no angle | ~80ms (continuous stream) |
| 1× servo-swept ultrasonic ("radar") | Master board only | Angle **and** distance | ~45ms per step (1 sample per sweep step) |

The fixed sensors have no way to tell *where across the lane's width* a player is standing — only how far from the wall. The radar has angular resolution but only samples one angle at a time as it sweeps, and only ever updates roughly once per sweep pass through any given angle.

## 2. Coordinate system and constants

Origin is the Master's position on the wall. X runs across the 3 lanes, Y runs away from the wall into the play area.

```
PLAY_WIDTH_CM   = 150      // 0–150cm, the full 3-lane width
DEPTH_MIN_CM    = 60       // dead-zone boundary
DEPTH_MAX_CM    = 190      // sensor's usable range limit
LANE_CENTERS_CM = [25, 75, 125]   // fixed physical center of lane 0 / 1 / 2
MASTER_X_CM     = 75              // = LANE_CENTERS_CM[1], radar's own x-position
RADAR_MIN_ANGLE = 15      // servo sweep limits (RadarScanner.h)
RADAR_MAX_ANGLE = 165
NO_ECHO_CM      = 999     // sentinel both sensor types use for "nothing detected"
```

```
        x=0                x=75 (Master)              x=150
         │                    │                          │
  wall   ┼────────────────────┼──────────────────────────┼   y=0
         │        Lane 0      │      Lane 1     │  Lane 2 │
         │                    │      (Master)   │         │
         │                    ▼ radar sweeps 15°–165°     │
         │                                                │
  y=190  └────────────────────────────────────────────────┘
```

## 3. Core formulas

### 3.1 Polar → Cartesian (the actual triangulation math)

The radar reports an angle `θ` (degrees) and a distance `r` (cm, from the ultrasonic time-of-flight: `r = pulse_duration_µs × 0.0343 / 2`). Converting that into a point on the field:

```
x = MASTER_X_CM − r·cos(θ)
y = r·sin(θ)
```

Why it's shaped this way: `θ = 90°` is "straight ahead" of the radar. At exactly 90°, `cos(90°) = 0`, so `x = MASTER_X_CM` regardless of `r` — correct, since straight ahead of a sensor mounted at x=75 is still x=75 no matter how far out you look. `sin(90°) = 1`, so `y = r` — the full measured distance becomes depth, also correct. Sweeping toward one side (`θ < 90°` or `θ > 90°`) rotates that point left/right around the Master while `y` shrinks toward 0 at the extremes (`sin(15°) ≈ 0.26`, `sin(165°) ≈ 0.26`) — geometrically, a sensor can only "see" a wide field of view a short distance out; at the very edges of its sweep it's mostly looking sideways along the wall, not into the field.

**Consequence found during testing:** because `sin(θ)` is small near the sweep's extremes, most (angle, distance) pairs near 15°/165° resolve to `y < 60cm` (inside the dead zone) unless `r` is large — but a large `r` at an extreme angle pushes `x` outside `[0, 150]`. In practice only a middle band of (angle, distance) combinations near a given lane's own angular third ever produces a point that's actually inside the field. This is expected physics, not a bug — it's part of why the radar is used as a *support* signal rather than an independent tracker (§5).

### 3.2 Angle → lane bucket

```
frac = (θ − RADAR_MIN_ANGLE) / (RADAR_MAX_ANGLE − RADAR_MIN_ANGLE)   // 0..1 across the sweep
lane = clamp(floor(frac × 3), 0, 2)
```

Splits the 150° total sweep into three equal 50° thirds — one per lane, in sweep order (lane 0 ≈ 15°–65°, lane 1 ≈ 65°–115°, lane 2 ≈ 115°–165°).

### 3.3 Field-bounds validity test

```
inField(x, y) = (0 ≤ x ≤ 150) AND (60 ≤ y ≤ 190)
```

A computed radar point is only ever trusted if it lands inside the actual play rectangle. This rejects the servo picking up the back wall, the enclosure, or anything else outside the 3-lane area as it sweeps past angles with nobody standing there.

## 4. Algorithm A — lane arbitration (the "lock")

This decides which single lane is allowed to own the detected position (and, in the firmware, register a whack) at any moment. State: `activeLane ∈ {none, 0, 1, 2}`.

```
on lane[col] distance reading d:
    detecting = (d < NO_ECHO_CM) AND (60 ≤ d ≤ 190)

    if activeLane == none:
        if detecting: activeLane = col           # first lane to report acquires it
    else if activeLane != col:
        drop this reading                        # a different lane already owns it
    else if not detecting:
        activeLane = none                         # the locked lane just lost its detection

    (belt-and-braces) if activeLane's lane has been silent > 400ms: activeLane = none
```

Only the three fixed lane sensors ever set or clear `activeLane`. This was a deliberate correction: an earlier version let an in-field radar reading also (re)claim the lock outright, on the reasoning that the radar was an "absolute" reference. On real hardware that broke — the servo sweeps continuously, and background echoes resolve `inField()` = true at almost every angle even with no one on the field, so the lock was reassigning nearly every sweep step (~45ms), jumping across all three lanes. The radar now has **no vote** in this decision at all (§5 explains its actual role).

## 5. Algorithm B — position fusion within the locked lane

Once a lane `L` holds the lock and reports a fresh distance `d`:

```
Y = d                                    # always, direct from the locked lane's own stream

X = LANE_CENTERS_CM[L]                   # default: assume centered in the lane
if a radar sample exists that is:
      fresh          (received within RADAR_FRESH_MS = 1200ms)
  AND angle-agreeing (radarLaneGuess(radar.angle) == L)
  AND in-field        (inField(radarToXY(radar.angle, radar.dist)) == true)
then:
    X = radarToXY(radar.angle, radar.dist).x   # replace with the sharper radar-derived X
```

This is the actual triangulation step: `Y` comes from the fast, always-available lane sensor; `X` comes from the coarse-but-reliable lane center by default, refined to a precise radar-derived value whenever the sweep happens to be currently pointed at that same lane and the result is physically plausible. The radar only ever *sharpens* a position the arrays already committed to — it can never originate one or move the lock itself.

## 6. Trail and velocity (derived, not part of the fusion itself)

Every accepted `(x, y, timestamp)` fix is appended to a rolling trail (max 80 points, points older than 3000ms pruned). Heading/speed is computed from the two most recent trail points at least 60ms apart:

```
Δt = (t_last − t_prev) / 1000
vx = (x_last − x_prev) / Δt
vy = (y_last − y_prev) / Δt
speed = √(vx² + vy²)          // cm/s
```

## 7. Worked example

Lane 1 is locked and reports `d = 88cm`. A radar sample arrived 200ms ago at `angle = 95°, dist = 90cm`.

- `radarLaneGuess(95)`: `frac = (95−15)/150 = 0.533` → `floor(0.533×3) = floor(1.6) = 1` → lane 1. Matches the locked lane. ✓
- Freshness: 200ms < 1200ms. ✓
- `radarToXY(95°, 90cm)`: `rad = 95×π/180 = 1.658`. `x = 75 − 90×cos(95°) = 75 − 90×(−0.0872) = 75 + 7.85 = 82.85`. `y = 90×sin(95°) = 90×0.9962 = 89.7`.
- `inField(82.85, 89.7)`: `0≤82.85≤150` ✓ and `60≤89.7≤190` ✓ → valid.
- Result: `X = 82.85cm` (radar-refined, not the flat 75cm lane-center default), `Y = 88cm` (from the lane sensor).

This matches the numbers produced by the automated test suite used to verify this file (see the delivered `player-position.js` — the same scenario is asserted there).

## 8. Where each piece lives

- Sensor fusion + lane lock (browser diagnostic view): `player-position.js` — `radarToXY()`, `radarLaneGuess()`, `inField()`, `_handleRadar()`, `_handleLaneDistance()`.
- Lane lock for the actual game (firmware): `ESP32_Master_System/Master/LaneArbiter.h` — array-only, no radar input, same lock semantics.
- Radar sampling itself: `ESP32_Master_System/Master/RadarScanner.h` — servo sweep (15°–165°, step size and timer configurable), ultrasonic time-of-flight distance (`duration_µs × 0.0343 / 2`).