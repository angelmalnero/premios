"use client";

import { Download, LoaderCircle, Pencil, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { deleteCard } from "@/app/actions/cards";
import { BrandMark } from "@/components/brand-mark";
import { isHit, type SavedCard } from "@/lib/cards";
import { shareImage } from "../ganadores/share-image";
import { CardCanvas, renderCard } from "./card-canvas";

/** Los hits se destapan una vez por visita. */
const revealed = new Set<string>();

export function CardViewer({
  card,
  canEdit,
  onEdit,
  onClose,
}: {
  card: SavedCard;
  canEdit: boolean;
  onEdit: () => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const tilt = useRef<HTMLDivElement>(null);
  const foil = useRef<HTMLDivElement>(null);
  const [hidden, setHidden] = useState(() => isHit(card.spec) && !revealed.has(card.id));
  const [flash, setFlash] = useState(false);
  const [busy, setBusy] = useState(false);
  const { spec } = card;

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);

  function reveal() {
    revealed.add(card.id);
    setHidden(false);
    setFlash(true);
  }

  function move(e: React.PointerEvent<HTMLDivElement>) {
    if (hidden || !tilt.current || !foil.current || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    tilt.current.style.transform = `rotateX(${(0.5 - y) * 18}deg) rotateY(${(x - 0.5) * 22}deg)`;
    foil.current.style.backgroundPosition = `${x * 100}% ${y * 100}%`;
  }
  function rest() {
    if (tilt.current) tilt.current.style.transform = "";
    if (foil.current) foil.current.style.backgroundPosition = "";
  }

  async function share() {
    setBusy(true);
    try {
      const canvas = await renderCard(spec, card.src);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("png");
      const name = spec.name.normalize("NFD").replace(/[^a-zA-Z0-9]+/g, "-").toLowerCase();
      if ((await shareImage(blob, `carta-${name || "premios"}.png`, spec.name)) === "downloaded") toast.success("Carta descargada");
    } catch {
      toast.error("No se pudo crear la imagen. Vuelve a intentarlo.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(`¿Borrar la carta de ${spec.name}? No se puede deshacer.`)) return;
    setBusy(true);
    const result = await deleteCard(card.id);
    setBusy(false);
    if (result.ok) {
      toast.success("Carta borrada");
      dialog.current?.close();
    } else toast.error(result.error);
  }

  return (
    <dialog ref={dialog} className="card-viewer lightbox" aria-label={hidden ? "Carta por destapar" : `Carta de ${spec.name}`} onClose={onClose}>
      <button type="button" className="btn btn-ghost btn-icon absolute top-3 right-3 z-10" onClick={() => dialog.current?.close()} aria-label="Cerrar">
        <X size={24} aria-hidden />
      </button>
      <div className="flex min-h-full flex-col items-center justify-center gap-6 px-4 py-16">
        <div className="card-stage" onPointerMove={move} onPointerLeave={rest} onPointerUp={rest} onPointerCancel={rest}>
          <div ref={tilt} className="card-tilt">
            <div className="card-flip" data-hidden={hidden || undefined}>
              <div className="card-face" aria-hidden={hidden}>
                <CardCanvas spec={spec} src={card.src} />
                <div ref={foil} aria-hidden className="card-foil" data-rarity={spec.rarity} />
              </div>
              {isHit(spec) && (
                <div className="card-face card-back" aria-hidden>
                  <BrandMark size={92} />
                </div>
              )}
            </div>
          </div>
          {flash && <div aria-hidden className="card-flash" data-rarity={spec.rarity} onAnimationEnd={() => setFlash(false)} />}
          {hidden && <button type="button" className="absolute inset-0 rounded-[5%]" onClick={reveal} aria-label="Destapar la carta" />}
        </div>
        {hidden ? (
          <button type="button" className="btn btn-primary btn-lg" onClick={reveal}>
            Destapar
          </button>
        ) : (
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button type="button" className="btn btn-primary" onClick={share} disabled={busy}>
              {busy ? <LoaderCircle size={18} className="animate-spin" aria-hidden /> : <Download size={18} aria-hidden />}
              Compartir o descargar
            </button>
            {canEdit && (
              <>
                <button type="button" className="btn btn-outline" onClick={onEdit}>
                  <Pencil size={17} aria-hidden />
                  Cambiar
                </button>
                <button type="button" className="btn btn-danger btn-icon" onClick={remove} disabled={busy} aria-label="Borrar la carta" title="Borrar la carta">
                  <Trash2 size={18} aria-hidden />
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </dialog>
  );
}
