#ifndef LANEARBITER_H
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

#endif