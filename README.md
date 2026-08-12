# S2-Engg3000-Mole-Game

## Prerequisites

Ensure you have **Node.js** installed on your computer.  
Verify installation by running:

```bash
npm --version

# Install dependencies
npm install

# Start local web development server
npm run dev

```

## 2. Hardware Setup (ESP32 Network)

The system operates fully offline using a Master-Aggregate topology over local Wi-Fi and UDP/WebSockets.

### Step-by-Step Flashing Instructions

#### 1. Flash the Master Unit

1. Open the Master ESP32 folder in **VS Code / Arduino IDE**.
2. Verify sensor pins in `PlayerDetector.h`:
   - **Trig:** `5`
   - **Echo:** `18`
3. Upload the master `.ino` sketch to the central ESP32 module.

#### 2. Flash the Aggregate Units

1. Open the Aggregate ESP32 folder in **VS Code / Arduino IDE**.
2. Verify sensor pins in `PlayerDetector.h`:
   - **Trig:** `To Be Decided`
   - **Echo:** `To Be Decided`
3. Configure and upload for each unit:
   - **Left Aggregate:** In `Main.h`, set `const int MY_COLUMN = 0;` and upload.
   - **Right Aggregate:** In `Main.h`, change to `const int MY_COLUMN = 2;` and upload.

---

### Connecting & Running the Game

1. **Power on** all ESP32 units (Master first).
2. **Connect** your computer's Wi-Fi to the ESP32 Access Point:
   - **SSID:** `MyGroup`
   - **Password:** `12345678`
3. Launch the game using `start.bat` (Windows) or `start.command` (macOS), or navigate to http://localhost:5173 in your browser.
