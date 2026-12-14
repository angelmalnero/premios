"use client";

import { RotateCw } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";

/** Si una página falla: qué ha pasado y cómo seguir, sin perder la cabecera. */
export default function PageError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto max-w-[640px] px-6 py-20 text-center md:py-28">
      <h1 className="title-serif text-[clamp(36px,6vw,56px)] leading-[1.05]">No se ha podido cargar</h1>
      <p className="mx-auto mt-4 max-w-[44ch] text-[18px] text-fg-mute">
        Puede ser la conexión o un fallo momentáneo. Vuelve a intentarlo; si sigue pasando, recarga la página.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button type="button" className="btn btn-primary" onClick={() => retry()}>
          <RotateCw size={18} aria-hidden />
          Volver a intentarlo
        </button>
        <Link href="/" className="btn btn-outline">
          Ir al inicio
        </Link>
      </div>
    </div>
  );
}
