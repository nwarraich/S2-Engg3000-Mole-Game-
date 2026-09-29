// Entry point for monitor.html - the standalone sensor-monitoring page,
// separate from the game itself (index.html/main.js). It's a whole
// different HTML page rather than a tab inside the game's app, so it can be
// open at the same time as the game (in another browser tab, or on a
// different device on the same WiFi) without the two interfering with each
// other, and it never gets mounted/unmounted the way an in-app tab would -
// each opens its own independent WebSocket to the ESP32 for as long as the
// page itself is open, and only closes it when the page/tab actually closes.
//
// Reuses <sensor-map> as-is - it already shows every lane's live distance,
// whether each lane is actively detecting, and a moving dot for wherever
// the closest in-range lane currently is, all from the 3 lane sensors alone.
//
// <radar-sweep> adds the motor/radar sensor's own sweeping display below
// it - angle + distance from RadarScanner.h/HubWrapper::broadcastRadar(),
// monitor-only. It never touches the lane lock or the game (see that
// component's and HubWrapper::broadcastRadar()'s comments) - it just shows
// the sweep and which way the player is trending left/right.
import "./sensor-map.js";
import "./radar-sweep.js";