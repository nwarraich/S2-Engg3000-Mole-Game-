#include "Main.h"

Main::Main()
  : client("Internet Connection Name", "Internet Password")
{}

void Main::setup() {
    client.setup();
    detector.setup();
}

void Main::loop() {
    client.loop();
    
    TriggerEvent event;
    if (detector.update(event)) {
        client.sendWhackTrigger(event.column, event.row);
    }
}