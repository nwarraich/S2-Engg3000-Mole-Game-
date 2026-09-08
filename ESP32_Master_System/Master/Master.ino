#include "HubWrapper.h"
#include "PlayerDetector.h"
#include "RadarScanner.h"

HubWrapper hub("MyGroup", "12345678");
PlayerDetector detector;

// Servo-swept second ultrasonic sensor, Master-only. See RadarScanner.h for
// why this lives here instead of on an Aggregate board.
// Pins chosen to avoid the ones already used above (trig=5, echo=18,
// red=4, yellow=16, green=17) and the ESP32's reserved/strapping pins.
RadarScanner radar(/*servoPin=*/13, /*trigPin=*/27, /*echoPin=*/34);

// The Hub acts as Column 1 (Middle)
const int MY_COLUMN = 1;

unsigned long lastHeartbeat = 0;
const unsigned long HEARTBEAT_INTERVAL_MS = 1000;

unsigned long lastDistanceSend = 0;
const unsigned long DISTANCE_INTERVAL_MS = 80;

void setup() {
    hub.setup();
    detector.setup();
    radar.setup();
}

void loop() {
    hub.loop(); // also advances/broadcasts the ping slot schedule now

    // Only take a reading when it's this column's turn - keeps the Hub's
    // sensor from pinging at the same instant as the aggregates' sensors.
    if (hub.consumeTurn(MY_COLUMN)) {
        TriggerEvent event;
        if (detector.update(event)) {
            if (event.type == EVENT_WHACK) {
                hub.broadcastWhackTrigger(MY_COLUMN, event.row);
            }
            else if (event.type == EVENT_DEADZONE) {
                hub.broadcastDeadzone(event.isDeadzone);
            }
        }
    }

    // Heartbeat so the Sensor Map tab can show this board as "active"
    unsigned long now = millis();
    if (now - lastHeartbeat >= HEARTBEAT_INTERVAL_MS) {
        lastHeartbeat = now;
        hub.broadcastWhackTrigger(MY_COLUMN, 0); // row 0 = alive, no detection
    }

    // Continuous raw distance stream for the Sensor Map's exact-position dot
    if (now - lastDistanceSend >= DISTANCE_INTERVAL_MS) {
        lastDistanceSend = now;
        hub.broadcastDistance(MY_COLUMN, detector.getLastDistance());
    }

    // Sweep step for the radar cross-check display. Independent of the
    // slot schedule above - this is the Hub's own second sensor, so it
    // never has to wait its turn.
    int radarAngle;
    float radarDistance;
    if (radar.update(radarAngle, radarDistance)) {
        hub.broadcastRadar(radarAngle, radarDistance);
    }
}
/*#include "HubWrapper.h"
#include "PlayerDetector.h"

HubWrapper hub("MyGroup", "12345678");
PlayerDetector detector;

// The Hub acts as Column 1 (Middle)
const int MY_COLUMN = 1;

unsigned long lastHeartbeat = 0;
const unsigned long HEARTBEAT_INTERVAL_MS = 1000;

unsigned long lastDistanceSend = 0;
const unsigned long DISTANCE_INTERVAL_MS = 80;//150;

void setup() {
    hub.setup();
    detector.setup();
}

void loop() {
    hub.loop();

    TriggerEvent event;
    if (detector.update(event)) {
        if (event.type == EVENT_WHACK) {
            hub.broadcastWhackTrigger(MY_COLUMN, event.row);
        }
        else if (event.type == EVENT_DEADZONE) {
            hub.broadcastDeadzone(event.isDeadzone);
        }
    }

    // Heartbeat so the Sensor Map tab can show this board as "active"
    unsigned long now = millis();
    if (now - lastHeartbeat >= HEARTBEAT_INTERVAL_MS) {
        lastHeartbeat = now;
        hub.broadcastWhackTrigger(MY_COLUMN, 0); // row 0 = alive, no detection
    }

    // Continuous raw distance stream for the Sensor Map's exact-position dot
    if (now - lastDistanceSend >= DISTANCE_INTERVAL_MS) {
        lastDistanceSend = now;
        hub.broadcastDistance(MY_COLUMN, detector.getLastDistance());
    }
}*/
/*#include "HubWrapper.h"
#include "PlayerDetector.h"

HubWrapper hub("MyGroup", "12345678");
PlayerDetector detector;

// The Hub acts as Column 1 (Middle)
const int MY_COLUMN = 1; 

unsigned long lastHeartbeat = 0;
const unsigned long HEARTBEAT_INTERVAL_MS = 1000;

void setup() {
    hub.setup();
    detector.setup();
}

void loop() {
    hub.loop();

    TriggerEvent event;
    if (detector.update(event)) {
        if (event.type == EVENT_WHACK) {
            hub.broadcastWhackTrigger(MY_COLUMN, event.row);
        }
        else if (event.type == EVENT_DEADZONE) {
            hub.broadcastDeadzone(event.isDeadzone);
        }
    }
    // Heartbeat so the Sensor Map tab can show this board as "active"
    unsigned long now = millis();
    if (now - lastHeartbeat >= HEARTBEAT_INTERVAL_MS) {
        lastHeartbeat = now;
        hub.broadcastWhackTrigger(MY_COLUMN, 0); // row 0 = alive, no detection
    }
}*/