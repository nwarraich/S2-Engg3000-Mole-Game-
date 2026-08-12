#ifndef MAIN_H
#define MAIN_H

#include "ClientWrapper.h"
#include "PlayerDetector.h"

class Main {
private:
    ClientWrapper client;
    PlayerDetector detector;

    // -------------------------------------------------------------
    // CHANGE MY_COLUMN FOR EACH AGGREGATE BOARD BEFORE UPLOADING:
    // Left Aggregate -> 0
    // Right Aggregate -> 2
    // -------------------------------------------------------------
    const int MY_COLUMN = 0;

public:
    Main();
    void setup();
    void loop();
};

#endif