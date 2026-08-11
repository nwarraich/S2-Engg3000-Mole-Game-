#ifndef INTERVAL_H
#define INTERVAL_H

#include <Arduino.h>

class Interval {
private:
    unsigned long interval;
    unsigned long lastTime;

public:
    Interval(unsigned long ms) {
        interval = ms;
        lastTime = millis();
    }

    // Returns true if the interval has passed
    bool check() {
        unsigned long now = millis();
        if (now - lastTime >= interval) {
            lastTime = now; // reset timer
            return true;
        }
        return false;
    }

    // Returns how much time is left (ms) before the next interval
    unsigned long timeLeft() {
        unsigned long now = millis();
        if (now - lastTime >= interval) return 0;
        return interval - (now - lastTime);
    }

    unsigned long getInterval() { return interval; }

    void setInterval(unsigned long ms) {
        interval = ms;
        reset();
    }

    void reset() {
        lastTime = millis();
    }
};

#endif
