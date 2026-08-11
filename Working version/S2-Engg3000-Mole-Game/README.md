# S2-Engg3000-Mole-Game-

## Setup (new laptop)

1. Install [Node.js](https://nodejs.org/) if it's not already installed.
   Verify with: `npm --version`

2. Open this folder in your terminal / VSCode and run:
   ```
   npm install
   ```

3. Connect your laptop's WiFi to the ESP32 Hub's network: **`Group_6_AP`**
   (password: `12345678`). This network is created by the Hub ESP32 itself -
   no router, no personal WiFi needed.

4. Run the game:
   ```
   npm run dev
   ```
   Open the printed localhost URL in your browser. The game connects
   automatically to `ws://192.168.4.1:81` - the ESP32 Hub's fixed address.
   No IP address ever needs to be typed in.

## ESP32 setup

Sketches are in `ESP32_Sketches/`. You need 1-3 ESP32 boards:

- **`esp32_hub_with_websocket/`** - flash onto 1 board. This board hosts
  the WiFi network AND the WebSocket server directly (no Node server
  needed for this part). It also reads its own local sensor as Column 0.
  Requires the **WebSockets** library by Markus Sattler (Links2004) via
  Arduino Library Manager.

- **`esp32_lane_node_ws/`** - flash onto up to 2 more boards for Columns
  1 and 2. Change `COLUMN_ID` in the sketch before flashing each one
  (`1` for one box, `2` for the other). Each joins the Hub's WiFi network
  and sends sensor events to it over UDP.

You can test with just the Hub board alone (Column 0 only) before adding
the other two - see wiring notes inside each `.ino` file.

## Notes

- `server.js` (the old Node WebSocket bridge) is no longer needed with
  this setup - the Hub ESP32 now runs its own WebSocket server. It's kept
  in this repo for reference only.
- Sensor wiring / pin numbers can be adjusted inside each `.ino` file if
  your physical build differs.
