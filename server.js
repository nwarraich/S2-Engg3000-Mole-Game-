const { WebSocketServer, WebSocket } = require("ws");

const PORT = 8080;
const wss = new WebSocketServer({ port: PORT });

console.log(`🎮 Whack-A-Mole WebSocket Server running on port ${PORT}`);

wss.on("connection", (ws) => {
  console.log("⚡ Client connected (ESP32 or Browser)");

  ws.on("message", (message) => {
    const dataStr = message.toString();
    console.log(`📩 Received trigger: ${dataStr}`);

    // Broadcast ESP32 trigger to all web clients
    wss.clients.forEach((client) => {
      if (client !== ws && client.readyState === WebSocket.OPEN) {
        client.send(dataStr);
      }
    });
  });

  ws.on("close", () => console.log("❌ Client disconnected"));
});
