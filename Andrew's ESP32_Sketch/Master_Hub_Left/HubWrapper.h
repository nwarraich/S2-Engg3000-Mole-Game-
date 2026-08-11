#ifndef HUBWRAPPER_H
#define HUBWRAPPER_H

#include <WiFi.h>
#include <Arduino.h>
#include <WebSocketsServer.h>

class HubWrapper {
private:
    const char* ssid;
    const char* password;
    WebSocketsServer webSocket;

public:
    HubWrapper(const char* ssid, const char* password) 
        : ssid(ssid), password(password), webSocket(8080) {}

    void setup() {
        Serial.begin(115200);

        // Start ESP32 as the Wi-Fi Access Point
        WiFi.mode(WIFI_AP);
        WiFi.softAP(ssid, password);

        Serial.println("\n🔥 ESP32 Hub AP Started!");
        Serial.print("Hub IP Address: ");
        Serial.println(WiFi.softAPIP()); // Defaults to 192.168.4.1

        // Initialise WebSocket Server
        webSocket.begin();
        webSocket.onEvent([this](uint8_t num, WStype_t type, uint8_t * payload, size_t length) {
            if (type == WStype_TEXT) {
                String msg = String((char*)payload);
                Serial.printf("📥 Hub received from client [%u]: %s\n", num, msg.c_str());

                // Relay messages from client aggregates to all connected devices (e.g., Mac/Browser)
                webSocket.broadcastTXT(payload, length);
            } else if (type == WStype_CONNECTED) {
                IPAddress ip = webSocket.remoteIP(num);
                Serial.printf("✅ Device connected to Hub! ID: %u | IP: %s\n", num, ip.toString().c_str());
            } else if (type == WStype_DISCONNECTED) {
                Serial.printf("❌ Device disconnected! ID: %u\n", num);
            }
        });
    }

    void loop() {
        webSocket.loop();
    }

    void broadcastWhackTrigger(int col, int row) {
        String payload = "{\"col\":" + String(col) + ",\"row\":" + String(row) + "}";
        webSocket.broadcastTXT(payload);
        Serial.println("🚀 [Hub Master] Broadcast Local Trigger: " + payload);
    }
};

#endif