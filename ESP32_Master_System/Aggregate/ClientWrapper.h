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

static void onEspNowRecvClient(const uint8_t *mac, const uint8_t *incomingData, int len) {
    if (len != sizeof(EspNowMessage)) return;

    EspNowMessage msg;
    memcpy(&msg, incomingData, sizeof(msg));
    if (msg.magic != 0xA5 || msg.type != MSG_SLOT) return; // ignore other boards' WHACK/DISTANCE/DEADZONE broadcasts

    g_slotCol = msg.col;
    g_slotSeq = msg.seq;
}

class ClientWrapper {
private:
    static const uint8_t WIFI_CHANNEL = 1;
    uint8_t broadcastAddr[6] = {0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};

    uint8_t lastHandledSeq = 0;
    bool haveHandledFirst = false;

    void sendMessage(const EspNowMessage &msg) {
        esp_err_t result = esp_now_send(broadcastAddr, (const uint8_t*)&msg, sizeof(msg));
        if (result != ESP_OK) {
            Serial.println("⚠️  ESP-NOW send failed");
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
    }

    void loop() {}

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