const path = require("path");
const { BrowserView, shell } = require("electron");
const { TAB_BAR_HEIGHT, isAllowedInAppNavigation } = require("./constants");

function newTabId() {
  return `tab-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

class TabManager {
  /**
   * @param {import('electron').BrowserWindow} window
   * @param {{ appOrigin: string, defaultPath: string, preloadPath: string }} options
   */
  constructor(window, options) {
    this.window = window;
    this.appOrigin = options.appOrigin;
    this.defaultPath = options.defaultPath || "/login";
    this.preloadPath = options.preloadPath;
    /** @type {Map<string, { id: string, view: BrowserView, title: string }>} */
    this.tabs = new Map();
    this.activeTabId = null;
    this._layoutBound = this.layout.bind(this);
    this.window.on("resize", this._layoutBound);
    this.window.on("enter-full-screen", this._layoutBound);
    this.window.on("leave-full-screen", this._layoutBound);
  }

  defaultUrl() {
    return `${this.appOrigin.replace(/\/$/, "")}${this.defaultPath}`;
  }

  pushStateToChrome() {
    if (!this.window || this.window.isDestroyed()) return;
    const tabs = Array.from(this.tabs.values()).map((t) => ({
      id: t.id,
      title: t.title,
      active: t.id === this.activeTabId,
    }));
    this.window.webContents.send("tabs:updated", { tabs });
  }

  layout() {
    if (!this.window || this.window.isDestroyed()) return;
    const [width, height] = this.window.getContentSize();
    const contentY = TAB_BAR_HEIGHT;
    const contentH = Math.max(0, height - TAB_BAR_HEIGHT);

    for (const tab of this.tabs.values()) {
      tab.view.setBounds({
        x: 0,
        y: contentY,
        width,
        height: contentH,
      });
    }

    const active = this.activeTabId ? this.tabs.get(this.activeTabId) : null;
    if (active) {
      this.window.setTopBrowserView(active.view);
    }
  }

  /**
   * @param {string} [url]
   */
  createTab(url) {
    const id = newTabId();
    const view = new BrowserView({
      webPreferences: {
        preload: this.preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
        partition: "persist:cook-swift-desktop",
      },
    });

    const targetUrl = url || this.defaultUrl();
    this.tabs.set(id, { id, view, title: "Loading…" });
    this.window.addBrowserView(view);

    view.webContents.on("page-title-updated", (_e, title) => {
      const tab = this.tabs.get(id);
      if (!tab) return;
      tab.title = title || "Cook Swift";
      this.pushStateToChrome();
    });

    view.webContents.on("did-finish-load", () => {
      const tab = this.tabs.get(id);
      if (!tab) return;
      if (tab.title === "Loading…") {
        tab.title = view.webContents.getTitle() || "Cook Swift";
        this.pushStateToChrome();
      }
    });

    view.webContents.setWindowOpenHandler(({ url: openUrl }) => {
      if (isAllowedInAppNavigation(openUrl, this.appOrigin)) {
        this.createTab(openUrl);
      } else if (openUrl.startsWith("http")) {
        shell.openExternal(openUrl);
      }
      return { action: "deny" };
    });

    view.webContents.on("will-navigate", (event, navUrl) => {
      if (!isAllowedInAppNavigation(navUrl, this.appOrigin)) {
        event.preventDefault();
        shell.openExternal(navUrl);
      }
    });

    this.activateTab(id);
    view.webContents.loadURL(targetUrl).catch((err) => {
      console.error("[TabManager] loadURL failed:", err);
    });

    return id;
  }

  activateTab(id) {
    const tab = this.tabs.get(id);
    if (!tab) return;
    this.activeTabId = id;
    this.layout();
    this.pushStateToChrome();
  }

  closeTab(id) {
    const tab = this.tabs.get(id);
    if (!tab) return;

    try {
      this.window.removeBrowserView(tab.view);
    } catch {
      /* ignore */
    }
    try {
      tab.view.webContents.destroy();
    } catch {
      /* ignore */
    }
    this.tabs.delete(id);

    if (this.activeTabId === id) {
      const remaining = Array.from(this.tabs.keys());
      if (remaining.length) {
        this.activateTab(remaining[remaining.length - 1]);
      } else {
        this.activeTabId = null;
        this.createTab();
      }
    } else {
      this.pushStateToChrome();
    }
  }

  reloadActive() {
    const tab = this.activeTabId ? this.tabs.get(this.activeTabId) : null;
    if (!tab) return;
    tab.view.webContents.reload();
  }

  destroy() {
    if (this.window && !this.window.isDestroyed()) {
      this.window.removeListener("resize", this._layoutBound);
      this.window.removeListener("enter-full-screen", this._layoutBound);
      this.window.removeListener("leave-full-screen", this._layoutBound);
    }
    for (const tab of this.tabs.values()) {
      try {
        this.window?.removeBrowserView(tab.view);
        tab.view.webContents.destroy();
      } catch {
        /* ignore */
      }
    }
    this.tabs.clear();
    this.activeTabId = null;
  }
}

module.exports = { TabManager, TAB_BAR_HEIGHT };