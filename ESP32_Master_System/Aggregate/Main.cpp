#include "Main.h"

Main::Main()
  : client("MyGroup", "12345678")
{}

unsigned long lastHeartbeat = 0;
const unsigned long HEARTBEAT_INTERVAL_MS = 1000;

unsigned long lastDistanceSend = 0;
const unsigned long DISTANCE_INTERVAL_MS = 80;//150;

void Main::setup() {
    client.setup();
    detector.setup();
}

void Main::loop() {
    client.loop();

    // Only take a reading when it's this column's turn - keeps this
    // board's sensor from pinging at the same instant as the Hub's own
    // or the other Aggregate's (see HubWrapper.h's slot-schedule comment).
    if (client.consumeTurn(MY_COLUMN)) {
        TriggerEvent event;
        bool gotEvent = detector.update(event);

        // Send the Master a "fresh" reading ONLY when this call actually
        // took a new physical measurement, not on a call that bailed out
        // early - see PlayerDetector::hadFreshReading() and
        // ClientWrapper::sendFreshDistance() for why that distinction
        // matters (repeated stale readings used to be able to fake out the
        // Master's release hysteresis and drop this lane's lock while the
        // player hadn't moved, especially if a turn broadcast ever got lost
        // over WiFi and this board went a while without re-measuring).
        if (detector.hadFreshReading()) {
            client.sendFreshDistance(MY_COLUMN, detector.getLastDistance());
        }

        if (gotEvent) {
            if (event.type == EVENT_DEADZONE) {
                client.sendDeadzoneTrigger(MY_COLUMN, event.isDeadzone);
            }
            else if (event.type == EVENT_WHACK) {
                client.sendWhackTrigger(MY_COLUMN, event.row);
            }
        }
    }

    // Heartbeat so the Sensor Map tab can show this board as "active"
    unsigned long now = millis();
    if (now - lastHeartbeat >= HEARTBEAT_INTERVAL_MS) {
        lastHeartbeat = now;
        client.sendWhackTrigger(MY_COLUMN, 0); // row 0 = alive, no detection
    }

    // Continuous raw distance stream for the Sensor Map's exact-position dot -
    // reports the last measured value regardless of whose turn it is to
    // re-measure, so this isn't gated.
    if (now - lastDistanceSend >= DISTANCE_INTERVAL_MS) {
        lastDistanceSend = now;
        client.sendDistance(MY_COLUMN, detector.getLastDistance());
    }
}
/*#include "Main.h"

Main::Main()
  : client("MyGroup", "12345678")
{}

unsigned long lastHeartbeat = 0;
const unsigned long HEARTBEAT_INTERVAL_MS = 1000;

unsigned long lastDistanceSend = 0;
const unsigned long DISTANCE_INTERVAL_MS = 80;//150;

void Main::setup() {
    client.setup();
    detector.setup();
}

void Main::loop() {
    client.loop();

    // Only take a reading when it's this column's turn - keeps this
    // board's sensor from pinging at the same instant as the Hub's own
    // or the other Aggregate's (see HubWrapper.h's slot-schedule comment).
    if (client.consumeTurn(MY_COLUMN)) {
        TriggerEvent event;
        if (detector.update(event)) {
            if (event.type == EVENT_DEADZONE) {
                client.sendDeadzoneTrigger(MY_COLUMN, event.isDeadzone);
            }
            else if (event.type == EVENT_WHACK) {
                client.sendWhackTrigger(MY_COLUMN, event.row);
            }
        }
    }

    // Heartbeat so the Sensor Map tab can show this board as "active"
    unsigned long now = millis();
    if (now - lastHeartbeat >= HEARTBEAT_INTERVAL_MS) {
        lastHeartbeat = now;
        client.sendWhackTrigger(MY_COLUMN, 0); // row 0 = alive, no detection
    }

    // Continuous raw distance stream for the Sensor Map's exact-position dot -
    // reports the last measured value regardless of whose turn it is to
    // re-measure, so this isn't gated.
    if (now - lastDistanceSend >= DISTANCE_INTERVAL_MS) {
        lastDistanceSend = now;
        client.sendDistance(MY_COLUMN, detector.getLastDistance());
    }
}*/

/*#include "Main.h"

Main::Main()
  : client("MyGroup", "12345678")
{}

unsigned long lastHeartbeat = 0;
const unsigned long HEARTBEAT_INTERVAL_MS = 1000;

unsigned long lastDistanceSend = 0;
const unsigned long DISTANCE_INTERVAL_MS = 80;//150;

void Main::setup() {
    client.setup();
    detector.setup();
}

void Main::loop() {
    client.loop();

    TriggerEvent event;
    if (detector.update(event)) {
        if (event.type == EVENT_DEADZONE) {
            client.sendDeadzoneTrigger(MY_COLUMN, event.isDeadzone);
        }
        else if (event.type == EVENT_WHACK) {
            client.sendWhackTrigger(MY_COLUMN, event.row);
        }
    }

    // Heartbeat so the Sensor Map tab can show this board as "active"
    unsigned long now = millis();
    if (now - lastHeartbeat >= HEARTBEAT_INTERVAL_MS) {
        lastHeartbeat = now;
        client.sendWhackTrigger(MY_COLUMN, 0); // row 0 = alive, no detection
    }

    // Continuous raw distance stream for the Sensor Map's exact-position dot
    if (now - lastDistanceSend >= DISTANCE_INTERVAL_MS) {
        lastDistanceSend = now;
        client.sendDistance(MY_COLUMN, detector.getLastDistance());
    }
}*/
/*#include "Main.h"

Main::Main()
  : client("MyGroup", "12345678")
{}

unsigned long lastHeartbeat = 0;
const unsigned long HEARTBEAT_INTERVAL_MS = 1000;

void Main::setup() {
    client.setup();
    detector.setup();
}

void Main::loop() {
    client.loop();


    TriggerEvent event;
    if (detector.update(event)) {
        if (event.type == EVENT_DEADZONE) {
            // Sends "<col>,DEADZONE_TRUE" or "<col>,DEADZONE_FALSE" to Hub
            client.sendDeadzoneTrigger(MY_COLUMN, event.isDeadzone);
        }
        else if (event.type == EVENT_WHACK) {
            // Sends "<col>,<row>" to Hub
            client.sendWhackTrigger(MY_COLUMN, event.row);
        }
    }

    // Heartbeat so the Sensor Map tab can show this board as "active"
    unsigned long now = millis();
    if (now - lastHeartbeat >= HEARTBEAT_INTERVAL_MS) {
        lastHeartbeat = now;
        client.sendWhackTrigger(MY_COLUMN, 0); // row 0 = alive, no detection
    }
    
    //TriggerEvent event;
   // if (detector.update(event)) {
  //      client.sendWhackTrigger(MY_COLUMN, event.row);
  //  }
}*/