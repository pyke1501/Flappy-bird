const { app, BrowserWindow, Menu, ipcMain } = require("electron");
const path = require("path");
const { readFile } = require("node:fs/promises");
const { pathToFileURL } = require("node:url");

const entry = path.join(__dirname, "index.html");
const entryUrl = pathToFileURL(entry).href;

function createWindow() {
  Menu.setApplicationMenu(null);

  const win = new BrowserWindow({
    width: 460,
    height: 790,
    minWidth: 380,
    minHeight: 680,
    resizable: true,
    title: "Flappy Bird",
    backgroundColor: "#0b1120",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, "preload.js"),
    },
  });

  win.loadFile(entry);
}

app.whenReady().then(() => {
  ipcMain.handle("audio:read", async (event, name) => {
    if (event.senderFrame !== event.sender.mainFrame || event.senderFrame?.url !== entryUrl ||
        !["wing", "point", "hit"].includes(name)) {
      throw new Error("Invalid audio asset request");
    }
    const bytes = await readFile(path.join(__dirname, "assets", "sounds", `flappy_${name}.mp3`));
    return Uint8Array.from(bytes).buffer;
  });
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
