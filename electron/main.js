const { app, BrowserWindow, ipcMain, dialog } = require("electron");
const path = require("path");
const http = require("http");
const https = require("https");
const net = require("net");
const os = require("os");
const { printThermalSilent } = require("./printer");
const { TabManager } = require("./tab-manager");
const {
  resolveAppBaseUrl,
  DEFAULT_REMOTE_APP_URL,
  isAllowedInAppNavigation,
} = require("./constants");

/** package.json name is still "the-accounts" — force live data under Cook Swift. */
if (process.platform === "win32") {
  const roaming =
    process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming");
  app.setPath("userData", path.join(roaming, "Cook Swift"));
}

let mainWindow = null;
let tabManager = null;
let serverProcess = null;
let appBaseUrl = DEFAULT_REMOTE_APP_URL;
let lastServerLog = "";

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
  process.exit(0);
}

app.on("second-instance", () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

function checkServerReady(url) {
  return new Promise((resolve) => {
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      resolve(false);
      return;
    }
    const lib = parsed.protocol === "https:" ? https : http;
    const req = lib.get(
      url,
      { timeout: 8000, rejectUnauthorized: true },
      (res) => {
        res.resume();
        resolve(res.statusCode >= 200 && res.statusCode < 500);
      }
    );
    req.on("error", () => resolve(false));
    req.setTimeout(8000, () => {
      req.destroy();
      resolve(false);
    });
  });
}

function isPortFree(port) {
  return new Promise((resolve) => {
    const tester = net.createServer();
    tester.once("error", () => resolve(false));
    tester.once("listening", () => {
      tester.close(() => resolve(true));
    });
    tester.listen(port, "127.0.0.1");
  });
}

async function findAvailablePort(startPort = 38450, endPort = 38470) {
  for (let port = startPort; port <= endPort; port++) {
    if (await isPortFree(port)) return port;
  }
  return startPort;
}

async function waitForServer(url, timeoutMs = 120000) {
  const start = Date.now();
  const probe = url.replace(/\/$/, "");
  while (Date.now() - start < timeoutMs) {
    const ready =
      (await checkServerReady(`${probe}/login`)) ||
      (await checkServerReady(probe));
    if (ready) return true;
    await new Promise((r) => setTimeout(r, 800));
  }
  return false;
}

function resolveDesktopSqlitePath(standaloneDir) {
  const fs = require("fs");
  const userDataDir = app.getPath("userData");
  const dataDir = path.join(userDataDir, "data");
  fs.mkdirSync(dataDir, { recursive: true });
  const userDb = path.join(dataDir, "cafe-master.sqlite");

  const bundled = path.join(standaloneDir, "data", "cafe-master.sqlite");
  if (!fs.existsSync(userDb) && fs.existsSync(bundled)) {
    try {
      fs.copyFileSync(bundled, userDb);
    } catch (err) {
      console.warn("[Electron] Could not copy seed SQLite:", err);
    }
  }
  return userDb;
}

function resolveServerNodeExecutable(appPath) {
  const fs = require("fs");
  const candidates = [
    path.join(appPath, "runtime", "win", "node.exe"),
    path.join(process.resourcesPath || "", "app", "runtime", "win", "node.exe"),
    "C:\\Program Files\\nodejs\\node.exe",
    "C:\\Program Files (x86)\\nodejs\\node.exe",
  ];
  for (const candidate of candidates) {
    try {
      if (candidate && fs.existsSync(candidate)) return candidate;
    } catch {
      /* ignore */
    }
  }
  return process.execPath;
}

/** Legacy embedded Next server — opt-in only (ELECTRON_USE_EMBEDDED_SERVER=1). */
function startProductionServer(port) {
  const fs = require("fs");
  const { spawn } = require("child_process");
  const appPath = app.getAppPath();
  let serverScript = path.join(appPath, ".next", "standalone", "server.js");
  if (!fs.existsSync(serverScript) && process.resourcesPath) {
    const altPath = path.join(
      process.resourcesPath,
      "app",
      ".next",
      "standalone",
      "server.js"
    );
    if (fs.existsSync(altPath)) {
      serverScript = altPath;
    }
  }

  if (!fs.existsSync(serverScript)) {
    lastServerLog = `Missing server.js at ${serverScript}`;
    console.error("[Electron Server]", lastServerLog);
    return false;
  }

  const standaloneDir = path.dirname(serverScript);
  const sqlitePath = resolveDesktopSqlitePath(standaloneDir);
  const nodeExecutable = resolveServerNodeExecutable(appPath);
  const useElectronAsNode = nodeExecutable === process.execPath;

  const env = {
    ...process.env,
    PORT: String(port),
    HOSTNAME: "0.0.0.0",
    NODE_ENV: "production",
    ...(useElectronAsNode ? { ELECTRON_RUN_AS_NODE: "1" } : {}),
    NEXT_PUBLIC_BRAND: "flame9",
    NEXT_PUBLIC_USE_LOCAL_SQLITE: "true",
    NEXT_PUBLIC_USE_MOCK: "false",
    NEXT_PUBLIC_PERMANENT_LICENSE: "true",
    LOCAL_SQLITE_PATH: sqlitePath,
    NODE_PATH: [
      path.join(standaloneDir, "node_modules"),
      path.join(appPath, "node_modules"),
      path.join(process.resourcesPath || "", "app", "node_modules"),
    ]
      .filter(Boolean)
      .join(path.delimiter),
  };

  lastServerLog = "";
  serverProcess = spawn(nodeExecutable, [serverScript], {
    env,
    cwd: standaloneDir,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });

  const appendLog = (chunk) => {
    const text = String(chunk || "");
    lastServerLog = (lastServerLog + text).slice(-4000);
    if (text.trim()) console.error("[Next Server]", text.trim());
  };

  serverProcess.stdout?.on("data", appendLog);
  serverProcess.stderr?.on("data", appendLog);
  serverProcess.on("error", (err) => {
    lastServerLog += err instanceof Error ? err.message : String(err);
    console.error("[Electron Server] Failed to spawn server:", err);
  });

  return true;
}

function createMainWindow() {
  const iconPath = path.join(__dirname, "icon.ico");
  const chromePreload = path.join(__dirname, "tab-chrome-preload.js");

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    title: "Cook Swift",
    icon: iconPath,
    autoHideMenuBar: true,
    show: false,
    backgroundColor: "#0f172a",
    webPreferences: {
      preload: chromePreload,
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false,
    },
  });

  mainWindow.on("closed", () => {
    tabManager?.destroy();
    tabManager = null;
    mainWindow = null;
  });

  mainWindow.loadFile(path.join(__dirname, "chrome-shell.html"));
}

function getActiveWebContents() {
  if (!tabManager?.activeTabId) return null;
  const tab = tabManager.tabs.get(tabManager.activeTabId);
  return tab?.view?.webContents ?? null;
}

async function readPrintersFromWebContents(webContents) {
  if (!webContents || webContents.isDestroyed()) return [];
  try {
    return await webContents.getPrintersAsync();
  } catch (err) {
    console.error("[Electron] getPrintersAsync:", err);
    return [];
  }
}

async function enumerateSystemPrinters() {
  const fromTab = await readPrintersFromWebContents(getActiveWebContents());
  if (fromTab.length) return fromTab;

  if (mainWindow && !mainWindow.isDestroyed()) {
    const fromMain = await readPrintersFromWebContents(mainWindow.webContents);
    if (fromMain.length) return fromMain;
  }

  let probe = null;
  try {
    probe = new BrowserWindow({
      show: false,
      width: 400,
      height: 400,
      webPreferences: {
        offscreen: true,
        nodeIntegration: false,
        contextIsolation: true,
      },
    });
    await probe.loadURL("data:text/html;charset=utf-8,<html><body></body></html>");
    return await readPrintersFromWebContents(probe.webContents);
  } catch (err) {
    console.error("[Electron] Printer probe failed:", err);
    return [];
  } finally {
    if (probe && !probe.isDestroyed()) {
      try {
        probe.destroy();
      } catch {
        /* ignore */
      }
    }
  }
}

ipcMain.handle("get-printers", async () => enumerateSystemPrinters());

ipcMain.handle("print-thermal-silent", async (_event, { html, printerName, copies = 1 }) => {
  try {
    const result = await printThermalSilent({ html, printerName, copies });
    return { success: true, printer: result.printer };
  } catch (err) {
    console.error("[IPC print-thermal-silent] Error:", err);
    return {
      success: false,
      error: err instanceof Error ? err.message : "Silent thermal printing failed",
    };
  }
});

ipcMain.handle("get-system-info", async () => {
  return {
    version: app.getVersion(),
    platform: process.platform,
    isDesktop: true,
    isPackaged: app.isPackaged,
    appUrl: appBaseUrl,
  };
});

function resolveTabUrl(url) {
  if (!url || typeof url !== "string") return null;
  const trimmed = url.trim();
  if (trimmed.startsWith("/")) {
    return `${appBaseUrl.replace(/\/$/, "")}${trimmed}`;
  }
  return trimmed;
}

ipcMain.handle("tabs:new", (_event, url) => {
  if (!tabManager) return null;
  const resolved = resolveTabUrl(url);
  const next =
    resolved && isAllowedInAppNavigation(resolved, appBaseUrl)
      ? resolved
      : tabManager.defaultUrl();
  return tabManager.createTab(next);
});

ipcMain.handle("tabs:activate", (_event, id) => {
  tabManager?.activateTab(id);
});

ipcMain.handle("tabs:close", (_event, id) => {
  tabManager?.closeTab(id);
});

ipcMain.handle("tabs:reload-active", () => {
  tabManager?.reloadActive();
});

app.whenReady().then(async () => {
  const isDev = !app.isPackaged && process.env.NODE_ENV !== "production";
  const useEmbedded =
    process.env.ELECTRON_USE_EMBEDDED_SERVER === "1" ||
    process.env.ELECTRON_USE_EMBEDDED_SERVER === "true";

  appBaseUrl = resolveAppBaseUrl(app.isPackaged);
  console.log(`[Electron] App base URL: ${appBaseUrl}`);

  createMainWindow();
  if (!mainWindow) return;

  mainWindow.once("ready-to-show", () => {
    mainWindow.show();
    mainWindow.maximize();
  });

  if (useEmbedded && app.isPackaged) {
    const port = await findAvailablePort();
    appBaseUrl = `http://127.0.0.1:${port}`;
    console.log(`[Electron] Embedded server mode: ${appBaseUrl}`);
    if (!startProductionServer(port)) {
      dialog.showErrorBox(
        "Server Not Found",
        `Embedded Next.js server could not start.\n\n${lastServerLog}`
      );
      return;
    }
  }

  const preloadPath = path.join(__dirname, "preload.js");
  const loginUrl = `${appBaseUrl.replace(/\/$/, "")}/login`;

  tabManager = new TabManager(mainWindow, {
    appOrigin: appBaseUrl,
    defaultPath: "/login",
    preloadPath,
  });
  tabManager.createTab(loginUrl);
  const syncChromeTabs = () => tabManager?.pushStateToChrome();
  if (mainWindow.webContents.isLoadingMainFrame()) {
    mainWindow.webContents.once("did-finish-load", syncChromeTabs);
  } else {
    syncChromeTabs();
  }

  const ready = await waitForServer(appBaseUrl, app.isPackaged ? 45000 : 60000);
  if (!ready) {
    const message = app.isPackaged
      ? `Could not verify ${appBaseUrl} yet.\n\nThe login tab is still open — check your internet connection or try Reload.`
      : `Could not connect to ${appBaseUrl}.\n\nStart Next.js (npm run dev) or set ELECTRON_APP_URL.`;
    console.warn("[Electron]", message);
    if (!app.isPackaged) {
      dialog.showMessageBoxSync(mainWindow, {
        type: "warning",
        title: "Connection Failed",
        message,
      });
    }
  }
});

function cleanupProcess() {
  tabManager?.destroy();
  tabManager = null;
  if (serverProcess) {
    try {
      serverProcess.kill();
    } catch {
      /* ignore */
    }
    serverProcess = null;
  }
}

app.on("before-quit", cleanupProcess);
app.on("will-quit", cleanupProcess);

app.on("window-all-closed", () => {
  cleanupProcess();
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createMainWindow();
  }
});