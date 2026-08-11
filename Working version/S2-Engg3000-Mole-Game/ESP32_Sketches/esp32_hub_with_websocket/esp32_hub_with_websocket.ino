#include <WiFi.h>
#include <WiFiUdp.h>
#include <WebSocketsServer.h>

// ---------- WiFi (this device's own network - not personal WiFi) ----------
const char* ssid     = "Group_6_AP";
const char* password = "12345678";

WebSocketsServer webSocket(81);
WiFiUDP udp;
const int UDP_PORT = 4210;

// ---------- Local sensor (Lane/Column 0) ----------
const uint8_t TRIG_PIN = 26;
const uint8_t ECHO_PIN = 25;
int lastRowState0 = 0;

unsigned long lastSensorTime = 0;
const unsigned long SENSOR_INTERVAL_MS = 25;

float measureDistance(uint8_t trig, uint8_t echo) {
  digitalWrite(trig, LOW);
  delayMicroseconds(2);
  digitalWrite(trig, HIGH);
  delayMicroseconds(10);
  digitalWrite(trig, LOW);

  long duration = pulseIn(echo, HIGH, 20000);
  if (duration == 0) return 999.0;
  return duration * 0.0343 / 2.0;
}

// Map distance (cm) to grid row 1/2/3 - matches your 150cm grid, 50cm zones
int getRowFromDistance(float d) {
  if (d >= 0.0  && d < 50.0)  return 1;
  if (d >= 50.0 && d < 100.0) return 2;
  if (d >= 100.0 && d < 150.0) return 3;
  return 0;
}

void broadcastTrigger(int col, int row) {
  String payload = "{\"col\":" + String(col) + ",\"row\":" + String(row) + "}";
  webSocket.broadcastTXT(payload);
  Serial.println("Broadcast: " + payload);
}

void pollLocalSensor() {
  unsigned long now = millis();
  if (now - lastSensorTime < SENSOR_INTERVAL_MS) return;
  lastSensorTime = now;

  float d = measureDistance(TRIG_PIN, ECHO_PIN);
  int currentRow = getRowFromDistance(d);

  // Edge trigger: only broadcast on transition into a new zone
  if (currentRow != lastRowState0) {
    lastRowState0 = currentRow;
    if (currentRow > 0) {
      broadcastTrigger(0, currentRow); // column 0 = this Hub's own lane
    }
  }
}

void pollRemoteSensors() {
  int packetSize = udp.parsePacket();
  if (packetSize <= 0) return;

  char buf[32];
  int len = udp.read(buf, sizeof(buf) - 1);
  if (len <= 0) return;
  buf[len] = '\0';

  // Expected format from lane nodes: "col,row"  e.g. "1,2"
  int col, row;
  if (sscanf(buf, "%d,%d", &col, &row) == 2) {
    broadcastTrigger(col, row);
  }
}

void onWsEvent(uint8_t num, WStype_t type, uint8_t* payload, size_t length) {
  if (type == WStype_CONNECTED) {
    Serial.printf("Browser client #%u connected\n", num);
  } else if (type == WStype_DISCONNECTED) {
    Serial.printf("Browser client #%u disconnected\n", num);
  }
}

void setup() {
  Serial.begin(115200);

  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);

  WiFi.softAP(ssid, password);
  Serial.print("Hub AP IP address: ");
  Serial.println(WiFi.softAPIP()); // always 192.168.4.1

  udp.begin(UDP_PORT);

  webSocket.begin();
  webSocket.onEvent(onWsEvent);

  Serial.println("WebSocket server ready on ws://192.168.4.1:81");
}

void loop() {
  webSocket.loop();
  pollLocalSensor();
  pollRemoteSensors();
}