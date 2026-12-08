import type { WebSocketLikeConstructor } from "@supabase/realtime-js";

/**
 * Flame 9 production runs Kong + PostgREST + Auth only (no Supabase Realtime).
 * Stub transport avoids browser wss://…/realtime retries that stall POS panels.
 */
class Flame9StubWebSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;

  readonly CONNECTING = 0;
  readonly OPEN = 1;
  readonly CLOSING = 2;
  readonly CLOSED = 3;

  readyState = Flame9StubWebSocket.CLOSED;
  url: string;
  protocol = "";
  bufferedAmount = 0;
  binaryType: BinaryType = "blob";
  extensions = "";
  onopen: ((ev: Event) => void) | null = null;
  onclose: ((ev: CloseEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  onmessage: ((ev: MessageEvent) => void) | null = null;

  constructor(url: string | URL, _protocols?: string | string[]) {
    this.url = String(url);
    queueMicrotask(() => {
      this.onclose?.(new CloseEvent("close", { code: 1000, reason: "realtime-disabled" }));
    });
  }

  close(): void {}
  send(): void {}
  addEventListener(): void {}
  removeEventListener(): void {}
  dispatchEvent(): boolean {
    return true;
  }
}

export const flame9RealtimeClientOptions = (): {
  transport: WebSocketLikeConstructor;
  reconnectAfterMs: (tries: number) => number;
  heartbeatIntervalMs: number;
} => ({
  transport: Flame9StubWebSocket as unknown as WebSocketLikeConstructor,
  reconnectAfterMs: () => 86_400_000,
  heartbeatIntervalMs: 86_400_000,
});