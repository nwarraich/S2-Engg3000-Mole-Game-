#ifndef PLAYERDETECTOR_H
#define PLAYERDETECTOR_H

#include <stdint.h>
#include <Arduino.h>
#include "Interval.h"

struct TriggerEvent {
    int column; // 1 = Middle, 2 = Right
    int row;    // 1, 2, or 3
};

class PlayerDetector {
private:
    static const int NUM_SENSORS = 2; // Middle & Right only
    
    // Middle Sensor on pins (18, 19), Right Sensor on pins (22, 23)
    uint8_t trigPins[NUM_SENSORS] = {18, 22}; 
    uint8_t echoPins[NUM_SENSORS] = {19, 23};
    
    int lastRowState[NUM_SENSORS] = {0, 0};

public:
    Interval checkInterval = Interval(25); 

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
        
        long duration = pulseIn(echo, HIGH, 20000); 
        if (duration == 0) return 999.0;
        return duration * 0.0343 / 2.0;
    }

    int getRowFromDistance(float d) {
        if (d >= 10.0 && d < 100.0)  return 1; 
        if (d >= 100.0 && d < 200.0) return 2; 
        if (d >= 200.0 && d < 300.0) return 3; 
        return 0;                            
    }

    bool update(TriggerEvent &event) {
        if (!checkInterval.check()) return false;

        for (int i = 0; i < NUM_SENSORS; i++) {
            float dist = measureDistance(trigPins[i], echoPins[i]);
            int currentRow = getRowFromDistance(dist);

            if (currentRow != lastRowState[i]) {
                lastRowState[i] = currentRow;
                
                if (currentRow > 0) {
                    // Index 0 maps to Column 1 (Middle)
                    // Index 1 maps to Column 2 (Right)
                    event.column = i + 1; 
                    event.row = currentRow;
                    return true;
                }
            }
        }
        return false;
    }
};

#endif