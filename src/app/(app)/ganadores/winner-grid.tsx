"use client";

import { LoaderCircle, Share2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { AwardImage } from "@/components/award-image";
import { makeShareImage, shareImage } from "./share-image";

export type WinnerCard = {
  key: string;
  category: string;
  winner: string;
  image: string | null;
  detail: string;
  badge: string;
  shareable: boolean;
};

function fileName(text: string) {
  const safe = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
  return `${safe || "ganador"}.png`;
}

export function WinnerGrid({ eventName, cards }: { eventName: string; cards: WinnerCard[] }) {
  const [busy, setBusy] = useState<string | null>(null);

  async function share(card: WinnerCard) {
    setBusy(card.key);
    try {
      const blob = await makeShareImage({
        eventName,
        category: card.category,
        winner: card.winner,
        detail: card.detail === "Premio especial" ? "" : card.detail,
        image: card.image,
        badge: card.badge,
      });
      const result = await shareImage(blob, fileName(`${card.category}-${card.winner}`), card.category);
      if (result === "downloaded") toast.success("Imagen descargada");
    } catch {
      toast.error("No se pudo crear la imagen. Vuelve a intentarlo.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <ul className="mt-8 grid grid-cols-2 gap-x-3 gap-y-10 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4 lg:gap-x-10 lg:gap-y-14">
      {cards.map((card, i) => (
        <li key={card.key} className="award-card" data-state={card.shareable ? "picked" : "closed"}>
          <div className="award-frame">
            <span className="award-media block">
              <AwardImage src={card.image} name={card.winner} eager={i < 4} />
            </span>
            <span className="award-bar">{card.shareable ? card.badge : "Desierto"}</span>
          </div>
          <p className="mt-3 text-[13px] font-extrabold tracking-[0.06em] text-primary uppercase md:text-[15px]">
            {card.category}
          </p>
          <h3 className="award-title mt-1">{card.winner}</h3>
          {card.detail && card.detail !== "Premio especial" && (
            <p className="award-sub">{card.detail}</p>
          )}
          {card.shareable && (
            <button
              type="button"
              className="btn btn-outline btn-sm mt-3"
              onClick={() => share(card)}
              disabled={busy !== null}
            >
              {busy === card.key ? (
                <LoaderCircle size={15} className="animate-spin" aria-hidden />
              ) : (
                <Share2 size={15} aria-hidden />
              )}
              Compartir
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
