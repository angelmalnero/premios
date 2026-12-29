"use client";

import { useEffect } from "react";

/**
 * La pantalla no se apaga mientras `on`. El navegador suelta el bloqueo al
 * cambiar de pestaña, así que se vuelve a pedir al recuperarla. Donde no lo
 * admiten (o con poca batería), no pasa nada.
 */
export function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let done = false;
    let asking = false;
    const ask = async () => {
      if (done || asking || document.hidden || (lock && !lock.released)) return;
      asking = true;
      try {
        const got = await navigator.wakeLock.request("screen");
        if (done) void got.release().catch(() => {});
        else lock = got;
      } catch {
        // No lo permite ahora mismo.
      } finally {
        asking = false;
      }
    };
    void ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      done = true;
      document.removeEventListener("visibilitychange", ask);
      void lock?.release().catch(() => {});
    };
  }, [on]);
}
