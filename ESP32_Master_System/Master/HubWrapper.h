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
    //
    // Deliberately NOT fed into laneArbiter - see LaneArbiter.h's class
    // comment for why letting the sweep vote on the lock caused it to
    // jump across all 3 lanes on its own. This is purely a diagnostic
    // stream for the Sensor Map's radar panel and the Position tab, which
    // uses it only to refine X for whichever lane the arrays already hold.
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

#endif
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
