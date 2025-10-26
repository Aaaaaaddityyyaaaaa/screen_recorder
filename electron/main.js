// main.js — FINAL (copy-paste this)
import { app, BrowserWindow, ipcMain, desktopCapturer } from 'electron';
import path from 'path';
import { fileURLToPath } from 'url';
import { fork } from 'child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let mainWindow;
let aiProcess;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1000,
    height: 700,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadURL('http://localhost:5173');
}

app.whenReady().then(() => {
  createWindow();

  // Start AI server from same folder
  const aiPath = path.join(__dirname, 'ai-server.js');
  aiProcess = fork(aiPath, [], { 
    stdio: 'inherit',
    cwd: __dirname  // <-- THIS IS KEY
  });

  aiProcess.on('error', (err) => {
    console.error('AI Server failed:', err);
  });
});

app.on('window-all-closed', () => {
  if (aiProcess) aiProcess.kill();
  if (process.platform !== 'darwin') app.quit();
});

ipcMain.handle('get-screen-source', async () => {
  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: { width: 0, height: 0 },
  });
  return { id: sources[0].id };
});