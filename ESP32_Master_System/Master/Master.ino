#include "HubWrapper.h"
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