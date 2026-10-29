#include "HubWrapper.h"
#include "PlayerDetector.h"
#include "RadarScanner.h"

HubWrapper hub("MyGroup", "12345678");
PlayerDetector detector;

// Servo-swept second ultrasonic sensor ("motor sensor"), Master-only - see
// RadarScanner.h for why this lives here instead of on an Aggregate board.
// Pins chosen to avoid the ones already used by PlayerDetector.h (trig=5,
// echo=18, LEDs=4/16/17) and the ESP32's reserved/strapping pins.
RadarScanner radar(/*servoPin=*/13, /*trigPin=*/25, /*echoPin=*/26); //25 trig 26 echo

// The Hub acts as Column 1 (Middle)
const int MY_COLUMN = 1;

unsigned long lastHeartbeat = 0;
const unsigned long HEARTBEAT_INTERVAL_MS = 1000;

unsigned long lastDistanceSend = 0;
const unsigned long DISTANCE_INTERVAL_MS = 80;//150;

void setup() {
    hub.setup();
    detector.setup();
    radar.setup();
}

void loop() {
    hub.loop();

    // Only take a reading when it's this column's turn - keeps this
    // board's own sensor from pinging at the same instant as the
    // Aggregates' sensors (see HubWrapper's slot-schedule comment).
    if (hub.consumeTurn(MY_COLUMN)) {
        TriggerEvent event;
        bool gotEvent = detector.update(event);

        // Feed the lock arbiter ONLY when this call actually took a new
        // physical measurement, not on a call that bailed out early - see
        // PlayerDetector::hadFreshReading() and HubWrapper::noteFreshDistance()
        // for why that distinction matters (repeated stale readings used to
        // be able to fake out the release hysteresis and drop the lock
        // while the player hadn't moved).
        if (detector.hadFreshReading()) {
            hub.noteFreshDistance(MY_COLUMN, detector.getLastDistance());
        }

        if (gotEvent) {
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

    // Continuous raw distance stream for the Sensor Map's exact-position dot -
    // reports the last measured value regardless of whose turn it is to
    // re-measure, so this isn't gated.
    if (now - lastDistanceSend >= DISTANCE_INTERVAL_MS) {
        lastDistanceSend = now;
        hub.broadcastDistance(MY_COLUMN, detector.getLastDistance());
    }

    // Motor/radar sweep step - only on its own dedicated slot (see
    // HubWrapper's RADAR_SLOT comment), same cross-talk protection the 3
    // lane sensors get. This never touches the lane lock - see
    // HubWrapper::broadcastRadar()'s comment. Purely a monitor.html stream.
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

    // Only take a reading when it's this column's turn - keeps this
    // board's own sensor from pinging at the same instant as the
    // Aggregates' sensors (see HubWrapper's slot-schedule comment).
    if (hub.consumeTurn(MY_COLUMN)) {
        TriggerEvent event;
        bool gotEvent = detector.update(event);

        // Feed the lock arbiter ONLY when this call actually took a new
        // physical measurement, not on a call that bailed out early - see
        // PlayerDetector::hadFreshReading() and HubWrapper::noteFreshDistance()
        // for why that distinction matters (repeated stale readings used to
        // be able to fake out the release hysteresis and drop the lock
        // while the player hadn't moved).
        if (detector.hadFreshReading()) {
            hub.noteFreshDistance(MY_COLUMN, detector.getLastDistance());
        }

        if (gotEvent) {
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

    // Continuous raw distance stream for the Sensor Map's exact-position dot -
    // reports the last measured value regardless of whose turn it is to
    // re-measure, so this isn't gated.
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

unsigned long lastDistanceSend = 0;
const unsigned long DISTANCE_INTERVAL_MS = 80;//150;

void setup() {
    hub.setup();
    detector.setup();
}

void loop() {
    hub.loop();

    // Only take a reading when it's this column's turn - keeps this
    // board's own sensor from pinging at the same instant as the
    // Aggregates' sensors (see HubWrapper's slot-schedule comment).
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

    // Continuous raw distance stream for the Sensor Map's exact-position dot -
    // reports the last measured value regardless of whose turn it is to
    // re-measure, so this isn't gated.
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