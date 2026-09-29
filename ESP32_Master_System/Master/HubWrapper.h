#ifndef HUBWRAPPER_H
#define HUBWRAPPER_H
 
#include <WiFi.h>
#include <WiFiUdp.h>
#include <WebSocketsServer.h>
#include <Arduino.h>
#include "Interval.h"
#include "LaneArbiter.h"
 
class HubWrapper {
private:
    const char* ssid;
    const char* password;
    WebSocketsServer webSocket;
    WiFiUDP udp;
    const uint16_t UDP_PORT = 4210;
    const uint16_t WS_PORT = 8080;
 
    // ESP32 AP's default subnet broadcast address - matches
    // ClientWrapper.h's hardcoded hubIP (192.168.4.1), same convention.
    const IPAddress broadcastAddr = IPAddress(192, 168, 4, 255);
 
    // Decides which lane is allowed to register a whack right now - see
    // LaneArbiter.h. All 3 lanes' whacks/distances (local + both
    // Aggregates', arriving via pollRemoteNodes()) funnel through the
    // broadcast* methods below, so this is the one place that needs to
    // know about it.
    LaneArbiter laneArbiter;
 
    // Diagnostic only - prints free heap every 30s so it's easy to tell,
    // on real hardware, whether a WiFi drop is heap exhaustion (free heap
    // trending down beforehand) or something else entirely, e.g. a
    // thermal/RF issue (heap stays flat right up to the drop).
    Interval heapLogTimer{30000};
 
    // Deadband for broadcastDistance() below - see that method for why.
    float lastSentDist[3] = {999.0f, 999.0f, 999.0f};
    unsigned long lastSentDistTime[3] = {0, 0, 0};
    static const unsigned long DIST_KEEPALIVE_MS = 500;
    static constexpr float DIST_DEADBAND_CM = 1.0f;
 
    // --- Sensor turn schedule -----------------------------------------
    // Nothing coordinated the 3 lanes' ultrasonic sensors before - each
    // board just pinged on its own independent timer, so their pulses
    // could (and did) land at overlapping instants and cross-talk, which
    // reads as a reading randomly jumping around even with nobody there.
    // This broadcasts a tiny "it's column N's turn" UDP packet to every
    // connected board on a fixed round-robin, so only one lane's sensor
    // is ever actually pinging at a time. Lost packets are safe - a board
    // just quietly skips that turn (see ClientWrapper::consumeTurn()).
    //
    // The radar (RadarScanner.h) needs the same cross-talk protection - it's
    // a second ultrasonic sensor sitting right next to the Hub's own lane-1
    // sensor on the same enclosure. The FIRST version of this gave it a 4th
    // slot in an even round-robin (0,1,2,radar,0,1,2,radar,...) - simple,
    // but it meant EVERY lane's own turn came around every 4 slots (100ms)
    // instead of every 3 (75ms), a permanent 25% slowdown of the exact 3
    // sensors that drive the lane lock. That's a real effect on lane
    // sensing even though the radar's readings themselves still never touch
    // LaneArbiter - and "shouldn't affect the lane lock at all" should mean
    // timing too, not just the arbitration logic.
    //
    // So instead the radar only gets ONE extra slot inserted after every
    // RADAR_CYCLE_LANES *full* lane cycles (0,1,2 all served), via the
    // repeating SLOT_PATTERN below, e.g. with RADAR_CYCLE_LANES=4:
    //   0,1,2, 0,1,2, 0,1,2, 0,1,2, RADAR | repeat
    // 3 out of every 4 lane cycles keep the original, untouched 75ms
    // cadence; only 1 in 4 is stretched by a single slot (100ms) to fit the
    // radar in. Average lane-cadence impact drops from a constant 25% to
    // roughly 6% - the radar sweeps noticeably slower as a result (a step
    // roughly every 325ms instead of 100ms), which is an acceptable trade
    // given it only needs to show a coarse left/right trend on the monitor
    // page, not a fast live sweep.
    static const unsigned long SLOT_DURATION_MS = 25;
    Interval slotTimer{SLOT_DURATION_MS};
    static const int NUM_LANES = 3;
    static const int RADAR_SLOT = 3;
    static const int RADAR_CYCLE_LANES = 4;
    static const int SLOT_PATTERN_LEN = NUM_LANES * RADAR_CYCLE_LANES + 1; // 13
    int8_t slotPattern[SLOT_PATTERN_LEN];
    int patternIndex = 0;
    int currentSlotColumn = 0;
    int slotSeq = 0;
    int lastHandledSeq = 0;
    bool haveHandledFirst = false;
 
    // Same bookkeeping as above, but for the radar's own dedicated slot -
    // it's a separate "subscriber" to the schedule so it needs its own
    // dedup state, exactly like the lane sensors' lastHandledSeq above.
    int radarLastHandledSeq = 0;
    bool radarHaveHandledFirst = false;
 
public:
    HubWrapper(const char* ssid, const char* password) 
        : ssid(ssid), password(password), webSocket(8080) {
        // Build the repeating slot pattern once: RADAR_CYCLE_LANES full
        // lane cycles (0,1,2 each) followed by one RADAR_SLOT - see the
        // class comment above tickSlotSchedule()'s declaration for why.
        int i = 0;
        for (int cycle = 0; cycle < RADAR_CYCLE_LANES; cycle++) {
            for (int lane = 0; lane < NUM_LANES; lane++) {
                slotPattern[i++] = lane;
            }
        }
        slotPattern[i++] = RADAR_SLOT;
    }
 
    void setup() {
        Serial.begin(115200);
 
        // Start ESP32 Access Point
        WiFi.mode(WIFI_AP);
        WiFi.softAP(ssid, password);
 
        Serial.println("\n🔥 ESP32 Hub AP Started!");
        Serial.print("Hub IP: ");
        Serial.println(WiFi.softAPIP()); // 192.168.4.1
 
        udp.begin(UDP_PORT);
        Serial.printf("UDP Listener running on port %u\n", UDP_PORT);
 
        webSocket.begin();
        webSocket.onEvent([this](uint8_t num, WStype_t type, uint8_t * payload, size_t length) {
            if (type == WStype_CONNECTED) {
                IPAddress ip = webSocket.remoteIP(num);
                Serial.printf("✅ Frontend connected! Client ID: %u | IP: %s\n", num, ip.toString().c_str());
            } else if (type == WStype_DISCONNECTED) {
                Serial.printf("❌ Frontend disconnected! Client ID: %u\n", num);
            }
        });
        Serial.printf("WebSocket Server ready for Vite frontend on ws://192.168.4.1:%u\n", WS_PORT);
    }
 
    void loop() {
        webSocket.loop();
        pollRemoteNodes();
        tickSlotSchedule();
        laneArbiter.tick(); // belt-and-braces lock release if a lane goes silent
 
        if (heapLogTimer.check()) {
            Serial.printf("[heap] free=%u minFree=%u uptimeSec=%lu\n",
                          ESP.getFreeHeap(), ESP.getMinFreeHeap(), millis() / 1000);
        }
    }
 
    // Returns true exactly once per slot when it's myColumn's turn - call
    // this from Master.ino to gate its own local PlayerDetector, exactly
    // like the Aggregates gate theirs via ClientWrapper::consumeTurn().
    bool consumeTurn(uint8_t myColumn) {
        if (currentSlotColumn != myColumn) return false;
        if (haveHandledFirst && slotSeq == lastHandledSeq) return false;
        lastHandledSeq = slotSeq;
        haveHandledFirst = true;
        return true;
    }
 
    // Same idea as consumeTurn(), but for the radar's own dedicated slot -
    // call this from Master.ino to gate RadarScanner::update() instead of
    // firing it on its own independent timer. See the RADAR_SLOT comment
    // above for why the radar needs this too, not just the 3 lanes.
    bool consumeRadarTurn() {
        if (currentSlotColumn != RADAR_SLOT) return false;
        if (radarHaveHandledFirst && slotSeq == radarLastHandledSeq) return false;
        radarLastHandledSeq = slotSeq;
        radarHaveHandledFirst = true;
        return true;
    }
 
    void broadcastWhackTrigger(int col, int row) {
        // row 0 is the "I'm alive" heartbeat (see Master.ino/Main.cpp), not
        // an actual detection, so it always goes through regardless of the
        // lock - only real whacks (row > 0) are arbitrated.
        if (row > 0 && !laneArbiter.admitWhack(col)) {
            // A different lane already holds the detection lock right now
            // (e.g. a player straddling a lane boundary tripped both) -
            // drop this one so the game never registers two lanes at once.
            Serial.printf("[Hub Master] Dropped whack from col %d - lane %d holds the lock\n",
                          col, laneArbiter.getActiveLane());
            return;
        }
        // Fixed buffer + snprintf instead of Arduino String concatenation -
        // this method, broadcastDeadzone() and broadcastDistance() together
        // are the busiest stretch of code on this board (broadcastDistance()
        // alone used to fire ~37 times/sec across the 3 lanes before the
        // deadband below). Every String concatenation does its own heap
        // malloc/free, and at that rate - tens of thousands of allocations
        // over a 10-20 minute game - the heap can fragment badly enough
        // that the WiFi stack eventually can't get the contiguous memory it
        // needs and stops working. None of these broadcast methods
        // allocate on the heap any more.
        char buf[48];
        int n = snprintf(buf, sizeof(buf), "{\"col\":%d,\"row\":%d}", col, row);
        webSocket.broadcastTXT((uint8_t*)buf, (size_t)n);
        Serial.printf("[Hub Master] Broadcast Local Trigger: %s\n", buf);
    }
 
    void broadcastDeadzone(bool isDeadzone) {
        char buf[32];
        int n = snprintf(buf, sizeof(buf), "{\"deadzone\":%s}", isDeadzone ? "true" : "false");
        webSocket.broadcastTXT((uint8_t*)buf, (size_t)n);
        Serial.printf("[Hub Master] Broadcast Deadzone: %s\n", buf);
    }
 
    // Feeds a GENUINELY FRESH per-lane reading (one that just came off a
    // real sensor ping, not a resend of a cached value) into the lock
    // arbiter. Called once per real measurement - see Master.ino's and
    // Main.cpp's PlayerDetector::hadFreshReading() usage.
    //
    // This used to happen unconditionally inside broadcastDistance() below,
    // fed by whatever value that method was called with. The problem: both
    // boards call their distance-broadcast on a fixed timer (every 80ms)
    // completely independent of whether a new measurement actually happened
    // that cycle - so if this lane's own turn broadcast ("S,...") was ever
    // lost (UDP has no delivery guarantee), that lane simply doesn't get to
    // re-measure, but it kept re-sending its last cached distance every
    // 80ms regardless. If that one stale reading happened to be a normal,
    // one-off "not detecting" blip (any ultrasonic sensor produces these
    // occasionally even with someone standing right there), the SAME single
    // blip got recounted by the release hysteresis 2-3 times just from
    // being resent, not from 2-3 independently confirmed misses - which
    // released the lock while the player hadn't actually moved at all.
    // Routing only genuinely-fresh readings through here (and keeping the
    // 80ms timer purely for what the frontend displays) fixes that: a
    // lane's lock now only ever loses ground based on real, distinct
    // measurements of that lane.
    void noteFreshDistance(int col, float distance) {
        laneArbiter.noteLaneDistance(col, distance);
    }
 
    // Raw distance broadcast for the Sensor Map's exact-position dot.
    // Frontend-display only now - see noteFreshDistance() above for why
    // this no longer also feeds the lock arbiter.
    void broadcastDistance(int col, float distance) {
        // Most of these calls happen while nobody's there and the reading
        // is flat (999cm no-echo), so only actually send over WebSocket
        // when the value has moved by more than DIST_DEADBAND_CM since the
        // last send, or DIST_KEEPALIVE_MS has passed with nothing sent (so
        // the Sensor Map/monitor page still sees this lane as "alive" even
        // while it's idle). Cuts the sustained WebSocket call volume a lot
        // during idle stretches without losing responsiveness while
        // someone's actually on the field.
        if (col < 0 || col > 2) return;
        unsigned long now = millis();
        bool changed = fabsf(distance - lastSentDist[col]) >= DIST_DEADBAND_CM;
        bool keepalive = now - lastSentDistTime[col] >= DIST_KEEPALIVE_MS;
        if (!changed && !keepalive) return;
        lastSentDist[col] = distance;
        lastSentDistTime[col] = now;
 
        char buf[48];
        int n = snprintf(buf, sizeof(buf), "{\"col\":%d,\"dist\":%.1f}", col, distance);
        webSocket.broadcastTXT((uint8_t*)buf, (size_t)n);
    }
 
    // The motor/radar sensor's own stream - nested under its own "radar"
    // key so the frontend can tell it apart from the per-lane
    // {"col":..,"dist":..} shape above just by which key is present.
    //
    // Deliberately NOT fed into laneArbiter, on purpose, per how this was
    // scoped: the radar should never affect the lane lock at all - it's a
    // monitor-only stream for radar-sweep.js on monitor.html, nothing more.
    // (An earlier design on a different branch DID let the radar vote on
    // the lock and that broke badly on real hardware - see LaneArbiter.h's
    // class comment - so this is a deliberate, tested choice, not an
    // oversight.)
    void broadcastRadar(int angleDeg, float distanceCm) {
        char buf[64];
        int n = snprintf(buf, sizeof(buf), "{\"radar\":{\"angle\":%d,\"dist\":%.1f}}", angleDeg, distanceCm);
        webSocket.broadcastTXT((uint8_t*)buf, (size_t)n);
    }
 
private:
    // Broadcasts "S,<col>,<seq>" over UDP to every board connected to the
    // AP so they all know whose turn it is to ping - see the class comment
    // above on why this exists. Runs every SLOT_DURATION_MS, stepping
    // through the repeating slotPattern[] built in the constructor (3 lane
    // cycles' worth, then one radar slot, repeat) instead of a flat 4-way
    // round-robin - see that comment for why.
    void tickSlotSchedule() {
        if (!slotTimer.check()) return;
        patternIndex = (patternIndex + 1) % SLOT_PATTERN_LEN;
        currentSlotColumn = slotPattern[patternIndex];
        slotSeq++;
 
        char buf[16];
        int n = snprintf(buf, sizeof(buf), "S,%d,%d", currentSlotColumn, slotSeq);
        udp.beginPacket(broadcastAddr, UDP_PORT);
        udp.write((const uint8_t*)buf, n);
        udp.endPacket();
    }
 
    void pollRemoteNodes() {
        int packetSize = udp.parsePacket();
        if (packetSize <= 0) return;
 
        char buf[32];
        int len = udp.read(buf, sizeof(buf) - 1);
        if (len <= 0) return;
        buf[len] = '\0';
 
        // Ignore our own slot-schedule broadcast if the AP ever loops a
        // locally-sent broadcast back to this same socket - harmless either
        // way (an "S,.." packet fails every sscanf below and gets dropped),
        // but skip it explicitly rather than rely on that.
        if (strncmp(buf, "S,", 2) == 0) return;
 
        // Distance packets are prefixed "D," to avoid ambiguity with whack/deadzone parsing
        if (strncmp(buf, "D,", 2) == 0) {
            int col;
            float dist;
            if (sscanf(buf + 2, "%d,%f", &col, &dist) == 2) {
                broadcastDistance(col, dist);
            }
            return;
        }
 
        // "F," ("fresh") packets are sent by an Aggregate right when it
        // takes a genuine new measurement (see ClientWrapper::sendFreshDistance()
        // and Main.cpp) - these, not the regular "D," keepalive stream,
        // are what feeds this lane's lock arbitration. See
        // noteFreshDistance() above for the full reasoning.
        if (strncmp(buf, "F,", 2) == 0) {
            int col;
            float dist;
            if (sscanf(buf + 2, "%d,%f", &col, &dist) == 2) {
                noteFreshDistance(col, dist);
            }
            return;
        }
 
        int col, row;
        char stateStr[16];
        
        if (sscanf(buf, "%d,%d", &col, &row) == 2) {
            broadcastWhackTrigger(col, row);
        }
        else if (sscanf(buf, "%d,%15s", &col, stateStr) == 2) {
            if (strcmp(stateStr, "DEADZONE_TRUE") == 0) {
                broadcastDeadzone(true);
            } else if (strcmp(stateStr, "DEADZONE_FALSE") == 0) {
                broadcastDeadzone(false);
            }
        }
    }
};
 
#endif
/*#ifndef HUBWRAPPER_H
#define HUBWRAPPER_H
 
#include <WiFi.h>
#include <WiFiUdp.h>
#include <WebSocketsServer.h>
#include <Arduino.h>
#include "Interval.h"
#include "LaneArbiter.h"
 
class HubWrapper {
private:
    const char* ssid;
    const char* password;
    WebSocketsServer webSocket;
    WiFiUDP udp;
    const uint16_t UDP_PORT = 4210;
    const uint16_t WS_PORT = 8080;
 
    // ESP32 AP's default subnet broadcast address - matches
    // ClientWrapper.h's hardcoded hubIP (192.168.4.1), same convention.
    const IPAddress broadcastAddr = IPAddress(192, 168, 4, 255);
 
    // Decides which lane is allowed to register a whack right now - see
    // LaneArbiter.h. All 3 lanes' whacks/distances (local + both
    // Aggregates', arriving via pollRemoteNodes()) funnel through the
    // broadcast* methods below, so this is the one place that needs to
    // know about it.
    LaneArbiter laneArbiter;
 
    // Diagnostic only - prints free heap every 30s so it's easy to tell,
    // on real hardware, whether a WiFi drop is heap exhaustion (free heap
    // trending down beforehand) or something else entirely, e.g. a
    // thermal/RF issue (heap stays flat right up to the drop).
    Interval heapLogTimer{30000};
 
    // Deadband for broadcastDistance() below - see that method for why.
    float lastSentDist[3] = {999.0f, 999.0f, 999.0f};
    unsigned long lastSentDistTime[3] = {0, 0, 0};
    static const unsigned long DIST_KEEPALIVE_MS = 500;
    static constexpr float DIST_DEADBAND_CM = 1.0f;
 
    // --- Sensor turn schedule -----------------------------------------
    // Nothing coordinated the 3 lanes' ultrasonic sensors before - each
    // board just pinged on its own independent timer, so their pulses
    // could (and did) land at overlapping instants and cross-talk, which
    // reads as a reading randomly jumping around even with nobody there.
    // This broadcasts a tiny "it's column N's turn" UDP packet to every
    // connected board on a fixed round-robin, so only one lane's sensor
    // is ever actually pinging at a time. Lost packets are safe - a board
    // just quietly skips that turn (see ClientWrapper::consumeTurn()).
    //
    // The radar (RadarScanner.h) gets its own 4th slot in the same
    // round-robin, right alongside lanes 0/1/2 - it's a second ultrasonic
    // sensor sitting right next to the Hub's own lane-1 sensor on the same
    // enclosure, so it needs the same cross-talk protection. A slot value
    // of RADAR_SLOT never matches any Aggregate's column (0 or 2) or the
    // Hub's own MY_COLUMN (1), so the lane sensors simply never see it as
    // "their" turn - no change needed on the Aggregate side.
    static const unsigned long SLOT_DURATION_MS = 25;
    Interval slotTimer{SLOT_DURATION_MS};
    static const int NUM_LANES = 3;
    static const int RADAR_SLOT = 3;
    static const int NUM_SLOTS = 4;
    int currentSlotColumn = 0;
    int slotSeq = 0;
    int lastHandledSeq = 0;
    bool haveHandledFirst = false;
 
    // Same bookkeeping as above, but for the radar's own dedicated slot -
    // it's a separate "subscriber" to the schedule so it needs its own
    // dedup state, exactly like the lane sensors' lastHandledSeq above.
    int radarLastHandledSeq = 0;
    bool radarHaveHandledFirst = false;
 
public:
    HubWrapper(const char* ssid, const char* password) 
        : ssid(ssid), password(password), webSocket(8080) {}
 
    void setup() {
        Serial.begin(115200);
 
        // Start ESP32 Access Point
        WiFi.mode(WIFI_AP);
        WiFi.softAP(ssid, password);
 
        Serial.println("\n🔥 ESP32 Hub AP Started!");
        Serial.print("Hub IP: ");
        Serial.println(WiFi.softAPIP()); // 192.168.4.1
 
        udp.begin(UDP_PORT);
        Serial.printf("UDP Listener running on port %u\n", UDP_PORT);
 
        webSocket.begin();
        webSocket.onEvent([this](uint8_t num, WStype_t type, uint8_t * payload, size_t length) {
            if (type == WStype_CONNECTED) {
                IPAddress ip = webSocket.remoteIP(num);
                Serial.printf("✅ Frontend connected! Client ID: %u | IP: %s\n", num, ip.toString().c_str());
            } else if (type == WStype_DISCONNECTED) {
                Serial.printf("❌ Frontend disconnected! Client ID: %u\n", num);
            }
        });
        Serial.printf("WebSocket Server ready for Vite frontend on ws://192.168.4.1:%u\n", WS_PORT);
    }
 
    void loop() {
        webSocket.loop();
        pollRemoteNodes();
        tickSlotSchedule();
        laneArbiter.tick(); // belt-and-braces lock release if a lane goes silent
 
        if (heapLogTimer.check()) {
            Serial.printf("[heap] free=%u minFree=%u uptimeSec=%lu\n",
                          ESP.getFreeHeap(), ESP.getMinFreeHeap(), millis() / 1000);
        }
    }
 
    // Returns true exactly once per slot when it's myColumn's turn - call
    // this from Master.ino to gate its own local PlayerDetector, exactly
    // like the Aggregates gate theirs via ClientWrapper::consumeTurn().
    bool consumeTurn(uint8_t myColumn) {
        if (currentSlotColumn != myColumn) return false;
        if (haveHandledFirst && slotSeq == lastHandledSeq) return false;
        lastHandledSeq = slotSeq;
        haveHandledFirst = true;
        return true;
    }
 
    // Same idea as consumeTurn(), but for the radar's own dedicated slot -
    // call this from Master.ino to gate RadarScanner::update() instead of
    // firing it on its own independent timer. See the RADAR_SLOT comment
    // above for why the radar needs this too, not just the 3 lanes.
    bool consumeRadarTurn() {
        if (currentSlotColumn != RADAR_SLOT) return false;
        if (radarHaveHandledFirst && slotSeq == radarLastHandledSeq) return false;
        radarLastHandledSeq = slotSeq;
        radarHaveHandledFirst = true;
        return true;
    }
 
    void broadcastWhackTrigger(int col, int row) {
        // row 0 is the "I'm alive" heartbeat (see Master.ino/Main.cpp), not
        // an actual detection, so it always goes through regardless of the
        // lock - only real whacks (row > 0) are arbitrated.
        if (row > 0 && !laneArbiter.admitWhack(col)) {
            // A different lane already holds the detection lock right now
            // (e.g. a player straddling a lane boundary tripped both) -
            // drop this one so the game never registers two lanes at once.
            Serial.printf("[Hub Master] Dropped whack from col %d - lane %d holds the lock\n",
                          col, laneArbiter.getActiveLane());
            return;
        }
        // Fixed buffer + snprintf instead of Arduino String concatenation -
        // this method, broadcastDeadzone() and broadcastDistance() together
        // are the busiest stretch of code on this board (broadcastDistance()
        // alone used to fire ~37 times/sec across the 3 lanes before the
        // deadband below). Every String concatenation does its own heap
        // malloc/free, and at that rate - tens of thousands of allocations
        // over a 10-20 minute game - the heap can fragment badly enough
        // that the WiFi stack eventually can't get the contiguous memory it
        // needs and stops working. None of these broadcast methods
        // allocate on the heap any more.
        char buf[48];
        int n = snprintf(buf, sizeof(buf), "{\"col\":%d,\"row\":%d}", col, row);
        webSocket.broadcastTXT((uint8_t*)buf, (size_t)n);
        Serial.printf("[Hub Master] Broadcast Local Trigger: %s\n", buf);
    }
 
    void broadcastDeadzone(bool isDeadzone) {
        char buf[32];
        int n = snprintf(buf, sizeof(buf), "{\"deadzone\":%s}", isDeadzone ? "true" : "false");
        webSocket.broadcastTXT((uint8_t*)buf, (size_t)n);
        Serial.printf("[Hub Master] Broadcast Deadzone: %s\n", buf);
    }
 
    // Feeds a GENUINELY FRESH per-lane reading (one that just came off a
    // real sensor ping, not a resend of a cached value) into the lock
    // arbiter. Called once per real measurement - see Master.ino's and
    // Main.cpp's PlayerDetector::hadFreshReading() usage.
    //
    // This used to happen unconditionally inside broadcastDistance() below,
    // fed by whatever value that method was called with. The problem: both
    // boards call their distance-broadcast on a fixed timer (every 80ms)
    // completely independent of whether a new measurement actually happened
    // that cycle - so if this lane's own turn broadcast ("S,...") was ever
    // lost (UDP has no delivery guarantee), that lane simply doesn't get to
    // re-measure, but it kept re-sending its last cached distance every
    // 80ms regardless. If that one stale reading happened to be a normal,
    // one-off "not detecting" blip (any ultrasonic sensor produces these
    // occasionally even with someone standing right there), the SAME single
    // blip got recounted by the release hysteresis 2-3 times just from
    // being resent, not from 2-3 independently confirmed misses - which
    // released the lock while the player hadn't actually moved at all.
    // Routing only genuinely-fresh readings through here (and keeping the
    // 80ms timer purely for what the frontend displays) fixes that: a
    // lane's lock now only ever loses ground based on real, distinct
    // measurements of that lane.
    void noteFreshDistance(int col, float distance) {
        laneArbiter.noteLaneDistance(col, distance);
    }
 
    // Raw distance broadcast for the Sensor Map's exact-position dot.
    // Frontend-display only now - see noteFreshDistance() above for why
    // this no longer also feeds the lock arbiter.
    void broadcastDistance(int col, float distance) {
        // Most of these calls happen while nobody's there and the reading
        // is flat (999cm no-echo), so only actually send over WebSocket
        // when the value has moved by more than DIST_DEADBAND_CM since the
        // last send, or DIST_KEEPALIVE_MS has passed with nothing sent (so
        // the Sensor Map/monitor page still sees this lane as "alive" even
        // while it's idle). Cuts the sustained WebSocket call volume a lot
        // during idle stretches without losing responsiveness while
        // someone's actually on the field.
        if (col < 0 || col > 2) return;
        unsigned long now = millis();
        bool changed = fabsf(distance - lastSentDist[col]) >= DIST_DEADBAND_CM;
        bool keepalive = now - lastSentDistTime[col] >= DIST_KEEPALIVE_MS;
        if (!changed && !keepalive) return;
        lastSentDist[col] = distance;
        lastSentDistTime[col] = now;
 
        char buf[48];
        int n = snprintf(buf, sizeof(buf), "{\"col\":%d,\"dist\":%.1f}", col, distance);
        webSocket.broadcastTXT((uint8_t*)buf, (size_t)n);
    }
 
    // The motor/radar sensor's own stream - nested under its own "radar"
    // key so the frontend can tell it apart from the per-lane
    // {"col":..,"dist":..} shape above just by which key is present.
    //
    // Deliberately NOT fed into laneArbiter, on purpose, per how this was
    // scoped: the radar should never affect the lane lock at all - it's a
    // monitor-only stream for radar-sweep.js on monitor.html, nothing more.
    // (An earlier design on a different branch DID let the radar vote on
    // the lock and that broke badly on real hardware - see LaneArbiter.h's
    // class comment - so this is a deliberate, tested choice, not an
    // oversight.)
    void broadcastRadar(int angleDeg, float distanceCm) {
        char buf[64];
        int n = snprintf(buf, sizeof(buf), "{\"radar\":{\"angle\":%d,\"dist\":%.1f}}", angleDeg, distanceCm);
        webSocket.broadcastTXT((uint8_t*)buf, (size_t)n);
    }
 
private:
    // Broadcasts "S,<col>,<seq>" over UDP to every board connected to the
    // AP so they all know whose turn it is to ping - see the class comment
    // above on why this exists. Runs every SLOT_DURATION_MS. 4-way round
    // robin now: lanes 0/1/2, then the radar's own RADAR_SLOT (3).
    void tickSlotSchedule() {
        if (!slotTimer.check()) return;
        currentSlotColumn = (currentSlotColumn + 1) % NUM_SLOTS;
        slotSeq++;
 
        char buf[16];
        int n = snprintf(buf, sizeof(buf), "S,%d,%d", currentSlotColumn, slotSeq);
        udp.beginPacket(broadcastAddr, UDP_PORT);
        udp.write((const uint8_t*)buf, n);
        udp.endPacket();
    }
 
    void pollRemoteNodes() {
        int packetSize = udp.parsePacket();
        if (packetSize <= 0) return;
 
        char buf[32];
        int len = udp.read(buf, sizeof(buf) - 1);
        if (len <= 0) return;
        buf[len] = '\0';
 
        // Ignore our own slot-schedule broadcast if the AP ever loops a
        // locally-sent broadcast back to this same socket - harmless either
        // way (an "S,.." packet fails every sscanf below and gets dropped),
        // but skip it explicitly rather than rely on that.
        if (strncmp(buf, "S,", 2) == 0) return;
 
        // Distance packets are prefixed "D," to avoid ambiguity with whack/deadzone parsing
        if (strncmp(buf, "D,", 2) == 0) {
            int col;
            float dist;
            if (sscanf(buf + 2, "%d,%f", &col, &dist) == 2) {
                broadcastDistance(col, dist);
            }
            return;
        }
 
        // "F," ("fresh") packets are sent by an Aggregate right when it
        // takes a genuine new measurement (see ClientWrapper::sendFreshDistance()
        // and Main.cpp) - these, not the regular "D," keepalive stream,
        // are what feeds this lane's lock arbitration. See
        // noteFreshDistance() above for the full reasoning.
        if (strncmp(buf, "F,", 2) == 0) {
            int col;
            float dist;
            if (sscanf(buf + 2, "%d,%f", &col, &dist) == 2) {
                noteFreshDistance(col, dist);
            }
            return;
        }
 
        int col, row;
        char stateStr[16];
        
        if (sscanf(buf, "%d,%d", &col, &row) == 2) {
            broadcastWhackTrigger(col, row);
        }
        else if (sscanf(buf, "%d,%15s", &col, stateStr) == 2) {
            if (strcmp(stateStr, "DEADZONE_TRUE") == 0) {
                broadcastDeadzone(true);
            } else if (strcmp(stateStr, "DEADZONE_FALSE") == 0) {
                broadcastDeadzone(false);
            }
        }
    }
};
 
#endif*/
/*#ifndef HUBWRAPPER_H
#define HUBWRAPPER_H
 
#include <WiFi.h>
#include <WiFiUdp.h>
#include <WebSocketsServer.h>
#include <Arduino.h>
#include "Interval.h"
#include "LaneArbiter.h"
 
class HubWrapper {
private:
    const char* ssid;
    const char* password;
    WebSocketsServer webSocket;
    WiFiUDP udp;
    const uint16_t UDP_PORT = 4210;
    const uint16_t WS_PORT = 8080;
 
    // ESP32 AP's default subnet broadcast address - matches
    // ClientWrapper.h's hardcoded hubIP (192.168.4.1), same convention.
    const IPAddress broadcastAddr = IPAddress(192, 168, 4, 255);
 
    // Decides which lane is allowed to register a whack right now - see
    // LaneArbiter.h. All 3 lanes' whacks/distances (local + both
    // Aggregates', arriving via pollRemoteNodes()) funnel through the
    // broadcast* methods below, so this is the one place that needs to
    // know about it.
    LaneArbiter laneArbiter;
 
    // Diagnostic only - prints free heap every 30s so it's easy to tell,
    // on real hardware, whether a WiFi drop is heap exhaustion (free heap
    // trending down beforehand) or something else entirely, e.g. a
    // thermal/RF issue (heap stays flat right up to the drop).
    Interval heapLogTimer{30000};
 
    // Deadband for broadcastDistance() below - see that method for why.
    float lastSentDist[3] = {999.0f, 999.0f, 999.0f};
    unsigned long lastSentDistTime[3] = {0, 0, 0};
    static const unsigned long DIST_KEEPALIVE_MS = 500;
    static constexpr float DIST_DEADBAND_CM = 1.0f;
 
    // --- Sensor turn schedule -----------------------------------------
    // Nothing coordinated the 3 lanes' ultrasonic sensors before - each
    // board just pinged on its own independent timer, so their pulses
    // could (and did) land at overlapping instants and cross-talk, which
    // reads as a reading randomly jumping around even with nobody there.
    // This broadcasts a tiny "it's column N's turn" UDP packet to every
    // connected board on a fixed round-robin, so only one lane's sensor
    // is ever actually pinging at a time. Lost packets are safe - a board
    // just quietly skips that turn (see ClientWrapper::consumeTurn()).
    static const unsigned long SLOT_DURATION_MS = 25;
    Interval slotTimer{SLOT_DURATION_MS};
    static const int NUM_LANES = 3;
    int currentSlotColumn = 0;
    int slotSeq = 0;
    int lastHandledSeq = 0;
    bool haveHandledFirst = false;
 
public:
    HubWrapper(const char* ssid, const char* password) 
        : ssid(ssid), password(password), webSocket(8080) {}
 
    void setup() {
        Serial.begin(115200);
 
        // Start ESP32 Access Point
        WiFi.mode(WIFI_AP);
        WiFi.softAP(ssid, password);
 
        Serial.println("\n🔥 ESP32 Hub AP Started!");
        Serial.print("Hub IP: ");
        Serial.println(WiFi.softAPIP()); // 192.168.4.1
 
        udp.begin(UDP_PORT);
        Serial.printf("UDP Listener running on port %u\n", UDP_PORT);
 
        webSocket.begin();
        webSocket.onEvent([this](uint8_t num, WStype_t type, uint8_t * payload, size_t length) {
            if (type == WStype_CONNECTED) {
                IPAddress ip = webSocket.remoteIP(num);
                Serial.printf("✅ Frontend connected! Client ID: %u | IP: %s\n", num, ip.toString().c_str());
            } else if (type == WStype_DISCONNECTED) {
                Serial.printf("❌ Frontend disconnected! Client ID: %u\n", num);
            }
        });
        Serial.printf("WebSocket Server ready for Vite frontend on ws://192.168.4.1:%u\n", WS_PORT);
    }
 
    void loop() {
        webSocket.loop();
        pollRemoteNodes();
        tickSlotSchedule();
        laneArbiter.tick(); // belt-and-braces lock release if a lane goes silent
 
        if (heapLogTimer.check()) {
            Serial.printf("[heap] free=%u minFree=%u uptimeSec=%lu\n",
                          ESP.getFreeHeap(), ESP.getMinFreeHeap(), millis() / 1000);
        }
    }
 
    // Returns true exactly once per slot when it's myColumn's turn - call
    // this from Master.ino to gate its own local PlayerDetector, exactly
    // like the Aggregates gate theirs via ClientWrapper::consumeTurn().
    bool consumeTurn(uint8_t myColumn) {
        if (currentSlotColumn != myColumn) return false;
        if (haveHandledFirst && slotSeq == lastHandledSeq) return false;
        lastHandledSeq = slotSeq;
        haveHandledFirst = true;
        return true;
    }
 
    void broadcastWhackTrigger(int col, int row) {
        // row 0 is the "I'm alive" heartbeat (see Master.ino/Main.cpp), not
        // an actual detection, so it always goes through regardless of the
        // lock - only real whacks (row > 0) are arbitrated.
        if (row > 0 && !laneArbiter.admitWhack(col)) {
            // A different lane already holds the detection lock right now
            // (e.g. a player straddling a lane boundary tripped both) -
            // drop this one so the game never registers two lanes at once.
            Serial.printf("[Hub Master] Dropped whack from col %d - lane %d holds the lock\n",
                          col, laneArbiter.getActiveLane());
            return;
        }
        // Fixed buffer + snprintf instead of Arduino String concatenation -
        // this method, broadcastDeadzone() and broadcastDistance() together
        // are the busiest stretch of code on this board (broadcastDistance()
        // alone used to fire ~37 times/sec across the 3 lanes before the
        // deadband below). Every String concatenation does its own heap
        // malloc/free, and at that rate - tens of thousands of allocations
        // over a 10-20 minute game - the heap can fragment badly enough
        // that the WiFi stack eventually can't get the contiguous memory it
        // needs and stops working. None of these broadcast methods
        // allocate on the heap any more.
        char buf[48];
        int n = snprintf(buf, sizeof(buf), "{\"col\":%d,\"row\":%d}", col, row);
        webSocket.broadcastTXT((uint8_t*)buf, (size_t)n);
        Serial.printf("[Hub Master] Broadcast Local Trigger: %s\n", buf);
    }
 
    void broadcastDeadzone(bool isDeadzone) {
        char buf[32];
        int n = snprintf(buf, sizeof(buf), "{\"deadzone\":%s}", isDeadzone ? "true" : "false");
        webSocket.broadcastTXT((uint8_t*)buf, (size_t)n);
        Serial.printf("[Hub Master] Broadcast Deadzone: %s\n", buf);
    }
 
    // Feeds a GENUINELY FRESH per-lane reading (one that just came off a
    // real sensor ping, not a resend of a cached value) into the lock
    // arbiter. Called once per real measurement - see Master.ino's and
    // Main.cpp's PlayerDetector::hadFreshReading() usage.
    //
    // This used to happen unconditionally inside broadcastDistance() below,
    // fed by whatever value that method was called with. The problem: both
    // boards call their distance-broadcast on a fixed timer (every 80ms)
    // completely independent of whether a new measurement actually happened
    // that cycle - so if this lane's own turn broadcast ("S,...") was ever
    // lost (UDP has no delivery guarantee), that lane simply doesn't get to
    // re-measure, but it kept re-sending its last cached distance every
    // 80ms regardless. If that one stale reading happened to be a normal,
    // one-off "not detecting" blip (any ultrasonic sensor produces these
    // occasionally even with someone standing right there), the SAME single
    // blip got recounted by the release hysteresis 2-3 times just from
    // being resent, not from 2-3 independently confirmed misses - which
    // released the lock while the player hadn't actually moved at all.
    // Routing only genuinely-fresh readings through here (and keeping the
    // 80ms timer purely for what the frontend displays) fixes that: a
    // lane's lock now only ever loses ground based on real, distinct
    // measurements of that lane.
    void noteFreshDistance(int col, float distance) {
        laneArbiter.noteLaneDistance(col, distance);
    }
 
    // Raw distance broadcast for the Sensor Map's exact-position dot.
    // Frontend-display only now - see noteFreshDistance() above for why
    // this no longer also feeds the lock arbiter.
    void broadcastDistance(int col, float distance) {
        // Most of these calls happen while nobody's there and the reading
        // is flat (999cm no-echo), so only actually send over WebSocket
        // when the value has moved by more than DIST_DEADBAND_CM since the
        // last send, or DIST_KEEPALIVE_MS has passed with nothing sent (so
        // the Sensor Map/monitor page still sees this lane as "alive" even
        // while it's idle). Cuts the sustained WebSocket call volume a lot
        // during idle stretches without losing responsiveness while
        // someone's actually on the field.
        if (col < 0 || col > 2) return;
        unsigned long now = millis();
        bool changed = fabsf(distance - lastSentDist[col]) >= DIST_DEADBAND_CM;
        bool keepalive = now - lastSentDistTime[col] >= DIST_KEEPALIVE_MS;
        if (!changed && !keepalive) return;
        lastSentDist[col] = distance;
        lastSentDistTime[col] = now;
 
        char buf[48];
        int n = snprintf(buf, sizeof(buf), "{\"col\":%d,\"dist\":%.1f}", col, distance);
        webSocket.broadcastTXT((uint8_t*)buf, (size_t)n);
    }
 
private:
    // Broadcasts "S,<col>,<seq>" over UDP to every board connected to the
    // AP so they all know whose turn it is to ping - see the class comment
    // above on why this exists. Runs every SLOT_DURATION_MS.
    void tickSlotSchedule() {
        if (!slotTimer.check()) return;
        currentSlotColumn = (currentSlotColumn + 1) % NUM_LANES;
        slotSeq++;
 
        char buf[16];
        int n = snprintf(buf, sizeof(buf), "S,%d,%d", currentSlotColumn, slotSeq);
        udp.beginPacket(broadcastAddr, UDP_PORT);
        udp.write((const uint8_t*)buf, n);
        udp.endPacket();
    }
 
    void pollRemoteNodes() {
        int packetSize = udp.parsePacket();
        if (packetSize <= 0) return;
 
        char buf[32];
        int len = udp.read(buf, sizeof(buf) - 1);
        if (len <= 0) return;
        buf[len] = '\0';
 
        // Ignore our own slot-schedule broadcast if the AP ever loops a
        // locally-sent broadcast back to this same socket - harmless either
        // way (an "S,.." packet fails every sscanf below and gets dropped),
        // but skip it explicitly rather than rely on that.
        if (strncmp(buf, "S,", 2) == 0) return;
 
        // Distance packets are prefixed "D," to avoid ambiguity with whack/deadzone parsing
        if (strncmp(buf, "D,", 2) == 0) {
            int col;
            float dist;
            if (sscanf(buf + 2, "%d,%f", &col, &dist) == 2) {
                broadcastDistance(col, dist);
            }
            return;
        }
 
        // "F," ("fresh") packets are sent by an Aggregate right when it
        // takes a genuine new measurement (see ClientWrapper::sendFreshDistance()
        // and Main.cpp) - these, not the regular "D," keepalive stream,
        // are what feeds this lane's lock arbitration. See
        // noteFreshDistance() above for the full reasoning.
        if (strncmp(buf, "F,", 2) == 0) {
            int col;
            float dist;
            if (sscanf(buf + 2, "%d,%f", &col, &dist) == 2) {
                noteFreshDistance(col, dist);
            }
            return;
        }
 
        int col, row;
        char stateStr[16];
        
        if (sscanf(buf, "%d,%d", &col, &row) == 2) {
            broadcastWhackTrigger(col, row);
        }
        else if (sscanf(buf, "%d,%15s", &col, stateStr) == 2) {
            if (strcmp(stateStr, "DEADZONE_TRUE") == 0) {
                broadcastDeadzone(true);
            } else if (strcmp(stateStr, "DEADZONE_FALSE") == 0) {
                broadcastDeadzone(false);
            }
        }
    }
};
 
#endif*/

/*#ifndef HUBWRAPPER_H
#define HUBWRAPPER_H

#include <WiFi.h>
#include <WiFiUdp.h>
#include <WebSocketsServer.h>
#include <Arduino.h>
#include "Interval.h"
#include "LaneArbiter.h"

class HubWrapper {
private:
    const char* ssid;
    const char* password;
    WebSocketsServer webSocket;
    WiFiUDP udp;
    const uint16_t UDP_PORT = 4210;
    const uint16_t WS_PORT = 8080;

    // ESP32 AP's default subnet broadcast address - matches
    // ClientWrapper.h's hardcoded hubIP (192.168.4.1), same convention.
    const IPAddress broadcastAddr = IPAddress(192, 168, 4, 255);

    // Decides which lane is allowed to register a whack right now - see
    // LaneArbiter.h. All 3 lanes' whacks/distances (local + both
    // Aggregates', arriving via pollRemoteNodes()) funnel through the
    // broadcast* methods below, so this is the one place that needs to
    // know about it.
    LaneArbiter laneArbiter;

    // Diagnostic only - prints free heap every 30s so it's easy to tell,
    // on real hardware, whether a WiFi drop is heap exhaustion (free heap
    // trending down beforehand) or something else entirely, e.g. a
    // thermal/RF issue (heap stays flat right up to the drop).
    Interval heapLogTimer{30000};

    // Deadband for broadcastDistance() below - see that method for why.
    float lastSentDist[3] = {999.0f, 999.0f, 999.0f};
    unsigned long lastSentDistTime[3] = {0, 0, 0};
    static const unsigned long DIST_KEEPALIVE_MS = 500;
    static constexpr float DIST_DEADBAND_CM = 1.0f;

    // --- Sensor turn schedule -----------------------------------------
    // Nothing coordinated the 3 lanes' ultrasonic sensors before - each
    // board just pinged on its own independent timer, so their pulses
    // could (and did) land at overlapping instants and cross-talk, which
    // reads as a reading randomly jumping around even with nobody there.
    // This broadcasts a tiny "it's column N's turn" UDP packet to every
    // connected board on a fixed round-robin, so only one lane's sensor
    // is ever actually pinging at a time. Lost packets are safe - a board
    // just quietly skips that turn (see ClientWrapper::consumeTurn()).
    static const unsigned long SLOT_DURATION_MS = 25;
    Interval slotTimer{SLOT_DURATION_MS};
    static const int NUM_LANES = 3;
    int currentSlotColumn = 0;
    int slotSeq = 0;
    int lastHandledSeq = 0;
    bool haveHandledFirst = false;

public:
    HubWrapper(const char* ssid, const char* password) 
        : ssid(ssid), password(password), webSocket(8080) {}

    void setup() {
        Serial.begin(115200);

        // Start ESP32 Access Point
        WiFi.mode(WIFI_AP);
        WiFi.softAP(ssid, password);

        Serial.println("\n🔥 ESP32 Hub AP Started!");
        Serial.print("Hub IP: ");
        Serial.println(WiFi.softAPIP()); // 192.168.4.1

        udp.begin(UDP_PORT);
        Serial.printf("UDP Listener running on port %u\n", UDP_PORT);

        webSocket.begin();
        webSocket.onEvent([this](uint8_t num, WStype_t type, uint8_t * payload, size_t length) {
            if (type == WStype_CONNECTED) {
                IPAddress ip = webSocket.remoteIP(num);
                Serial.printf("✅ Frontend connected! Client ID: %u | IP: %s\n", num, ip.toString().c_str());
            } else if (type == WStype_DISCONNECTED) {
                Serial.printf("❌ Frontend disconnected! Client ID: %u\n", num);
            }
        });
        Serial.printf("WebSocket Server ready for Vite frontend on ws://192.168.4.1:%u\n", WS_PORT);
    }

    void loop() {
        webSocket.loop();
        pollRemoteNodes();
        tickSlotSchedule();
        laneArbiter.tick(); // belt-and-braces lock release if a lane goes silent

        if (heapLogTimer.check()) {
            Serial.printf("[heap] free=%u minFree=%u uptimeSec=%lu\n",
                          ESP.getFreeHeap(), ESP.getMinFreeHeap(), millis() / 1000);
        }
    }

    // Returns true exactly once per slot when it's myColumn's turn - call
    // this from Master.ino to gate its own local PlayerDetector, exactly
    // like the Aggregates gate theirs via ClientWrapper::consumeTurn().
    bool consumeTurn(uint8_t myColumn) {
        if (currentSlotColumn != myColumn) return false;
        if (haveHandledFirst && slotSeq == lastHandledSeq) return false;
        lastHandledSeq = slotSeq;
        haveHandledFirst = true;
        return true;
    }

    void broadcastWhackTrigger(int col, int row) {
        // row 0 is the "I'm alive" heartbeat (see Master.ino/Main.cpp), not
        // an actual detection, so it always goes through regardless of the
        // lock - only real whacks (row > 0) are arbitrated.
        if (row > 0 && !laneArbiter.admitWhack(col)) {
            // A different lane already holds the detection lock right now
            // (e.g. a player straddling a lane boundary tripped both) -
            // drop this one so the game never registers two lanes at once.
            Serial.printf("[Hub Master] Dropped whack from col %d - lane %d holds the lock\n",
                          col, laneArbiter.getActiveLane());
            return;
        }
        // Fixed buffer + snprintf instead of Arduino String concatenation -
        // this method, broadcastDeadzone() and broadcastDistance() together
        // are the busiest stretch of code on this board (broadcastDistance()
        // alone used to fire ~37 times/sec across the 3 lanes before the
        // deadband below). Every String concatenation does its own heap
        // malloc/free, and at that rate - tens of thousands of allocations
        // over a 10-20 minute game - the heap can fragment badly enough
        // that the WiFi stack eventually can't get the contiguous memory it
        // needs and stops working. None of these broadcast methods
        // allocate on the heap any more.
        char buf[48];
        int n = snprintf(buf, sizeof(buf), "{\"col\":%d,\"row\":%d}", col, row);
        webSocket.broadcastTXT((uint8_t*)buf, (size_t)n);
        Serial.printf("[Hub Master] Broadcast Local Trigger: %s\n", buf);
    }

    void broadcastDeadzone(bool isDeadzone) {
        char buf[32];
        int n = snprintf(buf, sizeof(buf), "{\"deadzone\":%s}", isDeadzone ? "true" : "false");
        webSocket.broadcastTXT((uint8_t*)buf, (size_t)n);
        Serial.printf("[Hub Master] Broadcast Deadzone: %s\n", buf);
    }

    // Raw distance broadcast for the Sensor Map's exact-position dot
    void broadcastDistance(int col, float distance) {
        // Feed the arbiter unconditionally (BEFORE the deadband check below)
        // so the lock's timeout tracking and release-on-no-detection logic
        // sees every single reading, not just the ones that get broadcast
        // over WebSocket - this must never be skipped.
        laneArbiter.noteLaneDistance(col, distance);

        // Most of these calls happen while nobody's there and the reading
        // is flat (999cm no-echo), so only actually send over WebSocket
        // when the value has moved by more than DIST_DEADBAND_CM since the
        // last send, or DIST_KEEPALIVE_MS has passed with nothing sent (so
        // the Sensor Map/monitor page still sees this lane as "alive" even
        // while it's idle). Cuts the sustained WebSocket call volume a lot
        // during idle stretches without losing responsiveness while
        // someone's actually on the field.
        if (col < 0 || col > 2) return;
        unsigned long now = millis();
        bool changed = fabsf(distance - lastSentDist[col]) >= DIST_DEADBAND_CM;
        bool keepalive = now - lastSentDistTime[col] >= DIST_KEEPALIVE_MS;
        if (!changed && !keepalive) return;
        lastSentDist[col] = distance;
        lastSentDistTime[col] = now;

        char buf[48];
        int n = snprintf(buf, sizeof(buf), "{\"col\":%d,\"dist\":%.1f}", col, distance);
        webSocket.broadcastTXT((uint8_t*)buf, (size_t)n);
    }

private:
    // Broadcasts "S,<col>,<seq>" over UDP to every board connected to the
    // AP so they all know whose turn it is to ping - see the class comment
    // above on why this exists. Runs every SLOT_DURATION_MS.
    void tickSlotSchedule() {
        if (!slotTimer.check()) return;
        currentSlotColumn = (currentSlotColumn + 1) % NUM_LANES;
        slotSeq++;

        char buf[16];
        int n = snprintf(buf, sizeof(buf), "S,%d,%d", currentSlotColumn, slotSeq);
        udp.beginPacket(broadcastAddr, UDP_PORT);
        udp.write((const uint8_t*)buf, n);
        udp.endPacket();
    }

    void pollRemoteNodes() {
        int packetSize = udp.parsePacket();
        if (packetSize <= 0) return;

        char buf[32];
        int len = udp.read(buf, sizeof(buf) - 1);
        if (len <= 0) return;
        buf[len] = '\0';

        // Ignore our own slot-schedule broadcast if the AP ever loops a
        // locally-sent broadcast back to this same socket - harmless either
        // way (an "S,.." packet fails every sscanf below and gets dropped),
        // but skip it explicitly rather than rely on that.
        if (strncmp(buf, "S,", 2) == 0) return;

        // Distance packets are prefixed "D," to avoid ambiguity with whack/deadzone parsing
        if (strncmp(buf, "D,", 2) == 0) {
            int col;
            float dist;
            if (sscanf(buf + 2, "%d,%f", &col, &dist) == 2) {
                broadcastDistance(col, dist);
            }
            return;
        }

        int col, row;
        char stateStr[16];
        
        if (sscanf(buf, "%d,%d", &col, &row) == 2) {
            broadcastWhackTrigger(col, row);
        }
        else if (sscanf(buf, "%d,%15s", &col, stateStr) == 2) {
            if (strcmp(stateStr, "DEADZONE_TRUE") == 0) {
                broadcastDeadzone(true);
            } else if (strcmp(stateStr, "DEADZONE_FALSE") == 0) {
                broadcastDeadzone(false);
            }
        }
    }
};

#endif*/

/*#ifndef HUBWRAPPER_H
#define HUBWRAPPER_H

#include <WiFi.h>
#include <WiFiUdp.h>
#include <WebSocketsServer.h>
#include <Arduino.h>
#include "Interval.h"

class HubWrapper {
private:
    const char* ssid;
    const char* password;
    WebSocketsServer webSocket;
    WiFiUDP udp;
    const uint16_t UDP_PORT = 4210;
    const uint16_t WS_PORT = 8080;

    // ESP32 AP's default subnet broadcast address - matches
    // ClientWrapper.h's hardcoded hubIP (192.168.4.1), same convention.
    const IPAddress broadcastAddr = IPAddress(192, 168, 4, 255);

    // --- Sensor turn schedule -----------------------------------------
    // Nothing coordinated the 3 lanes' ultrasonic sensors before - each
    // board just pinged on its own independent timer, so their pulses
    // could (and did) land at overlapping instants and cross-talk, which
    // reads as a reading randomly jumping around even with nobody there.
    // This broadcasts a tiny "it's column N's turn" UDP packet to every
    // connected board on a fixed round-robin, so only one lane's sensor
    // is ever actually pinging at a time. Lost packets are safe - a board
    // just quietly skips that turn (see ClientWrapper::consumeTurn()).
    static const unsigned long SLOT_DURATION_MS = 25;
    Interval slotTimer{SLOT_DURATION_MS};
    static const int NUM_LANES = 3;
    int currentSlotColumn = 0;
    int slotSeq = 0;
    int lastHandledSeq = 0;
    bool haveHandledFirst = false;

public:
    HubWrapper(const char* ssid, const char* password) 
        : ssid(ssid), password(password), webSocket(8080) {}

    void setup() {
        Serial.begin(115200);

        // Start ESP32 Access Point
        WiFi.mode(WIFI_AP);
        WiFi.softAP(ssid, password);

        Serial.println("\n🔥 ESP32 Hub AP Started!");
        Serial.print("Hub IP: ");
        Serial.println(WiFi.softAPIP()); // 192.168.4.1

        udp.begin(UDP_PORT);
        Serial.printf("UDP Listener running on port %u\n", UDP_PORT);

        webSocket.begin();
        webSocket.onEvent([this](uint8_t num, WStype_t type, uint8_t * payload, size_t length) {
            if (type == WStype_CONNECTED) {
                IPAddress ip = webSocket.remoteIP(num);
                Serial.printf("✅ Frontend connected! Client ID: %u | IP: %s\n", num, ip.toString().c_str());
            } else if (type == WStype_DISCONNECTED) {
                Serial.printf("❌ Frontend disconnected! Client ID: %u\n", num);
            }
        });
        Serial.printf("WebSocket Server ready for Vite frontend on ws://192.168.4.1:%u\n", WS_PORT);
    }

    void loop() {
        webSocket.loop();
        pollRemoteNodes();
        tickSlotSchedule();
    }

    // Returns true exactly once per slot when it's myColumn's turn - call
    // this from Master.ino to gate its own local PlayerDetector, exactly
    // like the Aggregates gate theirs via ClientWrapper::consumeTurn().
    bool consumeTurn(uint8_t myColumn) {
        if (currentSlotColumn != myColumn) return false;
        if (haveHandledFirst && slotSeq == lastHandledSeq) return false;
        lastHandledSeq = slotSeq;
        haveHandledFirst = true;
        return true;
    }

    void broadcastWhackTrigger(int col, int row) {
        String payload = "{\"col\":" + String(col) + ",\"row\":" + String(row) + "}";
        webSocket.broadcastTXT(payload);
        Serial.println("[Hub Master] Broadcast Local Trigger: " + payload);
    }

    void broadcastDeadzone(bool isDeadzone) {
        String payload = "{\"deadzone\":" + String(isDeadzone ? "true" : "false") + "}";
        webSocket.broadcastTXT(payload);
        Serial.println("[Hub Master] Broadcast Deadzone: " + payload);
    }

    // Raw distance broadcast for the Sensor Map's exact-position dot
    void broadcastDistance(int col, float distance) {
        String payload = "{\"col\":" + String(col) + ",\"dist\":" + String(distance, 1) + "}";
        webSocket.broadcastTXT(payload);
    }

private:
    // Broadcasts "S,<col>,<seq>" over UDP to every board connected to the
    // AP so they all know whose turn it is to ping - see the class comment
    // above on why this exists. Runs every SLOT_DURATION_MS.
    void tickSlotSchedule() {
        if (!slotTimer.check()) return;
        currentSlotColumn = (currentSlotColumn + 1) % NUM_LANES;
        slotSeq++;

        char buf[16];
        int n = snprintf(buf, sizeof(buf), "S,%d,%d", currentSlotColumn, slotSeq);
        udp.beginPacket(broadcastAddr, UDP_PORT);
        udp.write((const uint8_t*)buf, n);
        udp.endPacket();
    }

    void pollRemoteNodes() {
        int packetSize = udp.parsePacket();
        if (packetSize <= 0) return;

        char buf[32];
        int len = udp.read(buf, sizeof(buf) - 1);
        if (len <= 0) return;
        buf[len] = '\0';

        // Ignore our own slot-schedule broadcast if the AP ever loops a
        // locally-sent broadcast back to this same socket - harmless either
        // way (an "S,.." packet fails every sscanf below and gets dropped),
        // but skip it explicitly rather than rely on that.
        if (strncmp(buf, "S,", 2) == 0) return;

        // Distance packets are prefixed "D," to avoid ambiguity with whack/deadzone parsing
        if (strncmp(buf, "D,", 2) == 0) {
            int col;
            float dist;
            if (sscanf(buf + 2, "%d,%f", &col, &dist) == 2) {
                broadcastDistance(col, dist);
            }
            return;
        }

        int col, row;
        char stateStr[16];
        
        if (sscanf(buf, "%d,%d", &col, &row) == 2) {
            broadcastWhackTrigger(col, row);
        }
        else if (sscanf(buf, "%d,%15s", &col, stateStr) == 2) {
            if (strcmp(stateStr, "DEADZONE_TRUE") == 0) {
                broadcastDeadzone(true);
            } else if (strcmp(stateStr, "DEADZONE_FALSE") == 0) {
                broadcastDeadzone(false);
            }
        }
    }
};

#endif*/

/*#ifndef HUBWRAPPER_H
#define HUBWRAPPER_H

#include <WiFi.h>
#include <WiFiUdp.h>
#include <WebSocketsServer.h>
#include <Arduino.h>

class HubWrapper {
private:
    const char* ssid;
    const char* password;
    WebSocketsServer webSocket;
    WiFiUDP udp;
    const uint16_t UDP_PORT = 4210;
    const uint16_t WS_PORT = 8080;

public:
    HubWrapper(const char* ssid, const char* password) 
        : ssid(ssid), password(password), webSocket(8080) {}

    void setup() {
        Serial.begin(115200);

        // Start ESP32 Access Point
        WiFi.mode(WIFI_AP);
        WiFi.softAP(ssid, password);

        Serial.println("\n🔥 ESP32 Hub AP Started!");
        Serial.print("Hub IP: ");
        Serial.println(WiFi.softAPIP()); // 192.168.4.1

        udp.begin(UDP_PORT);
        Serial.printf("UDP Listener running on port %u\n", UDP_PORT);

        webSocket.begin();
        webSocket.onEvent([this](uint8_t num, WStype_t type, uint8_t * payload, size_t length) {
            if (type == WStype_CONNECTED) {
                IPAddress ip = webSocket.remoteIP(num);
                Serial.printf("✅ Frontend connected! Client ID: %u | IP: %s\n", num, ip.toString().c_str());
            } else if (type == WStype_DISCONNECTED) {
                Serial.printf("❌ Frontend disconnected! Client ID: %u\n", num);
            }
        });
        Serial.printf("WebSocket Server ready for Vite frontend on ws://192.168.4.1:%u\n", WS_PORT);
    }

    void loop() {
        webSocket.loop();
        pollRemoteNodes();
    }

    void broadcastWhackTrigger(int col, int row) {
        String payload = "{\"col\":" + String(col) + ",\"row\":" + String(row) + "}";
        webSocket.broadcastTXT(payload);
        Serial.println("[Hub Master] Broadcast Local Trigger: " + payload);
    }

    void broadcastDeadzone(bool isDeadzone) {
        String payload = "{\"deadzone\":" + String(isDeadzone ? "true" : "false") + "}";
        webSocket.broadcastTXT(payload);
        Serial.println("[Hub Master] Broadcast Deadzone: " + payload);
    }

    // Raw distance broadcast for the Sensor Map's exact-position dot
    void broadcastDistance(int col, float distance) {
        String payload = "{\"col\":" + String(col) + ",\"dist\":" + String(distance, 1) + "}";
        webSocket.broadcastTXT(payload);
    }

private:
    void pollRemoteNodes() {
        int packetSize = udp.parsePacket();
        if (packetSize <= 0) return;

        char buf[32];
        int len = udp.read(buf, sizeof(buf) - 1);
        if (len <= 0) return;
        buf[len] = '\0';

        // Distance packets are prefixed "D," to avoid ambiguity with whack/deadzone parsing
        if (strncmp(buf, "D,", 2) == 0) {
            int col;
            float dist;
            if (sscanf(buf + 2, "%d,%f", &col, &dist) == 2) {
                broadcastDistance(col, dist);
            }
            return;
        }

        int col, row;
        char stateStr[16];
        
        if (sscanf(buf, "%d,%d", &col, &row) == 2) {
            broadcastWhackTrigger(col, row);
        }
        else if (sscanf(buf, "%d,%15s", &col, stateStr) == 2) {
            if (strcmp(stateStr, "DEADZONE_TRUE") == 0) {
                broadcastDeadzone(true);
            } else if (strcmp(stateStr, "DEADZONE_FALSE") == 0) {
                broadcastDeadzone(false);
            }
        }
    }
};

#endif*/
/*#ifndef HUBWRAPPER_H
#define HUBWRAPPER_H

#include <WiFi.h>
#include <WiFiUdp.h>
#include <WebSocketsServer.h>
#include <Arduino.h>

class HubWrapper {
private:
    const char* ssid;
    const char* password;
    WebSocketsServer webSocket;
    WiFiUDP udp;
    const uint16_t UDP_PORT = 4210;
    const uint16_t WS_PORT = 8080;

public:
    HubWrapper(const char* ssid, const char* password) 
        : ssid(ssid), password(password), webSocket(8080) {}

    void setup() {
        Serial.begin(115200);

        // Start ESP32 Access Point
        WiFi.mode(WIFI_AP);
        WiFi.softAP(ssid, password);

        Serial.println("\n🔥 ESP32 Hub AP Started!");
        Serial.print("Hub IP: ");
        Serial.println(WiFi.softAPIP()); // 192.168.4.1

        udp.begin(UDP_PORT);
        Serial.printf("UDP Listener running on port %u\n", UDP_PORT);

        webSocket.begin();
        webSocket.onEvent([this](uint8_t num, WStype_t type, uint8_t * payload, size_t length) {
            if (type == WStype_CONNECTED) {
                IPAddress ip = webSocket.remoteIP(num);
                Serial.printf("✅ Frontend connected! Client ID: %u | IP: %s\n", num, ip.toString().c_str());
            } else if (type == WStype_DISCONNECTED) {
                Serial.printf("❌ Frontend disconnected! Client ID: %u\n", num);
            }
        });
        Serial.printf("WebSocket Server ready for Vite frontend on ws://192.168.4.1:%u\n", WS_PORT);
    }

    void loop() {
        webSocket.loop();
        pollRemoteNodes();
    }

    void broadcastWhackTrigger(int col, int row) {
        String payload = "{\"col\":" + String(col) + ",\"row\":" + String(row) + "}";
        webSocket.broadcastTXT(payload);
        Serial.println("[Hub Master] Broadcast Local Trigger: " + payload);
    }
//  DEADZONE BROADCAST 
    void broadcastDeadzone(bool isDeadzone) {
        String payload = "{\"deadzone\":" + String(isDeadzone ? "true" : "false") + "}";
        webSocket.broadcastTXT(payload);
        Serial.println("[Hub Master] Broadcast Deadzone: " + payload);
    }
private:
    void pollRemoteNodes() {
        int packetSize = udp.parsePacket();
        if (packetSize <= 0) return;

        char buf[32];
        int len = udp.read(buf, sizeof(buf) - 1);
        if (len <= 0) return;
        buf[len] = '\0';

        int col, row;
        char stateStr[16];
        
        if (sscanf(buf, "%d,%d", &col, &row) == 2) {
            broadcastWhackTrigger(col, row);
        }
        else if (sscanf(buf, "%d,%15s", &col, stateStr) == 2) {
            if (strcmp(stateStr, "DEADZONE_TRUE") == 0) {
                broadcastDeadzone(true);
            } else if (strcmp(stateStr, "DEADZONE_FALSE") == 0) {
                broadcastDeadzone(false);
            }
        }
    }
};

#endif*/