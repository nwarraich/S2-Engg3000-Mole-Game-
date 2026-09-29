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
        Serial.println(millis());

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