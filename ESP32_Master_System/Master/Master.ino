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
}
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