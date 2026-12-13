"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** En la pantalla de espera: entra en la gala en cuanto empiece. */
export function WaitForGala() {
  const router = useRouter();
  useEffect(() => {
    let stopped = false;
    let timer: number | undefined;
    async function check() {
      try {
        const response = await fetch("/api/gala", { cache: "no-store" });
        if (response.ok) {
          const poll = (await response.json()) as { live: boolean; open: boolean };
          if (poll.live || poll.open) {
            router.refresh();
            return;
          }
        }
      } catch {
        // Sin conexión un momento: se vuelve a intentar.
      }
      if (!stopped) timer = window.setTimeout(check, 5000);
    }
    timer = window.setTimeout(check, 5000);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [router]);

  return (
    <p className="mt-6 inline-flex items-center gap-2 text-[15px] text-fg-mute" role="status">
      <span aria-hidden className="size-2 animate-pulse rounded-full bg-primary" />
      Esperando a que empiece
    </p>
  );
}
