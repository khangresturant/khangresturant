"use client";

import { useEffect } from "react";
import { isFlame9Brand } from "@/lib/deployment/flame9-brand";

/** After a Docker redeploy, client-side navigation can request old webpack hashes → page drop. Hard-reload once when build id changes. */
export function DeployVersionGuard() {
  useEffect(() => {
    if (!isFlame9Brand()) return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/flame9-build-id.txt", { cache: "no-store" });
        if (!res.ok || cancelled) return;
        const id = (await res.text()).trim();
        if (!id) return;
        const key = "flame9_build_id";
        if (sessionStorage.getItem("flame9_build_seen") === id) return;
        sessionStorage.setItem("flame9_build_seen", id);
        const prev = localStorage.getItem(key);
        if (prev && prev !== id) {
          localStorage.setItem(key, id);
          window.location.reload();
          return;
        }
        localStorage.setItem(key, id);
      } catch {
        /* offline */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  return null;
}