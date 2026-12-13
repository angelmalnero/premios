"use client";

import { Check, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { castVote } from "@/app/actions/vote";
import { AwardImage } from "@/components/award-image";
import { imageUrl, type NomineeView } from "@/lib/types";

/**
 * Rejilla de nominados. Se vota tocando la tarjeta: el voto se guarda al
 * momento y se puede cambiar tocando otra mientras la votación siga abierta.
 */
export function VoteForm({
  categoryId,
  nominees,
  savedNomineeId,
  closed,
  opensLabel,
  isAdmin,
  nextId,
}: {
  categoryId: string;
  nominees: NomineeView[];
  savedNomineeId: string | null;
  closed: boolean;
  /** Si la votación aún no ha empezado, cuándo abre. */
  opensLabel: string | null;
  isAdmin: boolean;
  nextId: string | null;
}) {
  const router = useRouter();
  const [picked, setPicked] = useState(savedNomineeId);
  const [sending, setSending] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const locked = closed || isAdmin || opensLabel !== null;

  function vote(nominee: NomineeView) {
    if (locked || sending || nominee.id === picked) return;
    const previous = picked;
    const changed = previous !== null;
    setPicked(nominee.id);
    setSending(nominee.id);
    startTransition(async () => {
      const result = await castVote(categoryId, nominee.id);
      setSending(null);
      if (!result.ok) {
        setPicked(previous);
        toast.error(result.error);
        return;
      }
      toast.success(
        changed ? `Voto cambiado a ${nominee.name}` : `Has votado a ${nominee.name}`,
        nextId && nextId !== categoryId
          ? {
              action: {
                label: "Siguiente",
                onClick: () => router.push(`/votar/${nextId}`),
              },
            }
          : undefined,
      );
    });
  }

  let hint: React.ReactNode;
  if (isAdmin) {
    hint = (
      <>
        <span>Vista de votante: el admin no vota.</span>
        <Link href={`/creacion/categorias/${categoryId}`} className="btn btn-secondary btn-sm">
          Editar categoría
        </Link>
      </>
    );
  } else if (opensLabel) {
    hint = `Estos son los nominados. Podrás votar a partir del ${opensLabel}.`;
  } else if (closed) {
    const saved = nominees.find((n) => n.id === picked);
    hint = saved ? `Votaste a ${saved.name}.` : "No llegaste a votar en esta categoría.";
  } else {
    hint = picked
      ? "Tu voto está guardado. Toca otra tarjeta para cambiarlo."
      : "Toca la tarjeta de tu favorito para votarle.";
  }

  return (
    <section aria-label="Nominados">
      <p
        className="mb-8 flex flex-wrap items-center gap-4 text-[16px] text-fg-mute md:mb-10 md:text-[18px]"
        aria-live="polite"
      >
        {hint}
      </p>

      <ul className="grid grid-cols-2 gap-x-3 gap-y-10 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4 lg:gap-x-10 lg:gap-y-14">
        {nominees.map((n, i) => {
          const isPicked = n.id === picked;
          const state = isPicked ? "picked" : closed ? "closed" : "idle";
          const isSending = sending === n.id;

          let bar: React.ReactNode;
          if (isSending) {
            bar = (
              <>
                <LoaderCircle size={18} className="animate-spin" aria-hidden />
                Guardando
              </>
            );
          } else if (isPicked) {
            bar = (
              <>
                <Check size={18} strokeWidth={3} aria-hidden />
                Tu voto
              </>
            );
          } else if (closed) {
            bar = "Votación cerrada";
          } else if (isAdmin || opensLabel) {
            bar = "Nominado";
          } else {
            bar = "Votar";
          }

          return (
            <li key={n.id} className="award-card" data-state={state}>
              <button
                type="button"
                className="award-frame"
                onClick={() => vote(n)}
                disabled={locked || sending !== null}
                aria-pressed={isPicked}
                aria-label={isPicked ? `Tu voto: ${n.name}` : `Votar a ${n.name}`}
              >
                <span className="award-media block">
                  <AwardImage
                    src={n.imageId ? imageUrl(n.imageId) : null}
                    name={n.name}
                    eager={i < 4}
                  />
                </span>
                <span className="award-bar">{bar}</span>
              </button>
              <h2 className="award-title">{n.name}</h2>
              {n.achievement && (
                <p className="award-sub whitespace-pre-line">{n.achievement}</p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
