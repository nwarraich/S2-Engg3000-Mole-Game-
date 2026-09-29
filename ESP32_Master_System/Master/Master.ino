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

    // Sweep step for the radar cross-check display. This USED to run on
    // its own independent ~20ms timer, completely uncoupled from the slot
    // schedule above - which sounded harmless ("it's the Hub's own second
    // sensor, it doesn't need to wait its turn") but wasn't: the radar
    // sensor sits right next to the Hub's own lane-1 sensor on the same
    // enclosure, and ultrasonic pulses don't respect which pins they're
    // wired to - they travel through the air. Whenever the radar's ping
    // happened to land at nearly the same instant as lane 1's (or, less
    // often, an Aggregate's), the two echoes could cross-talk, which
    // showed up as lane 1's reading randomly jumping between "no echo"
    // and bogus distances even with nobody on the field. The radar now
    // gets its own dedicated slot in the same round-robin as the 3 lanes
    // (see HubWrapper::consumeRadarTurn()), so only one ultrasonic sensor
    // on the whole rig is ever pinging at a time. Trade-off: the radar
    // now only gets a turn once every 4 slots (~100ms) instead of every
    // ~20ms, so a full sweep pass takes a few seconds instead of well
    // under one - noticeably slower, but the readings are now real.
    if (hub.consumeRadarTurn()) {
        int radarAngle;
        float radarDistance;
        if (radar.update(radarAngle, radarDistance)) {
            hub.broadcastRadar(radarAngle, radarDistance);
        }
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