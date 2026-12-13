"use client";

import { Share2 } from "lucide-react";
import { toast } from "sonner";

/** Comparte el enlace del recuerdo (o lo copia si el móvil no sabe compartir). */
export function ShareButton({ eventName }: { eventName: string }) {
  async function share() {
    const url = window.location.href;
    if (navigator.share) {
      await navigator.share({ title: `Así fue ${eventName}`, url }).catch(() => {});
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Enlace copiado");
    } catch {
      toast.error("No se pudo copiar el enlace.");
    }
  }
  return (
    <button type="button" className="btn btn-primary" onClick={share}>
      <Share2 size={18} aria-hidden />
      Compartir el recuerdo
    </button>
  );
}
