#ifndef LANEARBITER_H
#define LANEARBITER_H

#include <Arduino.h>

// Decides which of the 3 lanes is allowed to register a detection/whack
// right now. Lives on the Master because it's the only board that ever
// sees all 3 lanes' readings.
//
// The three lane sensors already can't ping at the exact same instant -
// HubWrapper's TDMA slot schedule (see tickSlotSchedule()) takes care of
// that so the ultrasonic pulses don't cross-talk. But that only protects
// the raw *sensing*; nothing stops two adjacent lanes from both reporting
// a genuine detection within the same second or two, e.g. a player
// standing right on a lane boundary, or a stray echo. Without arbitration
// that reads as two lanes being whacked/tracked at once, which isn't a
// real game state.
//
// So: only one lane is ever allowed to hold the detection at a time
// (activeLane, strictly one of {-1, 0, 1, 2} - never anything else).
// Once a lane acquires it, every other lane's reading is dropped outright
// - the game keeps going with the locked lane's own movement - until the
// lane holding it stops reporting a real detection (its own distance goes
// out of range/no-echo, or it falls silent for LOCK_TIMEOUT_MS).
//
// The lock is decided ENTIRELY by the 3 fixed arrays - the radar has no
// vote here. An earlier version let an in-field radar reading (re)claim
// the lock outright, on the theory that the radar is the "absolute"
// position reference. In practice that broke badly: the servo sweeps
// continuously through its whole arc, and almost every angle resolves to
// *some* in-field point even with nobody on the field (the back wall, the
// enclosure) - so the lock was reassigning on nearly every sweep step,
// jumping across all 3 lanes with no player anywhere near two of them.
// The radar's job is now purely supportive: player-position.js uses a
// fresh, angle-agreeing radar reading to refine the X coordinate it shows
// for whichever lane the arrays have already locked - it never gets to
// decide which lane that is. See that file's _handleLaneDistance().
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

    int activeLane = -1; // -1 = no lane currently holds the lock, else 0/1/2
    unsigned long lastSeenByLane[3] = {0, 0, 0};

    void markSeen(int col) {
        lastSeenByLane[col] = millis();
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
            if (!detecting) return; // nothing locked and nothing worth locking onto
            activeLane = col;
        } else if (activeLane != col) {
            return; // a different lane already owns the lock - drop this reading
        } else if (!detecting) {
            activeLane = -1; // the locked lane just lost its detection - release
        }
    }

    // Call for every candidate whack (row > 0) BEFORE broadcasting/scoring
    // it. Returns true if `col` is allowed to register the hit right now.
    // Self-sufficient (doesn't require a prior noteLaneDistance() call) so
    // the very first whack of a fresh detection is never dropped just
    // because the distance stream hasn't caught up yet.
    bool admitWhack(int col) {
        markSeen(col);
        if (activeLane == -1) {
            activeLane = col;
        } else if (activeLane != col) {
            return false; // a different lane already owns the lock right now
        }
        return true;
    }

    int getActiveLane() const { return activeLane; }
};

#endif
/*#ifndef LANEARBITER_H
#define LANEARBITER_H

#include <Arduino.h>

// Decides which of the 3 lanes is allowed to register a detection/whack
// right now. Lives on the Master because it's the only board that ever
// sees all 3 lanes' readings AND has the radar.
//
// The three lane sensors already can't ping at the exact same instant -
// HubWrapper's TDMA slot schedule (see tickSlotSchedule()) takes care of
// that so the ultrasonic pulses don't cross-talk. But that only protects
// the raw *sensing*; nothing stops two adjacent lanes from both reporting
// a genuine detection within the same second or two, e.g. a player
// standing right on a lane boundary, or a stray echo. Without arbitration
// that reads as two lanes being whacked/tracked at once, which isn't a
// real game state.
//
// So: only one lane is ever allowed to hold the detection at a time
// (activeLane). Once a lane acquires it, every other lane's reading is
// dropped outright - the game keeps going with the locked lane's own
// movement - until the lane holding it stops reporting a real detection
// (its own distance goes out of range/no-echo, or it falls silent for
// LOCK_TIMEOUT_MS). The Master's radar is the absolute position
// reference: any in-field radar reading (re)claims the lock for whichever
// lane it falls under outright, even overriding a lane the arrays
// currently hold it for. The arrays only *support* that call between
// sweeps - see noteLaneDistance().
//
// This mirrors player-position.js's _activeLane / _handleRadar /
// _handleLaneDistance logic exactly (same constants, same rules) so the
// Position tab and the actual game never disagree about which lane "owns"
// the player.
class LaneArbiter {
private:
    // --- Real-world geometry (cm) - must match player-position.js ---
    static constexpr float PLAY_WIDTH_CM = 150.0f;
    static constexpr float DEPTH_MIN_CM = 60.0f;
    static constexpr float DEPTH_MAX_CM = 190.0f;
    static constexpr float MASTER_X_CM = 75.0f; // lane 1 (Hub) center
    static constexpr float NO_ECHO_CM = 999.0f;
    static constexpr int RADAR_MIN_ANGLE = 15;
    static constexpr int RADAR_MAX_ANGLE = 165;

    // How long the locked lane can go completely silent (no distance
    // reading and no whack at all) before the lock releases on its own.
    // Comfortably longer than a lane's ~140ms whack repeat interval and
    // the 80ms distance-stream cadence, short enough that a real
    // hand-off (player steps to a different lane) still feels responsive.
    static const unsigned long LOCK_TIMEOUT_MS = 400;

    int activeLane = -1; // -1 = no lane currently holds the lock
    unsigned long lastSeenByLane[3] = {0, 0, 0};

    static int radarLaneGuess(int angleDeg) {
        float span = RADAR_MAX_ANGLE - RADAR_MIN_ANGLE;
        float frac = (angleDeg - RADAR_MIN_ANGLE) / span;
        int lane = (int)floor(frac * 3.0f);
        if (lane < 0) lane = 0;
        if (lane > 2) lane = 2;
        return lane;
    }

    // Same polar -> cartesian conversion and in-field test as
    // player-position.js's radarToXY()/inField() - deliberately kept in
    // lockstep with that file so the firmware and the UI never disagree
    // about what counts as "in the play area".
    static bool radarInField(int angleDeg, float distCm) {
        float rad = angleDeg * PI / 180.0f;
        float x = MASTER_X_CM - distCm * cos(rad);
        float y = distCm * sin(rad);
        return x >= 0.0f && x <= PLAY_WIDTH_CM && y >= DEPTH_MIN_CM && y <= DEPTH_MAX_CM;
    }

    void markSeen(int col) {
        lastSeenByLane[col] = millis();
    }

public:
    // Call once per HubWrapper::loop() - belt-and-braces release if the
    // lane holding the lock goes fully silent (mirrors player-position.js
    // _pruneTrail()'s timeout check). Safe to call unconditionally: every
    // path that sets activeLane (below) always calls markSeen() on it
    // first, so lastSeenByLane[activeLane] is guaranteed fresh at the
    // moment of acquisition.
    void tick() {
        if (activeLane == -1) return;
        if (millis() - lastSeenByLane[activeLane] > LOCK_TIMEOUT_MS) {
            activeLane = -1;
        }
    }

    // Feed every continuous per-lane distance reading through here (real
    // detection or not) to keep the lock's timeout fresh and to release it
    // the instant the locked lane genuinely stops detecting. Mirrors
    // _handleLaneDistance()'s "detecting" check in player-position.js.
    void noteLaneDistance(int col, float distCm) {
        markSeen(col);
        bool detecting = distCm < NO_ECHO_CM && distCm >= DEPTH_MIN_CM && distCm <= DEPTH_MAX_CM;

        if (activeLane == -1) {
            if (!detecting) return; // nothing locked and nothing worth locking onto
            activeLane = col;
        } else if (activeLane != col) {
            return; // a different lane already owns the lock - drop this reading
        } else if (!detecting) {
            activeLane = -1; // the locked lane just lost its detection - release
        }
    }

    // The radar is the absolute reference: an in-field reading (re)claims
    // the lock for whichever lane it falls under outright, same as
    // player-position.js's _handleRadar(). An out-of-field echo (the servo
    // sweeps wider than the play area actually spans) is ignored - not a
    // real detection, so it must never move the lock.
    void noteRadar(int angleDeg, float distCm) {
        if (distCm >= NO_ECHO_CM) return;
        if (!radarInField(angleDeg, distCm)) return;
        activeLane = radarLaneGuess(angleDeg);
        markSeen(activeLane);
    }

    // Call for every candidate whack (row > 0) BEFORE broadcasting/scoring
    // it. Returns true if `col` is allowed to register the hit right now.
    // Self-sufficient (doesn't require a prior noteLaneDistance() call) so
    // the very first whack of a fresh detection is never dropped just
    // because the distance stream hasn't caught up yet.
    bool admitWhack(int col) {
        markSeen(col);
        if (activeLane == -1) {
            activeLane = col;
        } else if (activeLane != col) {
            return false; // a different lane already owns the lock right now
        }
        return true;
    }

    int getActiveLane() const { return activeLane; }
};

#endif*/