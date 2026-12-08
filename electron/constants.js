/** Production desktop shell loads this host (no embedded localhost server). */
const DEFAULT_REMOTE_APP_URL = "https://khangresturant.falconswift.online";

const TAB_BAR_HEIGHT = 46;

function normalizeAppBaseUrl(raw) {
  const trimmed = String(raw || DEFAULT_REMOTE_APP_URL).trim();
  try {
    const u = new URL(trimmed.includes("://") ? trimmed : `https://${trimmed}`);
    return u.origin;
  } catch {
    return DEFAULT_REMOTE_APP_URL;
  }
}

function resolveAppBaseUrl(isPackaged) {
  const fromEnv = process.env.ELECTRON_APP_URL || process.env.ELECTRON_REMOTE_URL;
  if (fromEnv?.trim()) return normalizeAppBaseUrl(fromEnv);

  if (!isPackaged && process.env.ELECTRON_START_URL?.trim()) {
    return normalizeAppBaseUrl(process.env.ELECTRON_START_URL);
  }

  if (!isPackaged) {
    return "http://localhost:3000";
  }

  return DEFAULT_REMOTE_APP_URL;
}

function isAllowedInAppNavigation(url, appOrigin) {
  try {
    const u = new URL(url);
    if (u.protocol !== "http:" && u.protocol !== "https:") return false;
    if (u.origin === appOrigin) return true;
    const host = u.hostname.toLowerCase();
    return host.endsWith("falconswift.online") || host === "localhost" || host === "127.0.0.1";
  } catch {
    return false;
  }
}

module.exports = {
  DEFAULT_REMOTE_APP_URL,
  TAB_BAR_HEIGHT,
  normalizeAppBaseUrl,
  resolveAppBaseUrl,
  isAllowedInAppNavigation,
};