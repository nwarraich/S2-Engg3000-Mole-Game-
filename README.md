# S2-Engg3000-Mole-Game-

### To run the following steps, ensure you have node.js installed on your computer.

<i>To verify it's installed, run `npm --version` in your terminal/command prompt.</i>

### Next, open the S2-ENGG3000-Mole-Game- in your terminal / VSCode (if you have it), and run the following:

1. `npm install` to install the new Vite and Lit dependencies.
2. `npm run dev` to run.

To <b>run the websocket server</b>, type into your terminal: `node server.js`. This server communicates with the ESP32 and frontend. Once runnning, and you are _wired up_ according to the pins written in `PlayerDetector.h` (located in the folder \*Andrew's ESP32_Sketch), ensure you change the `serverIP` char* variable to your local ipaddress (inside ClientWrapper.h), update the *internet name* and *internet password\* to connect, and then upload the sketch to the esp32, then test 3D mode. Adjust sensor distances or pin numbers to your liking when testing.

### New Changes

1. Upload the master sketch (.ino) file to the master ESP32.
2. Upload the aggregate sketch to the last two ESP32 modules.
3. Connect to `MyGroup` internet after uploading sketch, enter password: 12345678
4. Run the game.
