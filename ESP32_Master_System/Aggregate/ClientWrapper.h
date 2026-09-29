#ifndef CLIENTWRAPPER_H
#define CLIENTWRAPPER_H

#include <WiFi.h>
#include <esp_now.h>
#include <esp_wifi.h>
#include <Arduino.h>
#include "EspNowMessage.h"

// Latest slot broadcast from the hub. Plain globals (not a queue) are fine
// here - we only ever care about the most recent slot, never a backlog of
// missed ones, so overwrite-on-arrival is the right behavior.
static volatile uint8_t g_slotCol = 255; // 255 = no slot received yet
static volatile uint8_t g_slotSeq = 0;

// --- Link diagnostics: reset every second in ClientWrapper::loop() ---
static volatile uint32_t g_slotRecvCount = 0; // MSG_SLOT packets actually received
static volatile uint32_t g_sendOkCount = 0;   // esp_now_send() confirmed delivered
static volatile uint32_t g_sendFailCount = 0; // esp_now_send() confirmed NOT delivered

static void onEspNowRecvClient(const esp_now_recv_info_t *info, const uint8_t *incomingData, int len) {
    if (len != sizeof(EspNowMessage)) return;

    EspNowMessage msg;
    memcpy(&msg, incomingData, sizeof(msg));
    if (msg.magic != 0xA5 || msg.type != MSG_SLOT) return; // ignore other boards' WHACK/DISTANCE/DEADZONE broadcasts

    g_slotRecvCount++;
    g_slotCol = msg.col;
    g_slotSeq = msg.seq;
}

// Fires asynchronously once the radio knows whether a sent packet was
// actually acked over the air - esp_now_send() returning ESP_OK only means
// "accepted into the send queue", not "delivered".
static void onEspNowSentClient(const wifi_tx_info_t *tx_info, esp_now_send_status_t status) {
    if (status == ESP_NOW_SEND_SUCCESS) g_sendOkCount++;
    else g_sendFailCount++;
}

class ClientWrapper {
private:
    static const uint8_t WIFI_CHANNEL = 1;
    uint8_t broadcastAddr[6] = {0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};

    uint8_t lastHandledSeq = 0;
    bool haveHandledFirst = false;

    unsigned long lastDiagPrint = 0;

    void sendMessage(const EspNowMessage &msg) {
        esp_err_t result = esp_now_send(broadcastAddr, (const uint8_t*)&msg, sizeof(msg));
        if (result != ESP_OK) {
            Serial.println("⚠️  ESP-NOW send failed (could not queue)");
        }
    }

public:
    ClientWrapper(const char* ssid, const char* password) {}

    void setup() {
        Serial.begin(115200);

        WiFi.mode(WIFI_STA);
        WiFi.disconnect();
        esp_wifi_set_channel(WIFI_CHANNEL, WIFI_SECOND_CHAN_NONE);

        if (esp_now_init() != ESP_OK) {
            Serial.println("❌ ESP-NOW init failed");
            return;
        }

        WiFi.setSleep(false);

        Serial.println(WiFi.localIP());
        esp_now_register_recv_cb(onEspNowRecvClient);
        esp_now_register_send_cb(onEspNowSentClient);

        esp_now_peer_info_t peerInfo = {};
        memcpy(peerInfo.peer_addr, broadcastAddr, 6);
        peerInfo.channel = WIFI_CHANNEL;
        peerInfo.encrypt = false;

        if (!esp_now_is_peer_exist(broadcastAddr)) {
            if (esp_now_add_peer(&peerInfo) != ESP_OK) {
                Serial.println("❌ Failed to add ESP-NOW broadcast peer");
            }
        }

        Serial.println("✅ ESP-NOW client ready (send + slot receive)");
        Serial.print("ESP-NOW channel: "); Serial.println(WiFi.channel()); //add
    }

    void loop() {
        // Once-a-second link health printout: how many slot broadcasts we
        // actually received from the Hub, and how many of our own sends were
        // confirmed delivered vs. confirmed lost, in the last second.
        unsigned long now = millis();
        if (now - lastDiagPrint >= 1000) {
            lastDiagPrint = now;
            Serial.print("[diag] slotsRecv=");
            Serial.print(g_slotRecvCount);
            Serial.print(" sendOk=");
            Serial.print(g_sendOkCount);
            Serial.print(" sendFail=");
            Serial.print(g_sendFailCount);
            Serial.print(" lastSlotCol=");
            Serial.println(g_slotCol);
            g_slotRecvCount = 0;
            g_sendOkCount = 0;
            g_sendFailCount = 0;
        }
    }

    // Returns true exactly once per slot when it's myColumn's turn to ping.
    bool consumeTurn(uint8_t myColumn) {
        if (g_slotCol != myColumn) return false;
        if (haveHandledFirst && g_slotSeq == lastHandledSeq) return false;
        lastHandledSeq = g_slotSeq;
        haveHandledFirst = true;
        return true;
    }

    void sendWhackTrigger(int col, int row) {
        EspNowMessage msg{0xA5, MSG_WHACK, (uint8_t)col, (uint8_t)row, 0, 0, 0.0f};
        sendMessage(msg);
        Serial.println("Sent ESP-NOW Trigger col=" + String(col) + " row=" + String(row));
    }

    void sendDeadzoneTrigger(int col, bool isDeadzone) {
        EspNowMessage msg{0xA5, MSG_DEADZONE, (uint8_t)col, 0, (uint8_t)(isDeadzone ? 1 : 0), 0, 0.0f};
        sendMessage(msg);
        Serial.println("Sent ESP-NOW Deadzone col=" + String(col) + " state=" + String(isDeadzone));
    }

    void sendDistance(int col, float distance) {
        EspNowMessage msg{0xA5, MSG_DISTANCE, (uint8_t)col, 0, 0, 0, distance};
        sendMessage(msg);
    }
};

#endif
/*#ifndef CLIENTWRAPPER_H
#define CLIENTWRAPPER_H

#include <WiFi.h>
#include <WiFiUdp.h>
#include <Arduino.h>

class ClientWrapper {
private:
    const char* ssid;
    const char* password;
    WiFiUDP udp;
    
    const IPAddress hubIP = IPAddress(192, 168, 4, 1); 
    const uint16_t UDP_PORT = 4210;

public:
    ClientWrapper(const char* ssid, const char* password) 
        : ssid(ssid), password(password) {}

    void setup() {
        Serial.begin(115200);
        Serial.print("Connecting to Hub AP: ");
        Serial.println(ssid);
        
        WiFi.mode(WIFI_STA);
        WiFi.begin(ssid, password);
        while (WiFi.status() != WL_CONNECTED) {
            delay(200);
            Serial.print(".");
        }

        WiFi.setSleep(false);

        Serial.println("\n✅ Wi-Fi Connected!");
        Serial.print("Node IP: ");
        Serial.println(WiFi.localIP());

        udp.begin(UDP_PORT);
    }

    void loop() {
    }

    void sendWhackTrigger(int col, int row) {
        if (WiFi.status() == WL_CONNECTED) {
            char packet[16];
            snprintf(packet, sizeof(packet), "%d,%d", col, row);

            udp.beginPacket(hubIP, UDP_PORT);
            udp.print(packet);
            udp.endPacket();

            Serial.println("Sent UDP Trigger: " + String(packet));
        }
    }

    void sendDeadzoneTrigger(int col, bool isDeadzone) {
        if (WiFi.status() == WL_CONNECTED) {
            char packet[32];
            snprintf(packet, sizeof(packet), "%d,%s", col, isDeadzone ? "DEADZONE_TRUE" : "DEADZONE_FALSE");

            udp.beginPacket(hubIP, UDP_PORT);
            udp.print(packet);
            udp.endPacket();

            Serial.println("Sent UDP Deadzone: " + String(packet));
        }
    }

    // Raw distance stream, prefixed "D," to avoid clashing with whack/deadzone parsing
    void sendDistance(int col, float distance) {
        if (WiFi.status() == WL_CONNECTED) {
            char packet[32];
            snprintf(packet, sizeof(packet), "D,%d,%.1f", col, distance);

            udp.beginPacket(hubIP, UDP_PORT);
            udp.print(packet);
            udp.endPacket();
        }
    }
};

#endif*/
/*#ifndef CLIENTWRAPPER_H
#define CLIENTWRAPPER_H

#include <WiFi.h>
#include <WiFiUdp.h>
#include <Arduino.h>

class ClientWrapper {
private:
    const char* ssid;
    const char* password;
    WiFiUDP udp;
    
    const IPAddress hubIP = IPAddress(192, 168, 4, 1); 
    const uint16_t UDP_PORT = 4210;

public:
    ClientWrapper(const char* ssid, const char* password) 
        : ssid(ssid), password(password) {}

    void setup() {
        Serial.begin(115200);
        Serial.print("Connecting to Hub AP: ");
        Serial.println(ssid);
        
        WiFi.mode(WIFI_STA);
        WiFi.begin(ssid, password);
        while (WiFi.status() != WL_CONNECTED) {
            delay(200);
            Serial.print(".");
        }

        Serial.println("\n✅ Wi-Fi Connected!");
        Serial.print("Node IP: ");
        Serial.println(WiFi.localIP());

        udp.begin(UDP_PORT);
    }

    void loop() {
    }

    void sendWhackTrigger(int col, int row) {
        if (WiFi.status() == WL_CONNECTED) {
            char packet[16];
            snprintf(packet, sizeof(packet), "%d,%d", col, row);

            udp.beginPacket(hubIP, UDP_PORT);
            udp.print(packet);
            udp.endPacket();

            Serial.println("Sent UDP Trigger: " + String(packet));
        }
    }

    void sendDeadzoneTrigger(int col, bool isDeadzone) {
        if (WiFi.status() == WL_CONNECTED) {
            char packet[32];
            snprintf(packet, sizeof(packet), "%d,%s", col, isDeadzone ? "DEADZONE_TRUE" : "DEADZONE_FALSE");

            udp.beginPacket(hubIP, UDP_PORT);
            udp.print(packet);
            udp.endPacket();

            Serial.println("Sent UDP Deadzone: " + String(packet));
        }
    }
};

#endif*/