#include "Main.h"

Main::Main()
  : client("MyGroup", "12345678")
{}

void Main::setup() {
    client.setup();
    detector.setup();
}

void Main::loop() {
    client.loop();


    TriggerEvent event;
    if (detector.update(event)) {
        // 1. Always notify the frontend/hub about the current deadzone status
        client.broadcastDeadzone(event.isDeadzone);

        // 2. Only send a whack trigger if NOT in the deadzone and row is valid
        if (!event.isDeadzone && event.row > 0) {
            client.sendWhackTrigger(MY_COLUMN, event.row);
        }
    }
    //TriggerEvent event;
   // if (detector.update(event)) {
  //      client.sendWhackTrigger(MY_COLUMN, event.row);
  //  }
}