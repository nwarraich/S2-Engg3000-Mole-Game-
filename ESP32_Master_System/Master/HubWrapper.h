#ifndef HUBWRAPPER_H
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

#endif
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