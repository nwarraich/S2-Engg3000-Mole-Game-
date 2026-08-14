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
        if (event.type == EVENT_DEADZONE) {
            // Sends "<col>,DEADZONE_TRUE" or "<col>,DEADZONE_FALSE" to Hub
            client.sendDeadzoneTrigger(MY_COLUMN, event.isDeadzone);
        }
        else if (event.type == EVENT_WHACK) {
            // Sends "<col>,<row>" to Hub
            client.sendWhackTrigger(MY_COLUMN, event.row);
        }
    }
    //TriggerEvent event;
   // if (detector.update(event)) {
  //      client.sendWhackTrigger(MY_COLUMN, event.row);
  //  }
}