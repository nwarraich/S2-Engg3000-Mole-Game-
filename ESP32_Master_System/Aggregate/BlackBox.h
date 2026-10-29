#ifndef BLACKBOX_H
#define BLACKBOX_H

// Flash "black box" for debugging freezes when no USB serial is attached.
// Saves a small snapshot to NVS flash (survives resets AND power loss).
//
//   BlackBox::begin();          // in setup(), right after Serial.begin()
//   BlackBox::save(free, minFree, maxBlock, wifiOrStations, tokenAgoMs);   // every ~30 s
//
// After a freeze/reboot, plug in USB and open Serial Monitor at 115200:
// begin() prints what the PREVIOUS run last recorded and why this boot happened.

#include <Arduino.h>
#include <Preferences.h>
#include <esp_system.h>

namespace BlackBox {

static Preferences prefs;

inline void begin() {
  prefs.begin("bbox", false);
  Serial.println();
  Serial.println("---- BLACK BOX: previous run (from flash) ----");
  Serial.printf("boots=%u  lastUptime=%lus  free=%u  minFree=%u  maxBlock=%u  wifi/stations=%d  tokenAgo=%lums\n",
                prefs.getUInt("boots", 0), prefs.getULong("up", 0),
                prefs.getUInt("free", 0), prefs.getUInt("minf", 0), prefs.getUInt("maxb", 0),
                prefs.getInt("wifi", -1), prefs.getULong("tok", 0));
  Serial.printf("THIS boot reset reason: %d  (1=power-on, 3=software, 4=panic, 12=watchdog, 15=brownout)\n",
                (int)esp_reset_reason());
  Serial.println("-----------------------------------------------");
  prefs.putUInt("boots", prefs.getUInt("boots", 0) + 1);
  prefs.putInt("rr", (int)esp_reset_reason());
}

inline void save(uint32_t freeHeap, uint32_t minFree, uint32_t maxBlock, int wifiOrStations, unsigned long tokenAgoMs) {
  prefs.putULong("up", millis() / 1000);
  prefs.putUInt("free", freeHeap);
  prefs.putUInt("minf", minFree);
  prefs.putUInt("maxb", maxBlock);
  prefs.putInt("wifi", wifiOrStations);
  prefs.putULong("tok", tokenAgoMs);
}

}  // namespace BlackBox

#endif