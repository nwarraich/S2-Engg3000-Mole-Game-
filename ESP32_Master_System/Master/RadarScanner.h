/*#ifndef RADARSCANNER_H
#define RADARSCANNER_H

#include <Arduino.h>
#include <ESP32Servo.h>
#include "Interval.h"

// Servo-swept ultrasonic "radar" - lives ONLY on the Master/Hub board.
//
// This is a second, independent ultrasonic sensor mounted on a small hobby
// servo. It continuously sweeps a ~150 degree arc in front of the wall and
// takes a distance reading at every step, so the Sensor Map tab can draw a
// classic sweeping radar display underneath the 3-lane grid.
//
// It is deliberately NOT a replacement for the 3 fixed per-lane sensors -
// those are what actually drive gameplay (whack/deadzone triggers). The
// radar is a cross-check: because it sweeps the full width of the play
// area from one physical point on the Hub, it can help verify *which*
// lane a player is really standing in when the three fixed sensors
// disagree (e.g. someone straddling a lane boundary), and it lays the
// groundwork for a future "moving target" mode that would need to track
// a player continuously across all three lanes rather than lane-by-lane.
//
// Simplification worth flagging: this reads distance immediately after
// commanding the next angle, with no settle delay, so at fast sweep
// speeds the reported angle can lag slightly behind the servo's true
// position. That blur is an accepted trade-off to keep the Hub's
// loop() - which also has to service the WebSocket server and the
// ESP-NOW slot schedule for the other two lanes - non-blocking.
class RadarScanner {
private:
    uint8_t servoPin;
    uint8_t trigPin;
    uint8_t echoPin;
    Servo sweepServo;

    // Keep a few degrees clear of 0/180 - most SG90-class servos are
    // mechanically noisy/inaccurate right at their end stops.
    static const int MIN_ANGLE = 15;
    static const int MAX_ANGLE = 165;
    static const int STEP_DEG = 3;

    // Time between sweep steps. Long enough that a 3 degree step is a
    // believable amount of servo travel, and long enough to comfortably
    // cover the sensor's own 20ms pulseIn() timeout.
    Interval stepTimer{45};

    int currentAngle = MIN_ANGLE;
    int direction = 1; // +1 sweeping toward MAX_ANGLE, -1 sweeping back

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

        // Matches ESP32Servo's recommended setup for standard 50Hz hobby
        // servos (e.g. SG90) with a 500-2400us pulse range.
        sweepServo.setPeriodHertz(50);
        sweepServo.attach(servoPin, 500, 2400);
        sweepServo.write(currentAngle);
    }

    // Call every loop(). Returns true (at most once every stepTimer
    // interval) when a new angle/distance sample is ready, filling
    // outAngleDeg / outDistanceCm.
    bool update(int &outAngleDeg, float &outDistanceCm) {
        if (!stepTimer.check()) return false;

        sweepServo.write(currentAngle);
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

#endif*/
#ifndef RADARSCANNER_H
#define RADARSCANNER_H

#include <Arduino.h>
#include "Interval.h"

// Servo-swept ultrasonic "radar" - lives ONLY on the Master/Hub board.
//
// This is a second, independent ultrasonic sensor mounted on a small hobby
// servo. It continuously sweeps a ~150 degree arc in front of the wall and
// takes a distance reading at every step, so the Sensor Map tab can draw a
// classic sweeping radar display underneath the 3-lane grid.
//
// It is deliberately NOT a replacement for the 3 fixed per-lane sensors -
// those are what actually drive gameplay (whack/deadzone triggers). The
// radar is a cross-check: because it sweeps the full width of the play
// area from one physical point on the Hub, it can help verify *which*
// lane a player is really standing in when the three fixed sensors
// disagree, and it lays the groundwork for a future "moving target" mode.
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
    static const int STEP_DEG = 5; //3

    // Standard 50Hz hobby-servo signal, 500-2400us pulse range (SG90-class).
    static const int SERVO_FREQ_HZ = 50;
    static const int SERVO_RES_BITS = 16;
    static const int SERVO_MIN_US = 500;
    static const int SERVO_MAX_US = 2400;

    // Time between sweep steps. Long enough that a 3 degree step is a
    // believable amount of servo travel, and long enough to comfortably
    // cover the sensor's own 20ms pulseIn() timeout.
    Interval stepTimer{20}; //{45};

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

    // Call every loop(). Returns true (at most once every stepTimer
    // interval) when a new angle/distance sample is ready, filling
    // outAngleDeg / outDistanceCm.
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
