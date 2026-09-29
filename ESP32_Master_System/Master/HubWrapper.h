#ifndef HUBWRAPPER_H
#define HUBWRAPPER_H
 
#include <WiFi.h>
#include <esp_now.h>
#include <WebSocketsServer.h>
#include <Arduino.h>
#include "EspNowMessage.h"
#include "Interval.h"
#include "LaneArbiter.h"
 
static QueueHandle_t g_espNowQueue = nullptr;
 
static void onEspNowRecv(const esp_now_recv_info_t *info, const uint8_t *incomingData, int len) {
    if (len != sizeof(EspNowMessage)) return;
 
    EspNowMessage msg;
    memcpy(&msg, incomingData, sizeof(msg));
    if (msg.magic != 0xA5) return;
 
    if (g_espNowQueue) {
        xQueueSend(g_espNowQueue, &msg, 0);
    }
}
 
class HubWrapper {
private:
    const char* ssid;
    const char* password;
    WebSocketsServer webSocket;
    uint8_t broadcastAddr[6] = {0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};
 
    static const int WIFI_CHANNEL = 1;
 
    // 25ms per slot comfortably covers the worst-case 20ms pulseIn timeout in
    // PlayerDetector::measureDistance() with a small margin, so a column's
    // reading always finishes before the next column's turn starts.
    static const unsigned long SLOT_DURATION_MS = 25;
    Interval slotTimer{SLOT_DURATION_MS};
    int currentSlotColumn = 0;
    int slotSeq = 0;
 
    // Diagnostic only - prints free heap every 30s so we can see, on real
    // hardware, whether heap is genuinely trending downward toward the
    // 10-20 minute freeze (confirms heap exhaustion/fragmentation) or
    // staying flat until the moment it dies (points at something else,
    // e.g. a brownout). Safe to remove once the freeze is root-caused.
    Interval heapLogTimer{30000};
 
    // The radar gets its own 4th slot in the same round-robin, right
    // alongside lanes 0/1/2 - see consumeRadarTurn() below for why.
    static const int RADAR_SLOT = 3;
    static const int NUM_SLOTS = 4;
 
    // For this board's OWN local sensor (the hub is column 1) - tracks
    // whether the current slot has already been acted on, since loop()
    // runs far more often than the slot advances.
    int lastHandledSeq = 0;
    bool haveHandledFirst = false;
 
    // Same bookkeeping as above, but for the radar's own dedicated slot -
    // it's a separate "subscriber" to the schedule so it needs its own
    // dedup state.
    int radarLastHandledSeq = 0;
    bool radarHaveHandledFirst = false;
 
    // Deadband for broadcastDistance() below - see that method for why.
    // Indexed by column (0/1/2).
    float lastSentDist[3] = {999.0f, 999.0f, 999.0f};
    unsigned long lastSentDistTime[3] = {0, 0, 0};
    static const unsigned long DIST_KEEPALIVE_MS = 500;
    static constexpr float DIST_DEADBAND_CM = 1.0f;
 
    // Decides which lane is allowed to register a whack right now, purely
    // from the 3 arrays' own readings - see LaneArbiter.h for the full
    // reasoning (the radar deliberately has no vote here). All 3 lanes'
    // whacks/distances (local + the two Aggregates', arriving via
    // drainEspNow()) funnel through the broadcast* methods below, so this
    // is the one place that needs to know about it.
    LaneArbiter laneArbiter;
 
public:
    HubWrapper(const char* ssid, const char* password)
        : ssid(ssid), password(password), webSocket(8080) {}
 
    void setup() {
        Serial.begin(115200);
 
        WiFi.mode(WIFI_AP);
        WiFi.softAP(ssid, password, WIFI_CHANNEL);
 
        Serial.println("\n🔥 ESP32 Hub AP Started!");
        Serial.print("Hub IP: ");
        Serial.println(WiFi.softAPIP());
 
        g_espNowQueue = xQueueCreate(32, sizeof(EspNowMessage));
 
        if (esp_now_init() != ESP_OK) {
            Serial.println("❌ ESP-NOW init failed");
        } else {
            esp_now_register_recv_cb(onEspNowRecv);
 
            esp_now_peer_info_t peerInfo = {};
            memcpy(peerInfo.peer_addr, broadcastAddr, 6);
            peerInfo.channel = WIFI_CHANNEL;
            peerInfo.encrypt = false;
            if (!esp_now_is_peer_exist(broadcastAddr)) {
                esp_now_add_peer(&peerInfo);
            }
 
            Serial.println("✅ ESP-NOW ready (recv + slot broadcast)");
        }
 
        webSocket.begin();
        webSocket.onEvent([this](uint8_t num, WStype_t type, uint8_t * payload, size_t length) {
            if (type == WStype_CONNECTED) {
                IPAddress ip = webSocket.remoteIP(num);
                Serial.printf("✅ Frontend connected! Client ID: %u | IP: %s\n", num, ip.toString().c_str());
            } else if (type == WStype_DISCONNECTED) {
                Serial.printf("❌ Frontend disconnected! Client ID: %u\n", num);
            }
        });
        Serial.println("WebSocket Server ready for Vite frontend on ws://192.168.4.1:8080");
    }
 
    void loop() {
        webSocket.loop();
        drainEspNow();
        tickSlotSchedule();
        laneArbiter.tick(); // belt-and-braces lock release if a lane goes silent
 
        if (heapLogTimer.check()) {
            Serial.printf("[heap] free=%u minFree=%u uptimeSec=%lu\n",
                          ESP.getFreeHeap(), ESP.getMinFreeHeap(), millis() / 1000);
        }
    }
 
    // Returns true exactly once per slot when it's myColumn's turn - call
    // this from the hub's own main loop() to gate its local PlayerDetector.
    bool consumeTurn(uint8_t myColumn) {
        if (currentSlotColumn != myColumn) return false;
        if (haveHandledFirst && slotSeq == lastHandledSeq) return false;
        lastHandledSeq = slotSeq;
        haveHandledFirst = true;
        return true;
    }
 
    // Same idea as consumeTurn(), but for the radar's own dedicated slot -
    // call this from Master.ino to gate RadarScanner::update() instead of
    // firing it on its own independent timer.
    //
    // The radar used to ping on a totally separate ~20ms timer, uncoupled
    // from this schedule entirely. That's exactly the crosstalk problem
    // the slot schedule exists to prevent, just applied to a 4th emitter
    // instead of the original 3: the radar sensor sits right next to the
    // Hub's own lane-1 sensor on the same enclosure, so whenever its pulse
    // happened to go out at nearly the same instant as lane 1's (or
    // occasionally an Aggregate's), the two echoes could cross-talk in the
    // air - lane 1 picking up the radar's pulse or vice versa - and show
    // up as lane 1's reading randomly jumping between "no echo" and bogus
    // distances even with nobody on the field. Giving the radar its own
    // slot in the same round-robin as the 3 lanes guarantees only one
    // ultrasonic sensor on the whole rig is ever actually pinging at once.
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
        // Fixed buffer + snprintf instead of Arduino String concatenation.
        // This method, broadcastDeadzone(), broadcastDistance() and
        // broadcastRadar() together are the Hub's single busiest stretch of
        // code - broadcastDistance() alone fires ~37 times/sec (3 lanes at
        // 80ms each) and broadcastRadar() ~50 times/sec (20ms sweep step).
        // Every String concatenation does its own heap malloc/free, and at
        // that rate - tens of thousands of allocations over a 10-15 minute
        // game - the heap fragments badly enough that the WiFi/ESP-NOW
        // stack (which needs its own contiguous allocations for TX/RX
        // buffers) eventually can't get the memory it needs and quietly
        // stops working, which matches "plays fine for a while, then the
        // board stops connecting until it's power-cycled with EN." None of
        // these broadcast methods allocate on the heap any more.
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
 
    void broadcastDistance(int col, float distance) {
        // Feed the arbiter unconditionally (BEFORE the deadband check below)
        // so the lock's timeout tracking and release-on-no-detection logic
        // sees every single reading, not just the ones that get broadcast
        // over WebSocket - this must never be skipped or the lock could
        // fail to release when it should.
        laneArbiter.noteLaneDistance(col, distance);
 
        // Highest-frequency broadcast on the board (~37/sec across all 3
        // lanes at the old fixed 80ms cadence) - see the heap-fragmentation
        // note in broadcastWhackTrigger(). Most of those calls happen while
        // nobody's there and the reading is flat (999cm no-echo), so only
        // actually send over WebSocket when the value has moved by more
        // than DIST_DEADBAND_CM since the last send, or DIST_KEEPALIVE_MS
        // has passed with nothing sent (so the Sensor Map/Position tabs
        // still see this lane as "alive" even while it's idle). Cuts the
        // sustained WebSocketsServer call volume dramatically during idle
        // stretches - which is most of a game - without losing any
        // responsiveness while someone's actually on the field, since a
        // real approach/departure always exceeds the 1cm deadband on the
        // very next 80ms reading.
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
 
    // Nested under its own "radar" key so it can't collide with the
    // per-lane {"col":..,"dist":..} shape above - the frontend tells them
    // apart by which key is present.
    //
    // Deliberately NOT fed into laneArbiter - see LaneArbiter.h's class
    // comment for why letting the sweep vote on the lock caused it to
    // jump across all 3 lanes on its own. This is purely a diagnostic
    // stream for the Sensor Map's radar panel and the Position tab, which
    // uses it only to refine X for whichever lane the arrays already hold.
    //
    // Busiest broadcast on the board (~50/sec, one per 20ms sweep step) -
    // see the heap-fragmentation note in broadcastWhackTrigger().
    void broadcastRadar(int angleDeg, float distanceCm) {
        char buf[64];
        int n = snprintf(buf, sizeof(buf), "{\"radar\":{\"angle\":%d,\"dist\":%.1f}}", angleDeg, distanceCm);
        webSocket.broadcastTXT((uint8_t*)buf, (size_t)n);
    }
 
private:
    void tickSlotSchedule() {
        // 4-way round robin now: lanes 0/1/2, then the radar's own
        // RADAR_SLOT (3) - see consumeRadarTurn(). A slot value of 3 never
        // matches either Aggregate's column (0 or 2) or the Hub's own
        // MY_COLUMN (1), so it's a genuine "nobody's turn but the radar's"
        // slot as far as the lane sensors are concerned.
        if (!slotTimer.check()) return;
        currentSlotColumn = (currentSlotColumn + 1) % NUM_SLOTS;
        slotSeq++;
 
        EspNowMessage msg{};
        msg.magic = 0xA5;
        msg.type = MSG_SLOT;
        msg.col = currentSlotColumn;
        msg.seq = slotSeq;
        esp_now_send(broadcastAddr, (uint8_t*)&msg, sizeof(msg));
    }
 
    void drainEspNow() {
        EspNowMessage msg;
        while (xQueueReceive(g_espNowQueue, &msg, 0) == pdTRUE) {
            switch (msg.type) {
                case MSG_WHACK:
                    broadcastWhackTrigger(msg.col, msg.row);
                    break;
                case MSG_DEADZONE:
                    broadcastDeadzone(msg.isDeadzone != 0);
                    break;
                case MSG_DISTANCE:
                    broadcastDistance(msg.col, msg.distance);
                    break;
                default:
                    break; // MSG_SLOT never arrives here - the hub only ever sends it
            }
        }
    }
};
 
#endif

/*#ifndef HUBWRAPPER_H
#define HUBWRAPPER_H
 
#include <WiFi.h>
#include <esp_now.h>
#include <WebSocketsServer.h>
#include <Arduino.h>
#include "EspNowMessage.h"
#include "Interval.h"
#include "LaneArbiter.h"
 
static QueueHandle_t g_espNowQueue = nullptr;
 
static void onEspNowRecv(const esp_now_recv_info_t *info, const uint8_t *incomingData, int len) {
    if (len != sizeof(EspNowMessage)) return;
 
    EspNowMessage msg;
    memcpy(&msg, incomingData, sizeof(msg));
    if (msg.magic != 0xA5) return;
 
    if (g_espNowQueue) {
        xQueueSend(g_espNowQueue, &msg, 0);
    }
}
 
class HubWrapper {
private:
    const char* ssid;
    const char* password;
    WebSocketsServer webSocket;
    uint8_t broadcastAddr[6] = {0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};
 
    static const int WIFI_CHANNEL = 1;
 
    // 25ms per slot comfortably covers the worst-case 20ms pulseIn timeout in
    // PlayerDetector::measureDistance() with a small margin, so a column's
    // reading always finishes before the next column's turn starts.
    static const unsigned long SLOT_DURATION_MS = 25;
    Interval slotTimer{SLOT_DURATION_MS};
    int currentSlotColumn = 0;
    int slotSeq = 0;
 
    // Diagnostic only - prints free heap every 30s so we can see, on real
    // hardware, whether heap is genuinely trending downward toward the
    // 10-20 minute freeze (confirms heap exhaustion/fragmentation) or
    // staying flat until the moment it dies (points at something else,
    // e.g. a brownout). Safe to remove once the freeze is root-caused.
    Interval heapLogTimer{30000};
 
    // The radar gets its own 4th slot in the same round-robin, right
    // alongside lanes 0/1/2 - see consumeRadarTurn() below for why.
    static const int RADAR_SLOT = 3;
    static const int NUM_SLOTS = 4;
 
    // For this board's OWN local sensor (the hub is column 1) - tracks
    // whether the current slot has already been acted on, since loop()
    // runs far more often than the slot advances.
    int lastHandledSeq = 0;
    bool haveHandledFirst = false;
 
    // Same bookkeeping as above, but for the radar's own dedicated slot -
    // it's a separate "subscriber" to the schedule so it needs its own
    // dedup state.
    int radarLastHandledSeq = 0;
    bool radarHaveHandledFirst = false;
 
    // Decides which lane is allowed to register a whack right now, purely
    // from the 3 arrays' own readings - see LaneArbiter.h for the full
    // reasoning (the radar deliberately has no vote here). All 3 lanes'
    // whacks/distances (local + the two Aggregates', arriving via
    // drainEspNow()) funnel through the broadcast* methods below, so this
    // is the one place that needs to know about it.
    LaneArbiter laneArbiter;
 
public:
    HubWrapper(const char* ssid, const char* password)
        : ssid(ssid), password(password), webSocket(8080) {}
 
    void setup() {
        Serial.begin(115200);
 
        WiFi.mode(WIFI_AP);
        WiFi.softAP(ssid, password, WIFI_CHANNEL);
 
        Serial.println("\n🔥 ESP32 Hub AP Started!");
        Serial.print("Hub IP: ");
        Serial.println(WiFi.softAPIP());
 
        g_espNowQueue = xQueueCreate(32, sizeof(EspNowMessage));
 
        if (esp_now_init() != ESP_OK) {
            Serial.println("❌ ESP-NOW init failed");
        } else {
            esp_now_register_recv_cb(onEspNowRecv);
 
            esp_now_peer_info_t peerInfo = {};
            memcpy(peerInfo.peer_addr, broadcastAddr, 6);
            peerInfo.channel = WIFI_CHANNEL;
            peerInfo.encrypt = false;
            if (!esp_now_is_peer_exist(broadcastAddr)) {
                esp_now_add_peer(&peerInfo);
            }
 
            Serial.println("✅ ESP-NOW ready (recv + slot broadcast)");
        }
 
        webSocket.begin();
        webSocket.onEvent([this](uint8_t num, WStype_t type, uint8_t * payload, size_t length) {
            if (type == WStype_CONNECTED) {
                IPAddress ip = webSocket.remoteIP(num);
                Serial.printf("✅ Frontend connected! Client ID: %u | IP: %s\n", num, ip.toString().c_str());
            } else if (type == WStype_DISCONNECTED) {
                Serial.printf("❌ Frontend disconnected! Client ID: %u\n", num);
            }
        });
        Serial.println("WebSocket Server ready for Vite frontend on ws://192.168.4.1:8080");
    }
 
    void loop() {
        webSocket.loop();
        drainEspNow();
        tickSlotSchedule();
        laneArbiter.tick(); // belt-and-braces lock release if a lane goes silent
 
        if (heapLogTimer.check()) {
            Serial.printf("[heap] free=%u minFree=%u uptimeSec=%lu\n",
                          ESP.getFreeHeap(), ESP.getMinFreeHeap(), millis() / 1000);
        }
    }
 
    // Returns true exactly once per slot when it's myColumn's turn - call
    // this from the hub's own main loop() to gate its local PlayerDetector.
    bool consumeTurn(uint8_t myColumn) {
        if (currentSlotColumn != myColumn) return false;
        if (haveHandledFirst && slotSeq == lastHandledSeq) return false;
        lastHandledSeq = slotSeq;
        haveHandledFirst = true;
        return true;
    }
 
    // Same idea as consumeTurn(), but for the radar's own dedicated slot -
    // call this from Master.ino to gate RadarScanner::update() instead of
    // firing it on its own independent timer.
    //
    // The radar used to ping on a totally separate ~20ms timer, uncoupled
    // from this schedule entirely. That's exactly the crosstalk problem
    // the slot schedule exists to prevent, just applied to a 4th emitter
    // instead of the original 3: the radar sensor sits right next to the
    // Hub's own lane-1 sensor on the same enclosure, so whenever its pulse
    // happened to go out at nearly the same instant as lane 1's (or
    // occasionally an Aggregate's), the two echoes could cross-talk in the
    // air - lane 1 picking up the radar's pulse or vice versa - and show
    // up as lane 1's reading randomly jumping between "no echo" and bogus
    // distances even with nobody on the field. Giving the radar its own
    // slot in the same round-robin as the 3 lanes guarantees only one
    // ultrasonic sensor on the whole rig is ever actually pinging at once.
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
        // Fixed buffer + snprintf instead of Arduino String concatenation.
        // This method, broadcastDeadzone(), broadcastDistance() and
        // broadcastRadar() together are the Hub's single busiest stretch of
        // code - broadcastDistance() alone fires ~37 times/sec (3 lanes at
        // 80ms each) and broadcastRadar() ~50 times/sec (20ms sweep step).
        // Every String concatenation does its own heap malloc/free, and at
        // that rate - tens of thousands of allocations over a 10-15 minute
        // game - the heap fragments badly enough that the WiFi/ESP-NOW
        // stack (which needs its own contiguous allocations for TX/RX
        // buffers) eventually can't get the memory it needs and quietly
        // stops working, which matches "plays fine for a while, then the
        // board stops connecting until it's power-cycled with EN." None of
        // these broadcast methods allocate on the heap any more.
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
 
    void broadcastDistance(int col, float distance) {
        // Feed the arbiter too, so the lock tracks the locked lane's
        // continuous movement and releases the instant it genuinely stops
        // detecting - not just on the next whack. This does NOT filter
        // what gets sent below: the Sensor Map and Position tabs get every
        // lane's raw stream regardless (they already do their own
        // client-side arbitration for display purposes) - only the actual
        // game whack trigger above is gated.
        laneArbiter.noteLaneDistance(col, distance);
 
        // Highest-frequency broadcast on the board (~37/sec across all 3
        // lanes) - see the heap-fragmentation note in broadcastWhackTrigger().
        char buf[48];
        int n = snprintf(buf, sizeof(buf), "{\"col\":%d,\"dist\":%.1f}", col, distance);
        webSocket.broadcastTXT((uint8_t*)buf, (size_t)n);
    }
 
    // Nested under its own "radar" key so it can't collide with the
    // per-lane {"col":..,"dist":..} shape above - the frontend tells them
    // apart by which key is present.
    //
    // Deliberately NOT fed into laneArbiter - see LaneArbiter.h's class
    // comment for why letting the sweep vote on the lock caused it to
    // jump across all 3 lanes on its own. This is purely a diagnostic
    // stream for the Sensor Map's radar panel and the Position tab, which
    // uses it only to refine X for whichever lane the arrays already hold.
    //
    // Busiest broadcast on the board (~50/sec, one per 20ms sweep step) -
    // see the heap-fragmentation note in broadcastWhackTrigger().
    void broadcastRadar(int angleDeg, float distanceCm) {
        char buf[64];
        int n = snprintf(buf, sizeof(buf), "{\"radar\":{\"angle\":%d,\"dist\":%.1f}}", angleDeg, distanceCm);
        webSocket.broadcastTXT((uint8_t*)buf, (size_t)n);
    }
 
private:
    void tickSlotSchedule() {
        // 4-way round robin now: lanes 0/1/2, then the radar's own
        // RADAR_SLOT (3) - see consumeRadarTurn(). A slot value of 3 never
        // matches either Aggregate's column (0 or 2) or the Hub's own
        // MY_COLUMN (1), so it's a genuine "nobody's turn but the radar's"
        // slot as far as the lane sensors are concerned.
        if (!slotTimer.check()) return;
        currentSlotColumn = (currentSlotColumn + 1) % NUM_SLOTS;
        slotSeq++;
 
        EspNowMessage msg{};
        msg.magic = 0xA5;
        msg.type = MSG_SLOT;
        msg.col = currentSlotColumn;
        msg.seq = slotSeq;
        esp_now_send(broadcastAddr, (uint8_t*)&msg, sizeof(msg));
    }
 
    void drainEspNow() {
        EspNowMessage msg;
        while (xQueueReceive(g_espNowQueue, &msg, 0) == pdTRUE) {
            switch (msg.type) {
                case MSG_WHACK:
                    broadcastWhackTrigger(msg.col, msg.row);
                    break;
                case MSG_DEADZONE:
                    broadcastDeadzone(msg.isDeadzone != 0);
                    break;
                case MSG_DISTANCE:
                    broadcastDistance(msg.col, msg.distance);
                    break;
                default:
                    break; // MSG_SLOT never arrives here - the hub only ever sends it
            }
        }
    }
};
 
#endif*/

/*#ifndef HUBWRAPPER_H
#define HUBWRAPPER_H

#include <WiFi.h>
#include <esp_now.h>
#include <WebSocketsServer.h>
#include <Arduino.h>
#include "EspNowMessage.h"
#include "Interval.h"
#include "LaneArbiter.h"

static QueueHandle_t g_espNowQueue = nullptr;

static void onEspNowRecv(const esp_now_recv_info_t *info, const uint8_t *incomingData, int len) {
    if (len != sizeof(EspNowMessage)) return;

    EspNowMessage msg;
    memcpy(&msg, incomingData, sizeof(msg));
    if (msg.magic != 0xA5) return;

    if (g_espNowQueue) {
        xQueueSend(g_espNowQueue, &msg, 0);
    }
}

class HubWrapper {
private:
    const char* ssid;
    const char* password;
    WebSocketsServer webSocket;
    uint8_t broadcastAddr[6] = {0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};

    static const int WIFI_CHANNEL = 1;

    // 25ms per slot comfortably covers the worst-case 20ms pulseIn timeout in
    // PlayerDetector::measureDistance() with a small margin, so a column's
    // reading always finishes before the next column's turn starts.
    static const unsigned long SLOT_DURATION_MS = 25;
    Interval slotTimer{SLOT_DURATION_MS};
    int currentSlotColumn = 0;
    int slotSeq = 0;

    // For this board's OWN local sensor (the hub is column 1) - tracks
    // whether the current slot has already been acted on, since loop()
    // runs far more often than the slot advances.
    int lastHandledSeq = 0;
    bool haveHandledFirst = false;

    // Decides which lane is allowed to register a whack right now, purely
    // from the 3 arrays' own readings - see LaneArbiter.h for the full
    // reasoning (the radar deliberately has no vote here). All 3 lanes'
    // whacks/distances (local + the two Aggregates', arriving via
    // drainEspNow()) funnel through the broadcast* methods below, so this
    // is the one place that needs to know about it.
    LaneArbiter laneArbiter;

public:
    HubWrapper(const char* ssid, const char* password)
        : ssid(ssid), password(password), webSocket(8080) {}

    void setup() {
        Serial.begin(115200);

        WiFi.mode(WIFI_AP);
        WiFi.softAP(ssid, password, WIFI_CHANNEL);

        Serial.println("\n🔥 ESP32 Hub AP Started!");
        Serial.print("Hub IP: ");
        Serial.println(WiFi.softAPIP());

        g_espNowQueue = xQueueCreate(32, sizeof(EspNowMessage));

        if (esp_now_init() != ESP_OK) {
            Serial.println("❌ ESP-NOW init failed");
        } else {
            esp_now_register_recv_cb(onEspNowRecv);

            esp_now_peer_info_t peerInfo = {};
            memcpy(peerInfo.peer_addr, broadcastAddr, 6);
            peerInfo.channel = WIFI_CHANNEL;
            peerInfo.encrypt = false;
            if (!esp_now_is_peer_exist(broadcastAddr)) {
                esp_now_add_peer(&peerInfo);
            }

            Serial.println("✅ ESP-NOW ready (recv + slot broadcast)");
        }

        webSocket.begin();
        webSocket.onEvent([this](uint8_t num, WStype_t type, uint8_t * payload, size_t length) {
            if (type == WStype_CONNECTED) {
                IPAddress ip = webSocket.remoteIP(num);
                Serial.printf("✅ Frontend connected! Client ID: %u | IP: %s\n", num, ip.toString().c_str());
            } else if (type == WStype_DISCONNECTED) {
                Serial.printf("❌ Frontend disconnected! Client ID: %u\n", num);
            }
        });
        Serial.println("WebSocket Server ready for Vite frontend on ws://192.168.4.1:8080");
    }

    void loop() {
        webSocket.loop();
        drainEspNow();
        tickSlotSchedule();
        laneArbiter.tick(); // belt-and-braces lock release if a lane goes silent
    }

    // Returns true exactly once per slot when it's myColumn's turn - call
    // this from the hub's own main loop() to gate its local PlayerDetector.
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
        // Fixed buffer + snprintf instead of Arduino String concatenation.
        // This method, broadcastDeadzone(), broadcastDistance() and
        // broadcastRadar() together are the Hub's single busiest stretch of
        // code - broadcastDistance() alone fires ~37 times/sec (3 lanes at
        // 80ms each) and broadcastRadar() ~50 times/sec (20ms sweep step).
        // Every String concatenation does its own heap malloc/free, and at
        // that rate - tens of thousands of allocations over a 10-15 minute
        // game - the heap fragments badly enough that the WiFi/ESP-NOW
        // stack (which needs its own contiguous allocations for TX/RX
        // buffers) eventually can't get the memory it needs and quietly
        // stops working, which matches "plays fine for a while, then the
        // board stops connecting until it's power-cycled with EN." None of
        // these broadcast methods allocate on the heap any more.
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

    void broadcastDistance(int col, float distance) {
        // Feed the arbiter too, so the lock tracks the locked lane's
        // continuous movement and releases the instant it genuinely stops
        // detecting - not just on the next whack. This does NOT filter
        // what gets sent below: the Sensor Map and Position tabs get every
        // lane's raw stream regardless (they already do their own
        // client-side arbitration for display purposes) - only the actual
        // game whack trigger above is gated.
        laneArbiter.noteLaneDistance(col, distance);

        // Highest-frequency broadcast on the board (~37/sec across all 3
        // lanes) - see the heap-fragmentation note in broadcastWhackTrigger().
        char buf[48];
        int n = snprintf(buf, sizeof(buf), "{\"col\":%d,\"dist\":%.1f}", col, distance);
        webSocket.broadcastTXT((uint8_t*)buf, (size_t)n);
    }

    // Nested under its own "radar" key so it can't collide with the
    // per-lane {"col":..,"dist":..} shape above - the frontend tells them
    // apart by which key is present.
    //
    // Deliberately NOT fed into laneArbiter - see LaneArbiter.h's class
    // comment for why letting the sweep vote on the lock caused it to
    // jump across all 3 lanes on its own. This is purely a diagnostic
    // stream for the Sensor Map's radar panel and the Position tab, which
    // uses it only to refine X for whichever lane the arrays already hold.
    //
    // Busiest broadcast on the board (~50/sec, one per 20ms sweep step) -
    // see the heap-fragmentation note in broadcastWhackTrigger().
    void broadcastRadar(int angleDeg, float distanceCm) {
        char buf[64];
        int n = snprintf(buf, sizeof(buf), "{\"radar\":{\"angle\":%d,\"dist\":%.1f}}", angleDeg, distanceCm);
        webSocket.broadcastTXT((uint8_t*)buf, (size_t)n);
    }

private:
    void tickSlotSchedule() {
        if (!slotTimer.check()) return;
        currentSlotColumn = (currentSlotColumn + 1) % 3;
        slotSeq++;

        EspNowMessage msg{};
        msg.magic = 0xA5;
        msg.type = MSG_SLOT;
        msg.col = currentSlotColumn;
        msg.seq = slotSeq;
        esp_now_send(broadcastAddr, (uint8_t*)&msg, sizeof(msg));
    }

    void drainEspNow() {
        EspNowMessage msg;
        while (xQueueReceive(g_espNowQueue, &msg, 0) == pdTRUE) {
            switch (msg.type) {
                case MSG_WHACK:
                    broadcastWhackTrigger(msg.col, msg.row);
                    break;
                case MSG_DEADZONE:
                    broadcastDeadzone(msg.isDeadzone != 0);
                    break;
                case MSG_DISTANCE:
                    broadcastDistance(msg.col, msg.distance);
                    break;
                default:
                    break; // MSG_SLOT never arrives here - the hub only ever sends it
            }
        }
    }
};

#endif*/
//Version 2.0.0
/*#ifndef HUBWRAPPER_H
#define HUBWRAPPER_H

#include <WiFi.h>
#include <esp_now.h>
#include <WebSocketsServer.h>
#include <Arduino.h>
#include "EspNowMessage.h"
#include "Interval.h"
#include "LaneArbiter.h"

static QueueHandle_t g_espNowQueue = nullptr;

static void onEspNowRecv(const esp_now_recv_info_t *info, const uint8_t *incomingData, int len) {
    if (len != sizeof(EspNowMessage)) return;

    EspNowMessage msg;
    memcpy(&msg, incomingData, sizeof(msg));
    if (msg.magic != 0xA5) return;

    if (g_espNowQueue) {
        xQueueSend(g_espNowQueue, &msg, 0);
    }
}

class HubWrapper {
private:
    const char* ssid;
    const char* password;
    WebSocketsServer webSocket;
    uint8_t broadcastAddr[6] = {0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};

    static const int WIFI_CHANNEL = 1;

    // 25ms per slot comfortably covers the worst-case 20ms pulseIn timeout in
    // PlayerDetector::measureDistance() with a small margin, so a column's
    // reading always finishes before the next column's turn starts.
    static const unsigned long SLOT_DURATION_MS = 25;
    Interval slotTimer{SLOT_DURATION_MS};
    int currentSlotColumn = 0;
    int slotSeq = 0;

    // For this board's OWN local sensor (the hub is column 1) - tracks
    // whether the current slot has already been acted on, since loop()
    // runs far more often than the slot advances.
    int lastHandledSeq = 0;
    bool haveHandledFirst = false;

    // Decides which lane is allowed to register a whack right now - see
    // LaneArbiter.h for the full reasoning. All 3 lanes' whacks/distances
    // (local + the two Aggregates', arriving via drainEspNow()) and the
    // Hub's own radar all funnel through the broadcast* methods below, so
    // this is the one place that needs to know about it.
    LaneArbiter laneArbiter;

public:
    HubWrapper(const char* ssid, const char* password)
        : ssid(ssid), password(password), webSocket(8080) {}

    void setup() {
        Serial.begin(115200);

        WiFi.mode(WIFI_AP);
        WiFi.softAP(ssid, password, WIFI_CHANNEL);

        Serial.println("\n🔥 ESP32 Hub AP Started!");
        Serial.print("Hub IP: ");
        Serial.println(WiFi.softAPIP());

        g_espNowQueue = xQueueCreate(32, sizeof(EspNowMessage));

        if (esp_now_init() != ESP_OK) {
            Serial.println("❌ ESP-NOW init failed");
        } else {
            esp_now_register_recv_cb(onEspNowRecv);

            esp_now_peer_info_t peerInfo = {};
            memcpy(peerInfo.peer_addr, broadcastAddr, 6);
            peerInfo.channel = WIFI_CHANNEL;
            peerInfo.encrypt = false;
            if (!esp_now_is_peer_exist(broadcastAddr)) {
                esp_now_add_peer(&peerInfo);
            }

            Serial.println("✅ ESP-NOW ready (recv + slot broadcast)");
        }

        webSocket.begin();
        webSocket.onEvent([this](uint8_t num, WStype_t type, uint8_t * payload, size_t length) {
            if (type == WStype_CONNECTED) {
                IPAddress ip = webSocket.remoteIP(num);
                Serial.printf("✅ Frontend connected! Client ID: %u | IP: %s\n", num, ip.toString().c_str());
            } else if (type == WStype_DISCONNECTED) {
                Serial.printf("❌ Frontend disconnected! Client ID: %u\n", num);
            }
        });
        Serial.println("WebSocket Server ready for Vite frontend on ws://192.168.4.1:8080");
    }

    void loop() {
        webSocket.loop();
        drainEspNow();
        tickSlotSchedule();
        laneArbiter.tick(); // belt-and-braces lock release if a lane goes silent
    }

    // Returns true exactly once per slot when it's myColumn's turn - call
    // this from the hub's own main loop() to gate its local PlayerDetector.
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
            Serial.println("[Hub Master] Dropped whack from col " + String(col) +
                            " - lane " + String(laneArbiter.getActiveLane()) + " holds the lock");
            return;
        }
        String payload = "{\"col\":" + String(col) + ",\"row\":" + String(row) + "}";
        webSocket.broadcastTXT(payload);
        Serial.println("[Hub Master] Broadcast Local Trigger: " + payload);
    }

    void broadcastDeadzone(bool isDeadzone) {
        String payload = "{\"deadzone\":" + String(isDeadzone ? "true" : "false") + "}";
        webSocket.broadcastTXT(payload);
        Serial.println("[Hub Master] Broadcast Deadzone: " + payload);
    }

    void broadcastDistance(int col, float distance) {
        // Feed the arbiter too, so the lock tracks the locked lane's
        // continuous movement and releases the instant it genuinely stops
        // detecting - not just on the next whack. This does NOT filter
        // what gets sent below: the Sensor Map and Position tabs get every
        // lane's raw stream regardless (they already do their own
        // client-side arbitration for display purposes) - only the actual
        // game whack trigger above is gated.
        laneArbiter.noteLaneDistance(col, distance);

        String payload = "{\"col\":" + String(col) + ",\"dist\":" + String(distance, 1) + "}";
        webSocket.broadcastTXT(payload);
    }

    // Nested under its own "radar" key so it can't collide with the
    // per-lane {"col":..,"dist":..} shape above - the frontend tells them
    // apart by which key is present.
    void broadcastRadar(int angleDeg, float distanceCm) {
        // The radar is the absolute position reference - an in-field
        // reading (re)claims the lock outright. See LaneArbiter.h.
        laneArbiter.noteRadar(angleDeg, distanceCm);

        String payload = "{\"radar\":{\"angle\":" + String(angleDeg) +
                          ",\"dist\":" + String(distanceCm, 1) + "}}";
        webSocket.broadcastTXT(payload);
    }

private:
    void tickSlotSchedule() {
        if (!slotTimer.check()) return;
        currentSlotColumn = (currentSlotColumn + 1) % 3;
        slotSeq++;

        EspNowMessage msg{};
        msg.magic = 0xA5;
        msg.type = MSG_SLOT;
        msg.col = currentSlotColumn;
        msg.seq = slotSeq;
        esp_now_send(broadcastAddr, (uint8_t*)&msg, sizeof(msg));
    }

    void drainEspNow() {
        EspNowMessage msg;
        while (xQueueReceive(g_espNowQueue, &msg, 0) == pdTRUE) {
            switch (msg.type) {
                case MSG_WHACK:
                    broadcastWhackTrigger(msg.col, msg.row);
                    break;
                case MSG_DEADZONE:
                    broadcastDeadzone(msg.isDeadzone != 0);
                    break;
                case MSG_DISTANCE:
                    broadcastDistance(msg.col, msg.distance);
                    break;
                default:
                    break; // MSG_SLOT never arrives here - the hub only ever sends it
            }
        }
    }
};

#endif*/
//version 1.0.0
/*#ifndef HUBWRAPPER_H
#define HUBWRAPPER_H

#include <WiFi.h>
#include <esp_now.h>
#include <WebSocketsServer.h>
#include <Arduino.h>
#include "EspNowMessage.h"
#include "Interval.h"

static QueueHandle_t g_espNowQueue = nullptr;

static void onEspNowRecv(const esp_now_recv_info_t *info, const uint8_t *incomingData, int len) {
    if (len != sizeof(EspNowMessage)) return;

    EspNowMessage msg;
    memcpy(&msg, incomingData, sizeof(msg));
    if (msg.magic != 0xA5) return;

    if (g_espNowQueue) {
        xQueueSend(g_espNowQueue, &msg, 0);
    }
}

class HubWrapper {
private:
    const char* ssid;
    const char* password;
    WebSocketsServer webSocket;
    uint8_t broadcastAddr[6] = {0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};

    static const int WIFI_CHANNEL = 1;

    // 25ms per slot comfortably covers the worst-case 20ms pulseIn timeout in
    // PlayerDetector::measureDistance() with a small margin, so a column's
    // reading always finishes before the next column's turn starts.
    static const unsigned long SLOT_DURATION_MS = 25;
    Interval slotTimer{SLOT_DURATION_MS};
    int currentSlotColumn = 0;
    int slotSeq = 0;

    // For this board's OWN local sensor (the hub is column 1) - tracks
    // whether the current slot has already been acted on, since loop()
    // runs far more often than the slot advances.
    int lastHandledSeq = 0;
    bool haveHandledFirst = false;

public:
    HubWrapper(const char* ssid, const char* password)
        : ssid(ssid), password(password), webSocket(8080) {}

    void setup() {
        Serial.begin(115200);

        WiFi.mode(WIFI_AP);
        WiFi.softAP(ssid, password, WIFI_CHANNEL);

        Serial.println("\n🔥 ESP32 Hub AP Started!");
        Serial.print("Hub IP: ");
        Serial.println(WiFi.softAPIP());

        g_espNowQueue = xQueueCreate(32, sizeof(EspNowMessage));

        if (esp_now_init() != ESP_OK) {
            Serial.println("❌ ESP-NOW init failed");
        } else {
            esp_now_register_recv_cb(onEspNowRecv);

            esp_now_peer_info_t peerInfo = {};
            memcpy(peerInfo.peer_addr, broadcastAddr, 6);
            peerInfo.channel = WIFI_CHANNEL;
            peerInfo.encrypt = false;
            if (!esp_now_is_peer_exist(broadcastAddr)) {
                esp_now_add_peer(&peerInfo);
            }

            Serial.println("✅ ESP-NOW ready (recv + slot broadcast)");
        }

        webSocket.begin();
        webSocket.onEvent([this](uint8_t num, WStype_t type, uint8_t * payload, size_t length) {
            if (type == WStype_CONNECTED) {
                IPAddress ip = webSocket.remoteIP(num);
                Serial.printf("✅ Frontend connected! Client ID: %u | IP: %s\n", num, ip.toString().c_str());
            } else if (type == WStype_DISCONNECTED) {
                Serial.printf("❌ Frontend disconnected! Client ID: %u\n", num);
            }
        });
        Serial.println("WebSocket Server ready for Vite frontend on ws://192.168.4.1:8080");
    }

    void loop() {
        webSocket.loop();
        drainEspNow();
        tickSlotSchedule();
    }

    // Returns true exactly once per slot when it's myColumn's turn - call
    // this from the hub's own main loop() to gate its local PlayerDetector.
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

    void broadcastDistance(int col, float distance) {
        String payload = "{\"col\":" + String(col) + ",\"dist\":" + String(distance, 1) + "}";
        webSocket.broadcastTXT(payload);
    }

    // Nested under its own "radar" key so it can't collide with the
    // per-lane {"col":..,"dist":..} shape above - the frontend tells them
    // apart by which key is present.
    void broadcastRadar(int angleDeg, float distanceCm) {
        String payload = "{\"radar\":{\"angle\":" + String(angleDeg) +
                          ",\"dist\":" + String(distanceCm, 1) + "}}";
        webSocket.broadcastTXT(payload);
    }

private:
    void tickSlotSchedule() {
        if (!slotTimer.check()) return;
        currentSlotColumn = (currentSlotColumn + 1) % 3;
        slotSeq++;

        EspNowMessage msg{};
        msg.magic = 0xA5;
        msg.type = MSG_SLOT;
        msg.col = currentSlotColumn;
        msg.seq = slotSeq;
        esp_now_send(broadcastAddr, (uint8_t*)&msg, sizeof(msg));
    }

    void drainEspNow() {
        EspNowMessage msg;
        while (xQueueReceive(g_espNowQueue, &msg, 0) == pdTRUE) {
            switch (msg.type) {
                case MSG_WHACK:
                    broadcastWhackTrigger(msg.col, msg.row);
                    break;
                case MSG_DEADZONE:
                    broadcastDeadzone(msg.isDeadzone != 0);
                    break;
                case MSG_DISTANCE:
                    broadcastDistance(msg.col, msg.distance);
                    break;
                default:
                    break; // MSG_SLOT never arrives here - the hub only ever sends it
            }
        }
    }
};

#endif*/
