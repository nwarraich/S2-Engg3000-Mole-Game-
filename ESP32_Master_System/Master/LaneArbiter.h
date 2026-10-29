/*#ifndef LANEARBITER_H
#define LANEARBITER_H

#include <Arduino.h>

// Decides which of the 3 lanes is allowed to register a detection/whack
// right now. Lives on the Master because it's the only board that ever
// sees all 3 lanes' readings.
//
// The three lane sensors already can't ping at the exact same instant -
// HubWrapper's turn schedule (see tickSlotSchedule()) takes care of that so
// the ultrasonic pulses don't cross-talk. But that only protects the raw
// *sensing*; nothing stops two adjacent lanes from both reporting a genuine
// detection within the same second or two, e.g. a player standing right on
// a lane boundary, or a stray echo. Without arbitration that reads as two
// lanes being whacked/tracked at once, which isn't a real game state - this
// is exactly why the hammer was still jumping even after the sensing
// itself became stable (the Sensor Map page already did its own version of
// this arbitration client-side for display; the game never did).
//
// So: only one lane is ever allowed to hold the detection at a time
// (activeLane, strictly one of {-1, 0, 1, 2} - never anything else). Once a
// lane acquires it, every other lane's reading is dropped outright - the
// game keeps going with the locked lane's own movement - until the lane
// holding it stops reporting a real detection (its own distance goes out
// of range/no-echo, or it falls silent for LOCK_TIMEOUT_MS).
//
// The lock is intentionally "sticky" in both directions:
//   - ACQUIRING a free lock takes ACQUIRE_HIT_COUNT consecutive in-range
//     readings from the same lane (see noteLaneDistance() below). A single
//     spurious in-range blip on an otherwise-idle lane (sensor noise, a
//     residual echo) can't steal the slot on its own anymore.
//   - RELEASING a held lock takes RELEASE_MISS_COUNT consecutive
//     non-detecting readings from the currently-active lane. A different
//     lane detecting the player does NOT take the lock away by itself -
//     the currently-locked lane is prioritised until it has genuinely and
//     repeatedly stopped seeing anyone, exactly matching "when person is
//     detected in another lane it should prioritise the lane that was
//     currently on, only when that person is completely not detected to
//     the current lane it should lock to the new lane."
class LaneArbiter {
private:
    static constexpr float DEPTH_MIN_CM = 60.0f;
    static constexpr float DEPTH_MAX_CM = 200.0f;
    static constexpr float NO_ECHO_CM = 999.0f;

    // How long the locked lane can go completely silent (no distance
    // reading and no whack at all) before the lock releases on its own.
    // Comfortably longer than a lane's ~140ms whack repeat interval and
    // the 80ms distance-stream cadence, short enough that a real
    // hand-off (player steps to a different lane) still feels responsive.
    // RAISED 400 -> 800 ms to hold a lane more steadily. Must stay above
    // RELEASE_MISS_COUNT x 75 ms (5 x 75 = 375 ms) or this fallback fires first.
    static const unsigned long LOCK_TIMEOUT_MS = 800;

    // How many consecutive non-detecting readings from the ACTIVE lane it
    // takes to release the lock. Each lane only gets a turn once per full
    // turn-schedule cycle (~75ms with 3 lanes), so 3 misses in a row is
    // ~225ms of genuinely no longer detecting - not just one noisy sample.
    // Without this, a single stray out-of-range reading (sensor noise,
    // a hand briefly crossing the edge of range) released the lock
    // instantly, and whichever lane happened to report next - even a
    // neighboring lane's own noise - grabbed it right back. In practice
    // that looked exactly like "no lock at all", jumping every cycle.
    // RAISED 3 -> 5: the lane is held for ~5 missed turns (~375 ms) before
    // it can be handed over. Mean hand-off latency (K - 1/2) x 75 ms goes
    // 187 ms -> 337 ms. Raise further for a steadier lane, lower for a quicker hand-off.
    static const int RELEASE_MISS_COUNT = 5;

    // How many consecutive in-range readings a lane needs, WHILE NOTHING
    // IS LOCKED, before it's allowed to acquire the lock. Fixes the other
    // half of the jumping bug: with RELEASE_MISS_COUNT alone, the lock
    // still acquired instantly on a single in-range sample the moment it
    // was free - so one spurious blip on an idle neighboring lane could
    // grab the lock and then, thanks to RELEASE_MISS_COUNT, stubbornly
    // defend it against the real player's lane for ~225ms+. Requiring 2
    // genuine consecutive hits to acquire (vs. 3 misses to release) means
    // acquisition still feels immediate to an actual player stepping onto
    // a free lane, while a single noise sample can no longer steal it.
    // RAISED 2 -> 3: a lane needs 3 consecutive in-range readings to grab a
    // free lock (mean latency 112 ms -> 187 ms), so a single stray echo
    // or two can't claim it.
    static const int ACQUIRE_HIT_COUNT = 3;

    int activeLane = -1; // -1 = no lane currently holds the lock, else 0/1/2
    unsigned long lastSeenByLane[3] = {0, 0, 0};
    int missStreak = 0; // consecutive non-detecting readings from activeLane
    int hitStreak[5] = {0, 0, 0, 0, 0}; // consecutive in-range readings per lane, only meaningful while activeLane == -1

    void markSeen(int col) {
        lastSeenByLane[col] = millis();
    }

    void resetHitStreaks() {
        hitStreak[0] = 0;
        hitStreak[1] = 0;
        hitStreak[2] = 0;
        hitStreak[3] = 0;
        hitStreak[4] = 0;
    }

public:
    // Call once per HubWrapper::loop() - belt-and-braces release if the
    // lane holding the lock goes fully silent. Safe to call
    // unconditionally: every path that sets activeLane (below) always
    // calls markSeen() on it first, so lastSeenByLane[activeLane] is
    // guaranteed fresh at the moment of acquisition.
    void tick() {
        if (activeLane == -1) return;
        if (millis() - lastSeenByLane[activeLane] > LOCK_TIMEOUT_MS) {
            activeLane = -1;
        }
    }

    // Feed every continuous per-lane distance reading through here (real
    // detection or not) to keep the lock's timeout fresh and to release it
    // the instant the locked lane genuinely stops detecting.
    void noteLaneDistance(int col, float distCm) {
        markSeen(col);
        bool detecting = distCm < NO_ECHO_CM && distCm >= DEPTH_MIN_CM && distCm <= DEPTH_MAX_CM;

        if (activeLane == -1) {
            if (!detecting) {
                hitStreak[col] = 0; // broken streak - needs ACQUIRE_HIT_COUNT in a row
                return;
            }
            hitStreak[col]++;
            if (hitStreak[col] >= ACQUIRE_HIT_COUNT) {
                activeLane = col;
                missStreak = 0;
                resetHitStreaks();
            }
        } else if (activeLane != col) {
            return; // a different lane already owns the lock - drop this reading, it does NOT count toward stealing the lock
        } else if (!detecting) {
            missStreak++;
            if (missStreak >= RELEASE_MISS_COUNT) {
                activeLane = -1; // genuinely stopped detecting - release
                missStreak = 0;
            }
        } else {
            missStreak = 0; // a good reading clears any earlier noise
        }
    }

    // Call for every candidate whack (row > 0) BEFORE broadcasting/scoring
    // it. Returns true if `col` is allowed to register the hit right now.
    // Self-sufficient (doesn't require a prior noteLaneDistance() call) so
    // the very first whack of a fresh detection is never dropped just
    // because the distance stream hasn't caught up yet. Deliberately NOT
    // gated by ACQUIRE_HIT_COUNT - a whack is already a much higher-
    // confidence signal than a raw distance sample (the sensor's own
    // firmware already decided this was a real hit), so it can claim a
    // free lock immediately.
    bool admitWhack(int col) {
        markSeen(col);
        if (activeLane == -1) {
            activeLane = col;
            missStreak = 0;
            resetHitStreaks();
        } else if (activeLane != col) {
            return false; // a different lane already owns the lock right now
        }
        return true;
    }

    int getActiveLane() const { return activeLane; }
};

#endif*/
/*#ifndef LANEARBITER_H
#define LANEARBITER_H

#include <Arduino.h>

// Decides which of the 3 lanes is allowed to register a detection/whack
// right now. Lives on the Master because it's the only board that ever
// sees all 3 lanes' readings.
//
// The three lane sensors already can't ping at the exact same instant -
// HubWrapper's turn schedule (see tickSlotSchedule()) takes care of that so
// the ultrasonic pulses don't cross-talk. But that only protects the raw
// *sensing*; nothing stops two adjacent lanes from both reporting a genuine
// detection within the same second or two, e.g. a player standing right on
// a lane boundary, or a stray echo. Without arbitration that reads as two
// lanes being whacked/tracked at once, which isn't a real game state - this
// is exactly why the hammer was still jumping even after the sensing
// itself became stable (the Sensor Map page already did its own version of
// this arbitration client-side for display; the game never did).
//
// So: only one lane is ever allowed to hold the detection at a time
// (activeLane, strictly one of {-1, 0, 1, 2} - never anything else). Once a
// lane acquires it, every other lane's reading is dropped outright - the
// game keeps going with the locked lane's own movement - until the lane
// holding it stops reporting a real detection (its own distance goes out
// of range/no-echo, or it falls silent for LOCK_TIMEOUT_MS).
//
// The lock is intentionally "sticky" in both directions:
//   - ACQUIRING a free lock takes ACQUIRE_HIT_COUNT consecutive in-range
//     readings from the same lane (see noteLaneDistance() below). A single
//     spurious in-range blip on an otherwise-idle lane (sensor noise, a
//     residual echo) can't steal the slot on its own anymore.
//   - RELEASING a held lock takes RELEASE_MISS_COUNT consecutive
//     non-detecting readings from the currently-active lane. A different
//     lane detecting the player does NOT take the lock away by itself -
//     the currently-locked lane is prioritised until it has genuinely and
//     repeatedly stopped seeing anyone, exactly matching "when person is
//     detected in another lane it should prioritise the lane that was
//     currently on, only when that person is completely not detected to
//     the current lane it should lock to the new lane."
class LaneArbiter {
private:
    static constexpr float DEPTH_MIN_CM = 60.0f;
    static constexpr float DEPTH_MAX_CM = 200.0f;
    static constexpr float NO_ECHO_CM = 999.0f;

    // How long the locked lane can go completely silent (no distance
    // reading and no whack at all) before the lock releases on its own.
    // Comfortably longer than a lane's ~140ms whack repeat interval and
    // the 80ms distance-stream cadence, short enough that a real
    // hand-off (player steps to a different lane) still feels responsive.
    static const unsigned long LOCK_TIMEOUT_MS = 400;

    // How many consecutive non-detecting readings from the ACTIVE lane it
    // takes to release the lock. Each lane only gets a turn once per full
    // turn-schedule cycle (~75ms with 3 lanes), so 3 misses in a row is
    // ~225ms of genuinely no longer detecting - not just one noisy sample.
    // Without this, a single stray out-of-range reading (sensor noise,
    // a hand briefly crossing the edge of range) released the lock
    // instantly, and whichever lane happened to report next - even a
    // neighboring lane's own noise - grabbed it right back. In practice
    // that looked exactly like "no lock at all", jumping every cycle.
    static const int RELEASE_MISS_COUNT = 3;

    // How many consecutive in-range readings a lane needs, WHILE NOTHING
    // IS LOCKED, before it's allowed to acquire the lock. Fixes the other
    // half of the jumping bug: with RELEASE_MISS_COUNT alone, the lock
    // still acquired instantly on a single in-range sample the moment it
    // was free - so one spurious blip on an idle neighboring lane could
    // grab the lock and then, thanks to RELEASE_MISS_COUNT, stubbornly
    // defend it against the real player's lane for ~225ms+. Requiring 2
    // genuine consecutive hits to acquire (vs. 3 misses to release) means
    // acquisition still feels immediate to an actual player stepping onto
    // a free lane, while a single noise sample can no longer steal it.
    static const int ACQUIRE_HIT_COUNT = 2;

    int activeLane = -1; // -1 = no lane currently holds the lock, else 0/1/2
    unsigned long lastSeenByLane[3] = {0, 0, 0};
    int missStreak = 0; // consecutive non-detecting readings from activeLane
    int hitStreak[5] = {0, 0, 0, 0, 0}; // consecutive in-range readings per lane, only meaningful while activeLane == -1

    void markSeen(int col) {
        lastSeenByLane[col] = millis();
    }

    void resetHitStreaks() {
        hitStreak[0] = 0;
        hitStreak[1] = 0;
        hitStreak[2] = 0;
        hitStreak[3] = 0;
        hitStreak[4] = 0;
    }

public:
    // Call once per HubWrapper::loop() - belt-and-braces release if the
    // lane holding the lock goes fully silent. Safe to call
    // unconditionally: every path that sets activeLane (below) always
    // calls markSeen() on it first, so lastSeenByLane[activeLane] is
    // guaranteed fresh at the moment of acquisition.
    void tick() {
        if (activeLane == -1) return;
        if (millis() - lastSeenByLane[activeLane] > LOCK_TIMEOUT_MS) {
            activeLane = -1;
        }
    }

    // Feed every continuous per-lane distance reading through here (real
    // detection or not) to keep the lock's timeout fresh and to release it
    // the instant the locked lane genuinely stops detecting.
    void noteLaneDistance(int col, float distCm) {
        markSeen(col);
        bool detecting = distCm < NO_ECHO_CM && distCm >= DEPTH_MIN_CM && distCm <= DEPTH_MAX_CM;

        if (activeLane == -1) {
            if (!detecting) {
                hitStreak[col] = 0; // broken streak - needs ACQUIRE_HIT_COUNT in a row
                return;
            }
            hitStreak[col]++;
            if (hitStreak[col] >= ACQUIRE_HIT_COUNT) {
                activeLane = col;
                missStreak = 0;
                resetHitStreaks();
            }
        } else if (activeLane != col) {
            return; // a different lane already owns the lock - drop this reading, it does NOT count toward stealing the lock
        } else if (!detecting) {
            missStreak++;
            if (missStreak >= RELEASE_MISS_COUNT) {
                activeLane = -1; // genuinely stopped detecting - release
                missStreak = 0;
            }
        } else {
            missStreak = 0; // a good reading clears any earlier noise
        }
    }

    // Call for every candidate whack (row > 0) BEFORE broadcasting/scoring
    // it. Returns true if `col` is allowed to register the hit right now.
    // Self-sufficient (doesn't require a prior noteLaneDistance() call) so
    // the very first whack of a fresh detection is never dropped just
    // because the distance stream hasn't caught up yet. Deliberately NOT
    // gated by ACQUIRE_HIT_COUNT - a whack is already a much higher-
    // confidence signal than a raw distance sample (the sensor's own
    // firmware already decided this was a real hit), so it can claim a
    // free lock immediately.
    bool admitWhack(int col) {
        markSeen(col);
        if (activeLane == -1) {
            activeLane = col;
            missStreak = 0;
            resetHitStreaks();
        } else if (activeLane != col) {
            return false; // a different lane already owns the lock right now
        }
        return true;
    }

    int getActiveLane() const { return activeLane; }
};

#endif*/
#ifndef LANEARBITER_H
#define LANEARBITER_H

#include <Arduino.h>
#include <math.h>

// Decides which of the 3 lanes is allowed to register a detection/whack
// right now. Lives on the Master because it's the only board that ever
// sees all 3 lanes' readings.
//
// THE RULE:
//   1. The lock goes to the FIRST lane that detects the player.
//   2. While that lane holds the lock, a brief detection by another lane (a flicker, a
//      cross-detection, someone's arm) does NOT move it.
//   3. The lock moves to another lane when EITHER
//        a) that other lane has detected the player for LANE_SWITCH_TURNS CONSECUTIVE turns
//           (a "turn" is one measurement of that lane - they come every ~75-100 ms), OR
//        b) the holding lane has had no echo at all for LANE_LEAVE_TURNS consecutive turns.
//      (a) is what moves the lock when the holding lane keeps sensing "something" all the
//      time (for example an echo off a far wall) so it never goes completely quiet.
//   4. A lane that has just LOST the lock to rule 3a cannot take it straight back while it
//      keeps sensing the same constant echo: it must first lose its streak (no echo, or a
//      reading that jumps) - otherwise a constantly-sensing lane would swap with the real
//      lane every 10 turns forever.
//   5. A lane only counts as detecting when its readings are COHERENT: each one within
//      COHERENT_BAND_CM of the previous. Noise / cross-talk jumps around, so it cannot take the
//      lock, cannot challenge for it, and its whacks are ignored.
class LaneArbiter {
private:
    static constexpr float MIN_PRESENT_CM = 20.0f;  // closer than this is the enclosure/noise, not a player
    static constexpr float DEPTH_MAX_CM = 200.0f;
    static constexpr float NO_ECHO_CM = 999.0f;

    // Another lane takes the lock after detecting for this many consecutive turns.
    // ~75-100 ms per turn, so 10 is roughly 0.8-1 s. Raise = steadier lock, slower hand-off.
    static const int LANE_SWITCH_TURNS = 6;//10;

    // The holding lane gives up the lock after this many consecutive turns with NO echo.
    static const int LANE_LEAVE_TURNS = 6;//10;

    // Fallback only: if the holding lane's board goes completely silent (no readings
    // at all, e.g. it lost power) the lock is freed after this long.
    static const unsigned long LOCK_TIMEOUT_MS = 2500;

    // How many consecutive coherent turns a lane needs to take a FREE lock.
    static const int ACQUIRE_HIT_COUNT = 2;

    // Successive readings from one lane must agree within this to count as the same
    // target (a person cannot move 30 cm in one ~75 ms turn).
    static constexpr float COHERENT_BAND_CM = 30.0f;

    int activeLane = -1; // -1 = no lane currently holds the lock, else 0/1/2
    unsigned long lastSeenByLane[3] = {0, 0, 0};
    int missStreak = 0; // consecutive no-echo turns of activeLane
    int hitStreak[3] = {0, 0, 0}; // consecutive COHERENT detections per lane
    float prevDist[3] = {999.0f, 999.0f, 999.0f};
    bool prevPresent[3] = {false, false, false};
    bool everFed[3] = {false, false, false};     // has this lane ever reported a distance?
    bool gapReturn[3] = {false, false, false};   // this reading is the first echo after no-echo (not a jump)
    bool armed[3] = {true, true, true};          // may this lane challenge for the lock? (rule 4)

    // Latest reading per lane (for the log lines)
    float lastDist[3] = {999.0f, 999.0f, 999.0f};
    unsigned long lastDistTs[3] = {0, 0, 0};
    int deadzoneOwner = -1; // lane whose dead-zone alarm is currently ON (-1 = none)

    void markSeen(int col) {
        lastSeenByLane[col] = millis();
    }

    // One pasted log shows exactly why the lock changed.
    void logSnapshot() {
        unsigned long now = millis();
        Serial.printf("[arbiter]   lanes: L0=%.0f cm (%lu ms ago)  L1=%.0f cm (%lu ms ago)  L2=%.0f cm (%lu ms ago)  active=%d misses=%d\n",
                      lastDist[0], now - lastDistTs[0], lastDist[1], now - lastDistTs[1],
                      lastDist[2], now - lastDistTs[2], activeLane, missStreak);
    }

public:
    // Call once per HubWrapper::loop().
    void tick() {
        // Status line every 2 s while any lane is reporting, so a pasted log shows what each
        // lane sees and which lane holds the lock.
        static unsigned long lastStatus = 0;
        if (millis() - lastStatus >= 2000) {
            lastStatus = millis();
            bool any = false;
            for (int l = 0; l < 3; l++) if (everFed[l] && millis() - lastDistTs[l] < 1500) any = true;
            if (any) {
                Serial.printf("[arbiter] status lock=%d | L0=%.0fcm hits=%d | L1=%.0fcm hits=%d | L2=%.0fcm hits=%d\n", activeLane,
                              lastDist[0], hitStreak[0], lastDist[1], hitStreak[1], lastDist[2], hitStreak[2]);
            }
        }
        if (activeLane == -1) return;
        if (millis() - lastSeenByLane[activeLane] > LOCK_TIMEOUT_MS) {
            Serial.printf("[arbiter] lane %d released (board silent > %lu ms)\n", activeLane, LOCK_TIMEOUT_MS);
            logSnapshot();
            activeLane = -1;
            missStreak = 0;
        }
    }

    // Feed every fresh per-lane distance reading (one per lane turn) through here.
    void noteLaneDistance(int col, float distCm) {
        if (col < 0 || col > 2) return;
        markSeen(col);
        lastDist[col] = distCm;
        lastDistTs[col] = millis();
        everFed[col] = true;

        // "Detected" = any echo from MIN_PRESENT_CM out to DEPTH_MAX_CM, INCLUDING the
        // dead-zone (< 60 cm): a player standing too close is still there.
        bool present = distCm < NO_ECHO_CM && distCm >= MIN_PRESENT_CM && distCm <= DEPTH_MAX_CM;

        gapReturn[col] = false;
        if (present) {
            if (prevPresent[col] && fabsf(distCm - prevDist[col]) <= COHERENT_BAND_CM) {
                hitStreak[col]++;
            } else {
                hitStreak[col] = 1; // first echo, or it jumped: noise looks like this - start counting again
                gapReturn[col] = !prevPresent[col]; // true = first echo after silence, false = a JUMP
            }
            prevDist[col] = distCm;
            prevPresent[col] = true;
        } else {
            hitStreak[col] = 0;
            prevPresent[col] = false;
        }
        // A lane that lost its streak (silence or a jump) may challenge again (rule 4).
        if (hitStreak[col] < ACQUIRE_HIT_COUNT) armed[col] = true;

        if (activeLane == -1) {
            // FREE: the first lane to reach ACQUIRE_HIT_COUNT consecutive detections takes it.
            if (hitStreak[col] >= ACQUIRE_HIT_COUNT) {
                activeLane = col;
                missStreak = 0;
                Serial.printf("[arbiter] lane %d ACQUIRED - first to detect (%d turns, %.0f cm)\n", col, hitStreak[col], distCm);
                logSnapshot();
            }
            return;
        }

        if (activeLane != col) {
            // Someone else holds it. This lane can only take it by detecting for
            // LANE_SWITCH_TURNS consecutive turns (rule 3a).
            if (armed[col] && hitStreak[col] >= LANE_SWITCH_TURNS) {
                int old = activeLane;
                armed[old] = false; // it must lose its streak before it may take it back (rule 4)
                activeLane = col;
                missStreak = 0;
                Serial.printf("[arbiter] lane %d takes over from lane %d - detected %d turns in a row (%.0f cm)\n",
                              col, old, hitStreak[col], distCm);
                logSnapshot();
            }
            return;
        }

        // This is the holding lane's own turn. Only a COHERENT echo means "still there";
        // a lone/jumping echo (noise) counts as a miss.
        if (present && hitStreak[col] >= ACQUIRE_HIT_COUNT) {
            missStreak = 0; // still there
            return;
        }
        if (present && gapReturn[col]) return; // first echo after silence: not yet proof either way
        missStreak++;   // no echo at all, or an echo that JUMPED (noise)
        if (missStreak >= LANE_LEAVE_TURNS) {
            int old = activeLane;
            Serial.printf("[arbiter] lane %d released - player off it for %d turns\n", old, missStreak);
            // Swap straight to the lane that has been detecting the longest, if any.
            int next = -1, best = 0;
            for (int lane = 0; lane < 3; lane++) {
                if (lane == old) continue;
                bool fresh = millis() - lastDistTs[lane] <= 400;
                if (fresh && hitStreak[lane] >= ACQUIRE_HIT_COUNT && hitStreak[lane] > best) {
                    best = hitStreak[lane];
                    next = lane;
                }
            }
            activeLane = next;
            missStreak = 0;
            hitStreak[old] = 0;
            if (next != -1) Serial.printf("[arbiter] lane %d takes over (detecting for %d turns)\n", next, best);
            logSnapshot();
        }
    }

    // Call for every candidate whack (row > 0) BEFORE broadcasting/scoring it.
    // Returns true if `col` is allowed to register the hit right now.
    bool admitWhack(int col) {
        if (col < 0 || col > 2) return false;
        markSeen(col);
        // A whack only counts from a lane whose recent readings are coherent; a noisy lane's
        // ghost whacks are dropped. (A lane that has never reported a reading - old firmware - is not blocked.)
        if (everFed[col] && hitStreak[col] < ACQUIRE_HIT_COUNT) return false;
        if (activeLane == -1) {
            // FREE: a whack from the first lane to report one takes the lock immediately.
            activeLane = col;
            missStreak = 0;
            Serial.printf("[arbiter] lane %d ACQUIRED - first whack\n", col);
            logSnapshot();
        } else if (activeLane != col) {
            return false; // another lane holds the lock: ignored, however close this lane reads
        } else {
            missStreak = 0; // a whack from the holder = it still sees the player
        }
        return true;
    }

    // Dead-zone (< 60 cm) alarm arbitration: only the lane holding the lock may raise
    // the alarm, and only that lane may clear it.
    bool admitDeadzone(int col, bool isDeadzone) {
        if (col < 0 || col > 2) return false;
        markSeen(col);
        if (isDeadzone) {
            if (activeLane != -1 && activeLane != col) return false; // another lane holds the lock
            if (activeLane == -1) {
                activeLane = col;
                missStreak = 0;
                Serial.printf("[arbiter] lane %d ACQUIRED - first to detect (dead-zone)\n", col);
                logSnapshot();
            }
            if (activeLane == col) missStreak = 0;
            deadzoneOwner = col;
            return true;
        }
        // "Not in dead-zone": only the lane that raised the alarm may clear it (or anyone, if
        // that lane no longer holds the lock, so the alarm can't get stuck on).
        if (deadzoneOwner == -1 || deadzoneOwner == col || activeLane != deadzoneOwner) {
            deadzoneOwner = -1;
            return true;
        }
        return false;
    }

    int getActiveLane() const { return activeLane; }
};

#endif