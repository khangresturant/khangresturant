import { toast } from "sonner";

const BACKGROUND_PRINT_WARN_MS = 5000;

/** Light toast only — bill / KOT / payment already completed. */
export function warnRestaurantBackgroundPrint(
  title: string,
  detail?: string
): void {
  toast.warning(title, {
    description: detail,
    duration: BACKGROUND_PRINT_WARN_MS,
  });
}

/**
 * Run slow work (thermal print, spooler) without blocking POS UI.
 */
export function runRestaurantBackgroundTask(
  label: string,
  task: () => Promise<void>,
  onError?: (message: string) => void
): void {
  void (async () => {
    try {
      await task();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      onError?.(msg || `${label} failed`);
    }
  })();
}