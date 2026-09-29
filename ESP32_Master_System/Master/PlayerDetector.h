#ifndef PLAYERDETECTOR_H
#define PLAYERDETECTOR_H
 
#include <stdint.h>
#include <Arduino.h>
#include "Interval.h"
 
enum EventType {
    EVENT_WHACK,
    EVENT_DEADZONE
};
 
struct TriggerEvent {
    int row; // 1, 2, or 3
    EventType type;
    bool isDeadzone = false;
 
};
 
class PlayerDetector {
private:
    uint8_t trigPin = 5;
    uint8_t echoPin = 18;
 
    uint8_t red = 4;
    uint8_t yellow = 16;
    uint8_t green = 17;
 
    unsigned long lastSendTime = 0;
 
    bool lastDeadzoneState = false;
 
    float lastDistance = 999.0; // most recent raw reading, for continuous streaming
 
    // Which row (1/2/3), if any, the last reading resolved to. 0 = none.
    // Used by getRowFromDistance() below to apply hysteresis at the
    // internal row boundaries (100cm, 140cm) - see the comment there for
    // why this exists.
    int lastRow = 0;
 
    // Set by update() below: true only on a call that actually took a new
    // physical measurement, false when update() bailed out early because
    // checkInterval hadn't elapsed yet. See hadFreshReading() for why the
    // caller needs to know the difference.
    bool freshReading = false;
 
public:
    Interval checkInterval = Interval(60);
 
    void setup() {
        pinMode(trigPin, OUTPUT);
        pinMode(echoPin, INPUT);
 
        // LED pins
        pinMode(red, OUTPUT);
        pinMode(yellow, OUTPUT);
        pinMode(green, OUTPUT);
    }
 
    float measureDistance(uint8_t trig, uint8_t echo) {
        digitalWrite(trig, LOW);
        delayMicroseconds(2);
        digitalWrite(trig, HIGH);
        delayMicroseconds(10);
        digitalWrite(trig, LOW);
 
        long duration = pulseIn(echo, HIGH, 20000);
        if (duration == 0) return 999.0;
        return duration * 0.0343 / 2.0;
    }
 
    // Raw last-measured distance, for continuous position streaming
    float getLastDistance() {
        return lastDistance;
    }
 
    // True only right after an update() call that actually took a new
    // physical measurement (as opposed to one that returned early because
    // checkInterval hadn't elapsed). The caller (Master.ino) uses this to
    // decide whether it's safe to feed this reading into LaneArbiter -
    // see Master.ino's comment on why that distinction matters: without
    // it, the same single reading could get counted more than once by the
    // lock's release hysteresis just because it got asked about again
    // before a new one was actually taken.
    bool hadFreshReading() const {
        return freshReading;
    }
 
    // Turns a raw distance reading into one of 3 "rows" (near/mid/far
    // bands within THIS lane's own sensor range), which is what actually
    // decides which of the 9 holes on the game board gets whacked
    // (holeIndex = (row-1)*3 + col). The lane-vs-lane arbitration in
    // LaneArbiter only ever protected which COLUMN gets to register a
    // detection - it has no idea about rows at all, since row is decided
    // entirely locally on each board before the event is ever sent to the
    // Master. So even after that fix, a player standing still right near
    // a row boundary (e.g. ~100cm, ~140cm) would have the reading jitter
    // by a couple of cm from ultrasonic noise, flip which side of the
    // boundary it's on every ~60-140ms, and the hammer would keep jumping
    // between two holes IN THE SAME LANE even though the lane lock itself
    // was rock solid. That's exactly what was still happening.
    //
    // Fix: hysteresis (a Schmitt trigger) on the two internal boundaries
    // only (100cm between row 1/2, 140cm between row 2/3). Once a reading
    // has settled into a row, the distance has to clear the boundary by
    // HYSTERESIS_CM in the new direction before the row is allowed to
    // change - a reading that's merely drifting back and forth across the
    // exact boundary line no longer flips the row back and forth with it.
    // The deadzone edge (60cm) and the far edge (200cm) are intentionally
    // left as hard cutoffs - those trigger the "too close" alarm / "not
    // detecting at all", which should react immediately either way.
    int getRowFromDistance(float d) {
        // Reset all LEDs first so only one turns on at a time
        digitalWrite(red, LOW);
        digitalWrite(yellow, LOW);
        digitalWrite(green, LOW);
 
        if (d < 0) { lastRow = -2; return -2; }
        if (d < 60.0) { lastRow = -1; return -1; }
 
        int rowRaw;
        if (d < 100.0) rowRaw = 1;
        else if (d < 140.0) rowRaw = 2;
        else if (d < 200.0) rowRaw = 3;
        else rowRaw = 0;
 
        static const float HYSTERESIS_CM = 8.0f;
        int row = rowRaw;
        if (lastRow >= 1 && rowRaw >= 1 && abs(rowRaw - lastRow) == 1) {
            int lowerRow = (lastRow < rowRaw) ? lastRow : rowRaw;
            float boundary = (lowerRow == 1) ? 100.0f : 140.0f;
            if (fabs(d - boundary) < HYSTERESIS_CM) {
                row = lastRow; // hasn't cleared the boundary by enough yet - hold
            }
        }
 
        if (row == 1) digitalWrite(red, HIGH);
        else if (row == 2) digitalWrite(yellow, HIGH);
        else if (row == 3) digitalWrite(green, HIGH);
 
        lastRow = row;
        return row;
    }
 
    bool update(TriggerEvent &event) {
        freshReading = false;
        if (!checkInterval.check()) return false;
 
        float dist = measureDistance(trigPin, echoPin);
        lastDistance = dist;
        freshReading = true;
        int currentRow = getRowFromDistance(dist);
 
        bool inDeadzone = (currentRow == -1);
 
        if (inDeadzone != lastDeadzoneState) {
            lastDeadzoneState = inDeadzone;
            event.type = EVENT_DEADZONE;
            event.isDeadzone = inDeadzone;
            return true;
        }
 
        if (currentRow > 0) {
            unsigned long now = millis();
            if (now - lastSendTime >= 140) {
                lastSendTime = now;
                event.row = currentRow;
                event.type = EVENT_WHACK;
                return true;
            }
        }
 
        return false;
    }
};
 
#endif

/*#ifndef PLAYERDETECTOR_H
#define PLAYERDETECTOR_H

#include <stdint.h>
#include <Arduino.h>
#include "Interval.h"

enum EventType {
    EVENT_WHACK,
    EVENT_DEADZONE
};

struct TriggerEvent {
    int row; // 1, 2, or 3
    EventType type;
    bool isDeadzone = false;
    
};

class PlayerDetector {
private:
    uint8_t trigPin = 5; 
    uint8_t echoPin = 18;

    uint8_t red = 4;
    uint8_t yellow = 16;
    uint8_t green = 17;

    unsigned long lastSendTime = 0;
    
    bool lastDeadzoneState = false;

    float lastDistance = 999.0; // most recent raw reading, for continuous streaming

public:
    Interval checkInterval = Interval(60); 

    void setup() {
        pinMode(trigPin, OUTPUT);
        pinMode(echoPin, INPUT);

        // LED pins
        pinMode(red, OUTPUT);
        pinMode(yellow, OUTPUT);
        pinMode(green, OUTPUT);
    }

    float measureDistance(uint8_t trig, uint8_t echo) {
        digitalWrite(trig, LOW);
        delayMicroseconds(2);
        digitalWrite(trig, HIGH);
        delayMicroseconds(10);
        digitalWrite(trig, LOW);
        
        long duration = pulseIn(echo, HIGH, 20000); 
        if (duration == 0) return 999.0;
        return duration * 0.0343 / 2.0; 
    }

    // Raw last-measured distance, for continuous position streaming
    float getLastDistance() {
        return lastDistance;
    }

    int getRowFromDistance(float d) {
        // Reset all LEDs first so only one turns on at a time
        digitalWrite(red, LOW);
        digitalWrite(yellow, LOW);
        digitalWrite(green, LOW);
        //if (d > 360.0) return 0;
        if (d < 0) return -2;

        if (d < 60.0) return -1;
        if (d < 100.0) {
            digitalWrite(red, HIGH);
            return 1;
        }
        if (d < 140.0) {
            digitalWrite(yellow, HIGH);
            return 2;
        }
        if (d < 200.0) {
            digitalWrite(green, HIGH);
            return 3;
        }
        return 0;
    }

    bool update(TriggerEvent &event) {
        if (!checkInterval.check()) return false;

        float dist = measureDistance(trigPin, echoPin);
        lastDistance = dist;
        int currentRow = getRowFromDistance(dist);

        bool inDeadzone = (currentRow == -1);

        if (inDeadzone != lastDeadzoneState) {
            lastDeadzoneState = inDeadzone;
            event.type = EVENT_DEADZONE;
            event.isDeadzone = inDeadzone;
            return true;
        }

        if (currentRow > 0) {
            unsigned long now = millis();
            if (now - lastSendTime >= 140) {
                lastSendTime = now;
                event.row = currentRow;
                event.type = EVENT_WHACK;
                return true;
            }
        }

        return false;
    }
};

#endif*/
/*#ifndef PLAYERDETECTOR_H
#define PLAYERDETECTOR_H

#include <stdint.h>
#include <Arduino.h>
#include "Interval.h"

enum EventType {
    EVENT_WHACK,
    EVENT_DEADZONE
};

struct TriggerEvent {
    int row; // 1, 2, or 3
    EventType type;
    bool isDeadzone = false;
    
};

class PlayerDetector {
private:
    uint8_t trigPin = 5; 
    uint8_t echoPin = 18;

    uint8_t red = 4;
    uint8_t yellow = 16;
    uint8_t green = 17;

    unsigned long lastSendTime = 0;
    
    bool lastDeadzoneState = false;

    float lastDistance = 999.0; // most recent raw reading, for continuous streaming

public:
    Interval checkInterval = Interval(60); 

    void setup() {
        pinMode(trigPin, OUTPUT);
        pinMode(echoPin, INPUT);

        // LED pins
        pinMode(red, OUTPUT);
        pinMode(yellow, OUTPUT);
        pinMode(green, OUTPUT);
    }

    float measureDistance(uint8_t trig, uint8_t echo) {
        digitalWrite(trig, LOW);
        delayMicroseconds(2);
        digitalWrite(trig, HIGH);
        delayMicroseconds(10);
        digitalWrite(trig, LOW);
        
        long duration = pulseIn(echo, HIGH, 20000); 
        if (duration == 0) return 999.0;
        return duration * 0.0343 / 2.0; 
    }

    // Raw last-measured distance, for continuous position streaming
    float getLastDistance() {
        return lastDistance;
    }

    int getRowFromDistance(float d) {
        // Reset all LEDs first so only one turns on at a time
        digitalWrite(red, LOW);
        digitalWrite(yellow, LOW);
        digitalWrite(green, LOW);
        //if (d > 360.0) return 0;
        if (d < 0) return -2;

        if (d < 60.0) return -1;
        if (d < 100.0) {
            digitalWrite(red, HIGH);
            return 1;
        }
        if (d < 140.0) {
            digitalWrite(yellow, HIGH);
            return 2;
        }
        if (d < 190.0) {
            digitalWrite(green, HIGH);
            return 3;
        }
        return 0;
    }

    bool update(TriggerEvent &event) {
        if (!checkInterval.check()) return false;

        float dist = measureDistance(trigPin, echoPin);
        lastDistance = dist;
        int currentRow = getRowFromDistance(dist);

        bool inDeadzone = (currentRow == -1);

        if (inDeadzone != lastDeadzoneState) {
            lastDeadzoneState = inDeadzone;
            event.type = EVENT_DEADZONE;
            event.isDeadzone = inDeadzone;
            return true;
        }

        if (currentRow > 0) {
            unsigned long now = millis();
            if (now - lastSendTime >= 140) {
                lastSendTime = now;
                event.row = currentRow;
                event.type = EVENT_WHACK;
                return true;
            }
        }
        Serial.println(millis());

        return false;
    }
};

#endif*/
/*#ifndef PLAYERDETECTOR_H
#define PLAYERDETECTOR_H

#include <stdint.h>
#include <Arduino.h>
#include "Interval.h"

enum EventType {
    EVENT_WHACK,
    EVENT_DEADZONE
};

struct TriggerEvent {
    int row; // 1, 2, or 3
    EventType type;
    bool isDeadzone = false;
    
};

class PlayerDetector {
private:
    uint8_t trigPin = 5; 
    uint8_t echoPin = 18;

    uint8_t red = 4;
    uint8_t yellow = 16;
    uint8_t green = 17;

    unsigned long lastSendTime = 0;
    
    bool lastDeadzoneState = false;

public:
    Interval checkInterval = Interval(10); 

    void setup() {
        pinMode(trigPin, OUTPUT);
        pinMode(echoPin, INPUT);

        // LED pins
        pinMode(red, OUTPUT);
        pinMode(yellow, OUTPUT);
        pinMode(green, OUTPUT);
    }

    float measureDistance(uint8_t trig, uint8_t echo) {
        digitalWrite(trig, LOW);
        delayMicroseconds(2);
        digitalWrite(trig, HIGH);
        delayMicroseconds(10);
        digitalWrite(trig, LOW);
        
        long duration = pulseIn(echo, HIGH, 20000); 
        if (duration == 0) return 999.0;
        return duration * 0.0343 / 2.0; 
    }

    int getRowFromDistance(float d) {
        // Reset all LEDs first so only one turns on at a time
        digitalWrite(red, LOW);
        digitalWrite(yellow, LOW);
        digitalWrite(green, LOW);
        //if (d > 360.0) return 0;
        if (d < 0) return -2;

        if (d < 60.0) return -1;
        if (d < 100.0) {
            digitalWrite(red, HIGH);
            return 1;
        }
        if (d < 140.0) {
            digitalWrite(yellow, HIGH);
            return 2;
        }
        if (d < 190.0) {
            digitalWrite(green, HIGH);
            return 3;
        }
        return 0;
    }

    bool update(TriggerEvent &event) {
        if (!checkInterval.check()) return false;

        float dist = measureDistance(trigPin, echoPin);
        int currentRow = getRowFromDistance(dist);

        bool inDeadzone = (currentRow == -1);

        if (inDeadzone != lastDeadzoneState) {
            lastDeadzoneState = inDeadzone;
            event.type = EVENT_DEADZONE;
            event.isDeadzone = inDeadzone;
            return true;
        }

        if (currentRow > 0) {
            unsigned long now = millis();
            if (now - lastSendTime >= 140) {
                lastSendTime = now;
                event.row = currentRow;
                event.type = EVENT_WHACK;
                return true;
            }
        }
        Serial.println(millis());

        return false;
    }
};

#endif*/