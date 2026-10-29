#ifndef CLIENTWRAPPER_H
#define CLIENTWRAPPER_H

#include <WiFi.h>
#include <WiFiUdp.h>
#include <Arduino.h>
#include <esp_task_wdt.h>
#include "BlackBox.h"

class ClientWrapper {
private:
    const char* ssid;
    const char* password;
    WiFiUDP udp;

    const IPAddress hubIP = IPAddress(192, 168, 4, 1);
    const uint16_t UDP_PORT = 4210;

    // Latest turn broadcast received from the Hub - see HubWrapper.h's
    // tickSlotSchedule() for why this exists (stops this board's sensor
    // from pinging at the same instant as another lane's and cross-talking).
    int slotCol = -1;
    int slotSeq = 0;
    int lastHandledSeq = 0;
    bool haveHandledFirst = false;

    // --- Self-recovery / diagnostics (added to stop 10-20 min freezes) ---
    unsigned long lastTokenMs = 0;        // last valid "S," turn token seen
    unsigned long lastWifiOkMs = 0;       // last time WiFi.status() == WL_CONNECTED
    unsigned long lastHeapLogMs = 0;
    unsigned long lastReconnectTryMs = 0;
    unsigned long lastUdpRestartMs = 0;

public:
    ClientWrapper(const char* ssid, const char* password)
        : ssid(ssid), password(password) {}

    void setup() {
        Serial.begin(115200);
        BlackBox::begin();   // prints what the previous run last recorded
        Serial.print("Connecting to Hub AP: ");
        Serial.println(ssid);

        Serial.printf("Reset reason code: %d (1=power-on, 3=software, 4=panic, 12=wdt, 15=brownout)\n", (int)esp_reset_reason());
        WiFi.mode(WIFI_STA);
        WiFi.setAutoReconnect(true);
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

        lastTokenMs = lastWifiOkMs = millis();

        // Hardware task watchdog: if loop() ever hangs for 10 s the board
        // reboots itself instead of sitting frozen until someone presses EN.
#if defined(ESP_ARDUINO_VERSION_MAJOR) && ESP_ARDUINO_VERSION_MAJOR >= 3
        esp_task_wdt_config_t wdtCfg = { .timeout_ms = 10000, .idle_core_mask = 0, .trigger_panic = true };
        esp_task_wdt_reconfigure(&wdtCfg);
#else
        esp_task_wdt_init(10, true);
#endif
        esp_task_wdt_add(NULL);
    }

    // Called every loop(): reconnects a dead link, re-opens a wedged UDP
    // socket, reboots as a last resort, and logs heap every 30 s so the
    // soak test (CR-06) has real numbers.
    void maintain() {
        unsigned long now = millis();
        bool linked = (WiFi.status() == WL_CONNECTED);
        if (linked) {
            lastWifiOkMs = now;
        } else if (now - lastReconnectTryMs > 5000) {
            lastReconnectTryMs = now;
            Serial.println("[wifi] link down - reconnecting");
            WiFi.disconnect();
            WiFi.begin(ssid, password);
        }
        // Connected but no turn tokens: the UDP socket may be wedged
        if (linked && now - lastTokenMs > 5000 && now - lastUdpRestartMs > 5000) {
            lastUdpRestartMs = now;
            Serial.println("[wifi] no turn tokens for 5 s - reopening UDP socket");
            udp.stop();
            udp.begin(UDP_PORT);
        }
        // Last resort: still silent/disconnected after 30 s -> reboot
        if (now - lastTokenMs > 30000 || now - lastWifiOkMs > 30000) {
            Serial.println("[recover] 30 s without hub contact - restarting");
            delay(100);
            ESP.restart();
        }
        if (now - lastHeapLogMs >= 30000) {
            lastHeapLogMs = now;
            Serial.printf("[heap] t=%lus free=%u minFree=%u maxBlock=%u wifi=%d rssi=%d lastToken=%lums ago\n",
                          now / 1000, ESP.getFreeHeap(), ESP.getMinFreeHeap(), ESP.getMaxAllocHeap(),
                          (int)WiFi.status(), (int)WiFi.RSSI(), now - lastTokenMs);
            BlackBox::save(ESP.getFreeHeap(), ESP.getMinFreeHeap(), ESP.getMaxAllocHeap(), (int)WiFi.status(), now - lastTokenMs);
        }
    }

    void loop() {
        esp_task_wdt_reset();
        maintain();

        // Drain every pending turn-broadcast packet from the Hub so we
        // always act on the most recent one, not a stale queued one.
        int packetSize = udp.parsePacket();
        while (packetSize > 0) {
            char buf[16];
            int len = udp.read(buf, sizeof(buf) - 1);
            if (len > 0) {
                buf[len] = '\0';
                if (buf[0] == 'S' && buf[1] == ',') {
                    int col, seq;
                    if (sscanf(buf + 2, "%d,%d", &col, &seq) == 2) {
                        slotCol = col;
                        slotSeq = seq;
                        lastTokenMs = millis();
                    }
                }
            }
            packetSize = udp.parsePacket();
        }
    }

    // Returns true exactly once per slot when it's myColumn's turn to
    // ping - if a broadcast packet is ever lost, this simply doesn't fire
    // for that turn rather than misfiring, so a dropped packet is safe.
    bool consumeTurn(uint8_t myColumn) {
        if (slotCol != myColumn) return false;
        if (haveHandledFirst && slotSeq == lastHandledSeq) return false;
        lastHandledSeq = slotSeq;
        haveHandledFirst = true;
        return true;
    }

    void sendWhackTrigger(int col, int row) {
        if (WiFi.status() == WL_CONNECTED) {
            char packet[16];
            snprintf(packet, sizeof(packet), "%d,%d", col, row);

            udp.beginPacket(hubIP, UDP_PORT);
            udp.print(packet);
            udp.endPacket();

            if (row > 0) Serial.printf("Sent UDP Trigger: %s\n", packet);  // no String, and no print for the 1 Hz heartbeat
        }
    }

    void sendDeadzoneTrigger(int col, bool isDeadzone) {
        if (WiFi.status() == WL_CONNECTED) {
            char packet[32];
            snprintf(packet, sizeof(packet), "%d,%s", col, isDeadzone ? "DEADZONE_TRUE" : "DEADZONE_FALSE");

            udp.beginPacket(hubIP, UDP_PORT);
            udp.print(packet);
            udp.endPacket();

            Serial.printf("Sent UDP Deadzone: %s\n", packet);
        }
    }

    // Raw distance stream, prefixed "D," to avoid clashing with whack/deadzone parsing.
    // This fires on a fixed timer independent of whether a new measurement
    // actually happened (see Main.cpp) - it's for the frontend's live
    // display only. It must NEVER be what feeds the Master's lock arbiter -
    // see sendFreshDistance() below and HubWrapper::noteFreshDistance() for
    // why that split exists.
    void sendDistance(int col, float distance) {
        if (WiFi.status() == WL_CONNECTED) {
            char packet[32];
            snprintf(packet, sizeof(packet), "D,%d,%.1f", col, distance);

            udp.beginPacket(hubIP, UDP_PORT);
            udp.print(packet);
            udp.endPacket();
        }
    }

    // Prefixed "F," ("fresh") - sent once per GENUINE new measurement (see
    // Main.cpp's PlayerDetector::hadFreshReading() check), never resent on
    // a timer. This is what the Master's LaneArbiter actually bases the
    // lock's release timing on, so a lost "S," turn broadcast (which just
    // means this board doesn't get to re-measure that cycle) correctly
    // means "no new information yet" to the arbiter, rather than "still
    // reporting the same possibly-stale reading" being miscounted as a
    // fresh confirmation or miss.
    void sendFreshDistance(int col, float distance) {
        if (WiFi.status() == WL_CONNECTED) {
            char packet[32];
            snprintf(packet, sizeof(packet), "F,%d,%.1f", col, distance);

            udp.beginPacket(hubIP, UDP_PORT);
            udp.print(packet);
            udp.endPacket();
        }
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

    // Latest turn broadcast received from the Hub - see HubWrapper.h's
    // tickSlotSchedule() for why this exists (stops this board's sensor
    // from pinging at the same instant as another lane's and cross-talking).
    int slotCol = -1;
    int slotSeq = 0;
    int lastHandledSeq = 0;
    bool haveHandledFirst = false;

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
        // Drain every pending turn-broadcast packet from the Hub so we
        // always act on the most recent one, not a stale queued one.
        int packetSize = udp.parsePacket();
        while (packetSize > 0) {
            char buf[16];
            int len = udp.read(buf, sizeof(buf) - 1);
            if (len > 0) {
                buf[len] = '\0';
                if (buf[0] == 'S' && buf[1] == ',') {
                    int col, seq;
                    if (sscanf(buf + 2, "%d,%d", &col, &seq) == 2) {
                        slotCol = col;
                        slotSeq = seq;
                    }
                }
            }
            packetSize = udp.parsePacket();
        }
    }

    // Returns true exactly once per slot when it's myColumn's turn to
    // ping - if a broadcast packet is ever lost, this simply doesn't fire
    // for that turn rather than misfiring, so a dropped packet is safe.
    bool consumeTurn(uint8_t myColumn) {
        if (slotCol != myColumn) return false;
        if (haveHandledFirst && slotSeq == lastHandledSeq) return false;
        lastHandledSeq = slotSeq;
        haveHandledFirst = true;
        return true;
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

    // Raw distance stream, prefixed "D," to avoid clashing with whack/deadzone parsing.
    // This fires on a fixed timer independent of whether a new measurement
    // actually happened (see Main.cpp) - it's for the frontend's live
    // display only. It must NEVER be what feeds the Master's lock arbiter -
    // see sendFreshDistance() below and HubWrapper::noteFreshDistance() for
    // why that split exists.
    void sendDistance(int col, float distance) {
        if (WiFi.status() == WL_CONNECTED) {
            char packet[32];
            snprintf(packet, sizeof(packet), "D,%d,%.1f", col, distance);

            udp.beginPacket(hubIP, UDP_PORT);
            udp.print(packet);
            udp.endPacket();
        }
    }

    // Prefixed "F," ("fresh") - sent once per GENUINE new measurement (see
    // Main.cpp's PlayerDetector::hadFreshReading() check), never resent on
    // a timer. This is what the Master's LaneArbiter actually bases the
    // lock's release timing on, so a lost "S," turn broadcast (which just
    // means this board doesn't get to re-measure that cycle) correctly
    // means "no new information yet" to the arbiter, rather than "still
    // reporting the same possibly-stale reading" being miscounted as a
    // fresh confirmation or miss.
    void sendFreshDistance(int col, float distance) {
        if (WiFi.status() == WL_CONNECTED) {
            char packet[32];
            snprintf(packet, sizeof(packet), "F,%d,%.1f", col, distance);

            udp.beginPacket(hubIP, UDP_PORT);
            udp.print(packet);
            udp.endPacket();
        }
    }
};

#endif*/
