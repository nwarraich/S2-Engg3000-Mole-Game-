#include <WiFi.h>
#include <WiFiUdp.h>

// ---- CONFIG ----
const int COLUMN_ID = 2; // <-- change to 2 on the other box

// Must match the Hub's own network - this is the device's own local
// network, not anyone's personal WiFi.
const char* hubSsid     = "Group_6_AP";
const char* hubPassword = "12345678";
const IPAddress hubIP(192, 168, 4, 1); // always the SoftAP hub's fixed IP
const int UDP_PORT = 4210;

// ---- PINS ----
const uint8_t TRIG_PIN = 18;
const uint8_t ECHO_PIN = 19;

WiFiUDP udp;
int lastRowState = 0;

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

// Matches your 150cm grid, 50cm zones
int getRowFromDistance(float d) {
  if (d >= 0.0  && d < 50.0)  return 1;
  if (d >= 50.0 && d < 100.0) return 2;
  if (d >= 100.0 && d < 150.0) return 3;
  return 0;
}

void setup() {
  Serial.begin(115200);

  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);

  WiFi.mode(WIFI_STA);
  WiFi.begin(hubSsid, hubPassword);
  Serial.print("Connecting to Hub");
  while (WiFi.status() != WL_CONNECTED) {
    delay(300);
    Serial.print(".");
  }
  Serial.println("\nConnected to Hub, my IP: " + WiFi.localIP().toString());

  udp.begin(UDP_PORT);
}

void loop() {
  float d = measureDistance(TRIG_PIN, ECHO_PIN);
  int currentRow = getRowFromDistance(d);

  // Edge trigger: only send on transition into a new zone
  if (currentRow != lastRowState) {
    lastRowState = currentRow;
    if (currentRow > 0) {
      char packet[16];
      snprintf(packet, sizeof(packet), "%d,%d", COLUMN_ID, currentRow);

      udp.beginPacket(hubIP, UDP_PORT);
      udp.print(packet);
      udp.endPacket();

      Serial.println(packet);
    }
  }

  delay(25); // matches Hub's local sampling interval
}