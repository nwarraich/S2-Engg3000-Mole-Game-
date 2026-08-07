#ifndef PLAYERDETECTOR_H
#define PLAYERDETECTOR_H

#include <stdint.h>
#include <Arduino.h>
#include "Interval.h"

struct TriggerEvent {
    int column; // 0 = Left, 1 = Middle, 2 = Right
    int row;    // 1, 2, or 3
};

class PlayerDetector {
private:
    static const int NUM_SENSORS = 3;
    uint8_t trigPins[NUM_SENSORS] = {26, 18, 22}; // Left, Middle, Right
    uint8_t echoPins[NUM_SENSORS] = {25, 19, 23};
    
    int lastRowState[NUM_SENSORS] = {0, 0, 0};

public:
    Interval checkInterval = Interval(25); // Fast 25ms sampling

    void setup() {
        for (int i = 0; i < NUM_SENSORS; i++) {
            pinMode(trigPins[i], OUTPUT);
            pinMode(echoPins[i], INPUT);
        }
    }

    float measureDistance(uint8_t trig, uint8_t echo) {
        digitalWrite(trig, LOW);
        delayMicroseconds(2);
        digitalWrite(trig, HIGH);
        delayMicroseconds(10);
        digitalWrite(trig, LOW);
        
        // 20,000 µs timeout prevents loop blocking (~3.4m max distance)
        long duration = pulseIn(echo, HIGH, 20000); 
        if (duration == 0) return 999.0;
        return duration * 0.0343 / 2.0; // Distance in cm
    }

    // Map physical distance thresholds (cm) to grid Rows 1, 2, or 3
    int getRowFromDistance(float d) {
        if (d >= 10.0 && d < 100.0)  return 1; // Row 1 (Closest)
        if (d >= 100.0 && d < 200.0) return 2; // Row 2 (Middle)
        if (d >= 200.0 && d < 300.0) return 3; // Row 3 (Farthest)
        return 0;                            // No player/hand detected
    }

    bool update(TriggerEvent &event) {
        if (!checkInterval.check()) return false;

        for (int col = 0; col < NUM_SENSORS; col++) {
            float dist = measureDistance(trigPins[col], echoPins[col]);
            int currentRow = getRowFromDistance(dist);

// DEBUG: See raw readings for every sensor on every interval check
Serial.print("Col "); Serial.print(col); 
Serial.print(" Dist: "); Serial.print(dist); 
Serial.print(" cm -> Row: "); Serial.println(getRowFromDistance(dist));

            // Edge Trigger: Only send message on initial trigger state transition
            if (currentRow != lastRowState[col]) {
                lastRowState[col] = currentRow;
                
                if (currentRow > 0) {
                    event.column = col;
                    event.row = currentRow;
                    return true;
                }
            }
        }
        return false;
    }
};

#endif