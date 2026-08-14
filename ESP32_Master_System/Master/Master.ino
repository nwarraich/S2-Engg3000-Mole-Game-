#include "HubWrapper.h"
#include "PlayerDetector.h"

HubWrapper hub("MyGroup", "12345678");
PlayerDetector detector;

// The Hub acts as Column 1 (Middle)
const int MY_COLUMN = 1; 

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
}