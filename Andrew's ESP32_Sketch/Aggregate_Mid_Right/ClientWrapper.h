#ifndef CLIENTWRAPPER_H
#define CLIENTWRAPPER_H

#include <WiFi.h>
#include <Arduino.h>
#include <WebSocketsClient.h>

class ClientWrapper {
private:
    const char* ssid;
    const char* password;
    WebSocketsClient webSocket;

    // YOUR COMPUTER'S LOCAL IP ADDRESS
    const char* serverIP = "192.168.4.1"; 
    const uint16_t serverPort = 8080;

    // 159.13.45.162

public:
    ClientWrapper(const char* ssid, const char* password) 
        : ssid(ssid), password(password) {}

    void setup() {
        Serial.begin(115200);
        Serial.print("Connecting to Wi-Fi: ");
        Serial.println(ssid);
        
        WiFi.begin(ssid, password);
        while (WiFi.status() != WL_CONNECTED) {
            delay(300);
            Serial.print(".");
        }

        Serial.println("\n✅ Wi-Fi Connected!");
        Serial.print("ESP32 IP: ");
        Serial.println(WiFi.localIP());

        // Initialize local WebSocket connection
        webSocket.begin(serverIP, serverPort, "/");
        webSocket.onEvent([this](WStype_t type, uint8_t * payload, size_t length) {
            if (type == WStype_CONNECTED) {
                Serial.println("✅ WebSocket Connected to Node.js Server!");
            } else if (type == WStype_DISCONNECTED) {
                Serial.println("❌ WebSocket Disconnected");
            }
        });
        webSocket.setReconnectInterval(3000);
    }

    void loop() {
        webSocket.loop();
    }

    void sendWhackTrigger(int col, int row) {
        if (WiFi.status() == WL_CONNECTED) {
            // Sends format: {"col":0,"row":1}
            String payload = "{\"col\":" + String(col) + ",\"row\":" + String(row) + "}";
            webSocket.sendTXT(payload);
            Serial.println("🚀 Sent Trigger: " + payload);
        }
    }
};

#endif