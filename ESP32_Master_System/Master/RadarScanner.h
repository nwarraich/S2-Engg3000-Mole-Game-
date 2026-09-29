#ifndef RADARSCANNER_H
#define RADARSCANNER_H

#include <Arduino.h>
#include "Interval.h"

// Servo-swept ultrasonic "radar" - lives ONLY on the Master/Hub board.
//
// This is a second, independent ultrasonic sensor mounted on a small hobby
// servo. It continuously sweeps a ~150 degree arc in front of the wall and
// takes a distance reading at every step, so the monitor page can draw a
// sweeping radar display and derive which way a player is moving across
// the lanes.
//
// Deliberately NOT a replacement for the 3 fixed per-lane sensors - those
// are what actually drive gameplay (whack/deadzone triggers, and the lane
// lock in LaneArbiter.h). This sensor's readings never reach LaneArbiter
// at all - see HubWrapper::broadcastRadar(). It's a diagnostic/monitor-only
// stream.
//
// Drives the servo directly with the ESP32's built-in LEDC PWM peripheral
// (ledcAttach/ledcWrite) instead of a servo library - zero third-party
// dependency, nothing extra for anyone on the team to install.
class RadarScanner {
private:
    uint8_t servoPin;
    uint8_t trigPin;
    uint8_t echoPin;

    // Keep a few degrees clear of 0/180 - most SG90-class servos are
    // mechanically noisy/inaccurate right at their end stops.
    static const int MIN_ANGLE = 15;
    static const int MAX_ANGLE = 165;
    static const int STEP_DEG = 15;

    // Standard 50Hz hobby-servo signal, 500-2400us pulse range (SG90-class).
    static const int SERVO_FREQ_HZ = 50;
    static const int SERVO_RES_BITS = 16;
    static const int SERVO_MIN_US = 500;
    static const int SERVO_MAX_US = 2400;

    // Time between sweep steps. Long enough that a 5 degree step is a
    // believable amount of servo travel, and long enough to comfortably
    // cover the sensor's own 20ms pulseIn() timeout. This is ALSO gated by
    // HubWrapper's turn schedule (consumeRadarTurn()) so this sensor only
    // ever pings when it's genuinely its turn - see that method's comment
    // for why (cross-talk with the Hub's own lane-1 sensor otherwise).
    Interval stepTimer{20};

    int currentAngle = MIN_ANGLE;
    int direction = 1; // +1 sweeping toward MAX_ANGLE, -1 sweeping back

    void writeServoAngle(int angleDeg) {
        long pulseUs = map(angleDeg, 0, 180, SERVO_MIN_US, SERVO_MAX_US);
        uint32_t maxDuty = (1UL << SERVO_RES_BITS) - 1;
        // 20000us = one 50Hz period - pulseUs as a fraction of that period,
        // scaled to the PWM channel's duty range.
        uint32_t duty = (uint32_t)((pulseUs / 20000.0) * maxDuty);
        ledcWrite(servoPin, duty);
    }

    float measurePulse() {
        digitalWrite(trigPin, LOW);
        delayMicroseconds(2);
        digitalWrite(trigPin, HIGH);
        delayMicroseconds(10);
        digitalWrite(trigPin, LOW);

        long duration = pulseIn(echoPin, HIGH, 20000);
        if (duration == 0) return 999.0; // no echo within range/timeout
        return duration * 0.0343 / 2.0;
    }

public:
    RadarScanner(uint8_t servoPin, uint8_t trigPin, uint8_t echoPin)
        : servoPin(servoPin), trigPin(trigPin), echoPin(echoPin) {}

    void setup() {
        pinMode(trigPin, OUTPUT);
        pinMode(echoPin, INPUT);

        ledcAttach(servoPin, SERVO_FREQ_HZ, SERVO_RES_BITS);
        writeServoAngle(currentAngle);
    }

    // Call every loop(), gated by HubWrapper::consumeRadarTurn() so it only
    // actually steps/pings on its own dedicated slot. Returns true (at most
    // once per call, only when it was actually this sensor's turn AND the
    // step timer had elapsed) when a new angle/distance sample is ready,
    // filling outAngleDeg / outDistanceCm.
    bool update(int &outAngleDeg, float &outDistanceCm) {
        if (!stepTimer.check()) return false;

        writeServoAngle(currentAngle);
        outDistanceCm = measurePulse();
        outAngleDeg = currentAngle;

        currentAngle += direction * STEP_DEG;
        if (currentAngle >= MAX_ANGLE) {
            currentAngle = MAX_ANGLE;
            direction = -1;
        } else if (currentAngle <= MIN_ANGLE) {
            currentAngle = MIN_ANGLE;
            direction = 1;
        }

        return true;
    }
};

#endif