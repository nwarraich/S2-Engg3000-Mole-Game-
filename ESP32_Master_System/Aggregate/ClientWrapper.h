#ifndef CLIENTWRAPPER_H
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