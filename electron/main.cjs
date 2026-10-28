// Desktop wrapper used for the Windows installer (npm run dist). Opens the
// built game (dist/) in its own window, served through an app:// address
// instead of file:// so fetch() - which loads the sounds - works the same as
// it does in the browser.
const { app, BrowserWindow, protocol, net } = require("electron");
const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");

const ROOT = path.join(__dirname, "..");
const DIST = path.join(ROOT, "dist");

// Images and sounds are loaded by path at runtime and aren't copied into
// dist/, so they're served from the repo folders (same as serve.ps1).
const REPO_FOLDERS = ["media", "fx"];

// Deliberately not marked "secure": a secure page isn't allowed to open the
// plain ws:// connection to the hub.
protocol.registerSchemesAsPrivileged([
  {
    scheme: "app",
    privileges: { standard: true, supportFetchAPI: true, stream: true },
  },
]);

function isFile(p) {
  return fs.existsSync(p) && fs.statSync(p).isFile();
}

function resolveGameFile(urlPath) {
  const rel = decodeURIComponent(urlPath).replace(/^\/+/, "") || "index.html";

  const inDist = path.normalize(path.join(DIST, rel));
  if (!inDist.startsWith(DIST)) return null; // never serve outside the game
  if (isFile(inDist)) return inDist;

  if (REPO_FOLDERS.includes(rel.split("/")[0])) {
    const inRepo = path.normalize(path.join(ROOT, rel));
    if (inRepo.startsWith(ROOT) && isFile(inRepo)) return inRepo;
  }
  return null;
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    backgroundColor: "#000000",
    autoHideMenuBar: true,
    webPreferences: {
      // Let the dead-zone alarm sound even before the player clicks anything.
      autoplayPolicy: "no-user-gesture-required",
    },
  });
  win.maximize();
  win.loadURL("app://game/index.html");
}

app.whenReady().then(() => {
  protocol.handle("app", (request) => {
    const file = resolveGameFile(new URL(request.url).pathname);
    if (!file) return new Response("Not found", { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
  createWindow();
});

app.on("window-all-closed", () => app.quit());
