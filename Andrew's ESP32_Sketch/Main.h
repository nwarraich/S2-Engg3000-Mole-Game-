#ifndef MAIN_H
#define MAIN_H

#include "ClientWrapper.h"
#include "PlayerDetector.h"

class Main {
private:
    ClientWrapper client;
    PlayerDetector detector;

public:
    Main();
    void setup();
    void loop();
};

#endif