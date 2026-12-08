import os from "os";

/** First private IPv4 for QR links (phone on same Wi‑Fi). */
export function pickLanIPv4(): string | null {
  const nets = os.networkInterfaces();
  const candidates: string[] = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      const family = net.family as string | number;
      const isV4 = family === "IPv4" || family === 4;
      if (isV4 && !net.internal && net.address) {
        candidates.push(net.address);
      }
    }
  }
  return (
    candidates.find((a) => a.startsWith("192.168.")) ||
    candidates.find((a) => a.startsWith("10.")) ||
    candidates.find((a) => a.startsWith("172.")) ||
    candidates[0] ||
    null
  );
}

export function hostLooksLocal(host: string): boolean {
  const h = host.toLowerCase();
  return h === "localhost" || h === "127.0.0.1" || h === "[::1]";
}

function isPublicMenuDomain(hostname: string): boolean {
  const h = hostname.toLowerCase();
  const pinned = process.env.PUBLIC_MENU_SITE_HOST?.trim().toLowerCase();
  if (pinned && h === pinned) return true;
  return h.includes("falconswift.online") || h.endsWith(".cloud");
}

export function buildScanOriginFromRequest(
  hostHeader: string | null,
  forwardedProto?: string | null
): {
  scanOrigin: string;
  port: number;
  lanIp: string | null;
  browserHost: string;
} {
  const raw = (hostHeader || "localhost:3000").trim();
  const [hostname, portPart] = raw.split(":");
  const defaultPort = forwardedProto === "https" ? 443 : 3000;
  const port = Number(portPart) || defaultPort;
  const lanIp = pickLanIPv4();
  const proto = (forwardedProto || "http").split(",")[0].trim();

  if (isPublicMenuDomain(hostname)) {
    const scanOrigin = `${proto}://${hostname}`;
    return { scanOrigin, port, lanIp, browserHost: hostname };
  }

  const useHost =
    hostLooksLocal(hostname) && lanIp ? lanIp : hostname || "localhost";
  const scanOrigin = `http://${useHost}:${port}`;
  return {
    scanOrigin,
    port,
    lanIp,
    browserHost: hostname,
  };
}