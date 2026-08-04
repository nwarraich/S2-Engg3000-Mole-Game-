#include <WiFi.h>
#include <WiFiClient.h>
#include <WiFiAP.h>

// ---------- Pin setup ----------
// Lane 1 (left column)
const int TRIG_PIN1 = 32;
const int ECHO_PIN1 = 33;
// Lane 2 (middle column)
const int TRIG_PIN2 = 18;
const int ECHO_PIN2 = 19;
// Lane 3 (right column)
const int TRIG_PIN3 = 25;
const int ECHO_PIN3 = 26;

// ---------- Grid geometry ----------
// Each lane is 3m long, split into 3 zones of 1m each
// zone = 100cm
const float LANE_LENGTH_CM = 300.0;
const float ZONE_LENGTH_CM = 100.0;
const float MAX_VALID_CM   = 320.0; // ignore junk readings beyond the grid

// ---------- WiFi ----------
const char* ssid     = "Group_6_AP";
const char* password = "12345678";
WiFiServer server(80);

// ---------- State ----------
float distanceCm[3] = { -1, -1, -1 }; // -1 = nothing detected
int   zoneOf[3]      = { 0, 0, 0 };   // 0 = none, 1/2/3 = zone

// Sequential sensor firing so echoes don't cross-talk between lanes
unsigned long lastSensorTime = 0;
int sensorTurn = 0; // 0,1,2 -> which lane fires next
const unsigned long SENSOR_INTERVAL_MS = 40; // gap between each lane's ping

// ---------- Helpers ----------
float readDistanceCm(int trigPin, int echoPin) {
  digitalWrite(trigPin, LOW);
  delayMicroseconds(2);
  digitalWrite(trigPin, HIGH);
  delayMicroseconds(10);
  digitalWrite(trigPin, LOW);

  // Timeout ~25ms -> a bit over 4m round trip, prevents loop stalling
  long duration = pulseIn(echoPin, HIGH, 25000UL);
  if (duration == 0) return -1; // no echo = out of range

  float d = duration * 0.0343 / 2.0;
  if (d > MAX_VALID_CM) return -1;
  return d;
}

int zoneFromDistance(float d) {
  if (d < 0) return 0;
  if (d <= ZONE_LENGTH_CM) return 1;
  if (d <= ZONE_LENGTH_CM * 2) return 2;
  if (d <= LANE_LENGTH_CM) return 3;
  return 0; // beyond the 3m grid
}

void pollSensors() {
  unsigned long now = millis();
  if (now - lastSensorTime < SENSOR_INTERVAL_MS) return;
  lastSensorTime = now;

  float d;
  switch (sensorTurn) {
    case 0: d = readDistanceCm(TRIG_PIN1, ECHO_PIN1); distanceCm[0] = d; zoneOf[0] = zoneFromDistance(d); break;
    case 1: d = readDistanceCm(TRIG_PIN2, ECHO_PIN2); distanceCm[1] = d; zoneOf[1] = zoneFromDistance(d); break;
    case 2: d = readDistanceCm(TRIG_PIN3, ECHO_PIN3); distanceCm[2] = d; zoneOf[2] = zoneFromDistance(d); break;
  }
  sensorTurn = (sensorTurn + 1) % 3;
}

// ---------- Web server ----------
void sendJsonData(WiFiClient& client) {
  client.println("HTTP/1.1 200 OK");
  client.println("Content-type:application/json");
  client.println("Connection: close");
  client.println();
  client.print("{\"zones\":[");
  client.print(zoneOf[0]); client.print(",");
  client.print(zoneOf[1]); client.print(",");
  client.print(zoneOf[2]);
  client.print("],\"dist\":[");
  client.print(distanceCm[0]); client.print(",");
  client.print(distanceCm[1]); client.print(",");
  client.print(distanceCm[2]);
  client.println("]}");
}

void sendWebPage(WiFiClient& client) {
  client.println("HTTP/1.1 200 OK");
  client.println("Content-type:text/html");
  client.println("Connection: close");
  client.println();

  client.println(R"rawliteral(
<!DOCTYPE html><html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Whack-a-Mole Grid</title>
<style>
  body { font-family: Helvetica, sans-serif; text-align: center; background:#111; color:#eee; }
  h1 { margin-top: 20px; }
  .grid {
    display: grid;
    grid-template-columns: repeat(3, 100px);
    grid-template-rows: repeat(3, 100px);
    gap: 6px;
    justify-content: center;
    margin: 30px auto;
  }
  .cell {
    background:#333;
    border-radius: 10px;
    display:flex;
    align-items:center;
    justify-content:center;
    font-size: 14px;
    transition: background 0.15s;
  }
  .cell.active { background:#ff3b3b; box-shadow: 0 0 20px #ff3b3b; }
  .label { margin-top: 10px; font-size: 14px; color:#aaa; }
</style>
</head>
<body>
<h1>3-Lane Sensor Grid</h1>
<div class="grid" id="grid"></div>
<div class="label">Far (row1) → Near (row3), Lanes left→right</div>

<script>
const grid = document.getElementById('grid');
const cells = [];
// build 3x3 grid: row 0 = far zone(3), row 1 = mid(2), row 2 = near(1)
for (let row = 0; row < 3; row++) {
  for (let lane = 0; lane < 3; lane++) {
    const div = document.createElement('div');
    div.className = 'cell';
    div.dataset.lane = lane;
    div.dataset.zone = 3 - row; // top row = zone 3 (far), bottom row = zone 1 (near)
    grid.appendChild(div);
    cells.push(div);
  }
}

async function poll() {
  try {
    const res = await fetch('/data');
    const json = await res.json();
    cells.forEach(c => {
      const lane = parseInt(c.dataset.lane);
      const zone = parseInt(c.dataset.zone);
      c.classList.toggle('active', json.zones[lane] === zone);
    });
  } catch (e) {}
  setTimeout(poll, 200);
}
poll();
</script>
</body></html>
)rawliteral");
}

void handleRequest(String& header, WiFiClient& client) {
  if (header.indexOf("GET /data") >= 0) {
    sendJsonData(client);
  } else {
    sendWebPage(client);
  }
}

// ---------- Setup / Loop ----------
void setup() {
  Serial.begin(115200);

  pinMode(TRIG_PIN1, OUTPUT); pinMode(ECHO_PIN1, INPUT);
  pinMode(TRIG_PIN2, OUTPUT); pinMode(ECHO_PIN2, INPUT);
  pinMode(TRIG_PIN3, OUTPUT); pinMode(ECHO_PIN3, INPUT);

  WiFi.softAP(ssid, password);
  IPAddress IP = WiFi.softAPIP();
  Serial.print("AP IP address: ");
  Serial.println(IP);

  server.begin();
}

void loop() {
  pollSensors();

  WiFiClient client = server.available();
  if (client) {
    String header = "";
    unsigned long timeout = millis() + 2000;
    while (client.connected() && client.available() == 0 && millis() < timeout) {
      delay(1);
    }
    while (client.connected() && client.available()) {
      char c = client.read();
      header += c;
      if (header.endsWith("\r\n\r\n")) break;
    }
    if (header.length() > 0) handleRequest(header, client);
    client.stop();
  }
}