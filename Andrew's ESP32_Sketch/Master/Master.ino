#include "HubWrapper.h"
#include "PlayerDetector.h"

HubWrapper hub("MyGroup", "12345678");
PlayerDetector detector;

// The Hub acts as Column 0 (Left)
const int MY_COLUMN = 0; 

void setup() {
    hub.setup();
    detector.setup();
}

void loop() {
    hub.loop();

    TriggerEvent event;
    if (detector.update(event)) {
        // Send local detection event using the designated column index
        hub.broadcastWhackTrigger(MY_COLUMN, event.row);
    }
}