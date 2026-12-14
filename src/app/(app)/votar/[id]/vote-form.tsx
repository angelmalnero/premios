"use client";

import { ArrowRight, Check, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { castVote, savePrediction, saveVoteReason } from "@/app/actions/vote";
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
  savedReason,
  predictedNomineeId,
  closed,
  opensLabel,
  isAdmin,
  nextId,
}: {
  categoryId: string;
  nominees: NomineeView[];
  savedNomineeId: string | null;
  savedReason: string | null;
  predictedNomineeId: string | null;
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
  const [reason, setReason] = useState(savedReason ?? "");
  const [storedReason, setStoredReason] = useState(savedReason ?? "");
  const [savingReason, setSavingReason] = useState(false);
  const [guess, setGuess] = useState(predictedNomineeId ?? "");
  const [savingGuess, setSavingGuess] = useState(false);

  async function submitReason(event: React.FormEvent) {
    event.preventDefault();
    setSavingReason(true);
    const result = await saveVoteReason(categoryId, reason);
    setSavingReason(false);
    if (result.ok) {
      setStoredReason(reason.trim());
      toast.success(reason.trim() ? "Guardado. Saldrá sin tu nombre." : "Quitado");
    } else toast.error(result.error);
  }

  async function changeGuess(value: string) {
    const previous = guess;
    setGuess(value);
    setSavingGuess(true);
    const result = await savePrediction(categoryId, value || null);
    setSavingGuess(false);
    if (!result.ok) {
      setGuess(previous);
      toast.error(result.error);
    }
  }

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
    // Con el botón flotante, hueco abajo para que no tape nada.
    <section aria-label="Nominados" className={picked && !locked && nextId && nextId !== categoryId ? "pb-24" : undefined}>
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

      {!locked && (
        <div className="mt-14 grid gap-5 md:grid-cols-2">
          <form onSubmit={submitReason} className="rounded-md bg-surface p-5 sm:p-6">
            <label htmlFor="vote-reason" className="text-[20px] leading-none font-extrabold text-fg uppercase">
              ¿Por qué?
            </label>
            <p className="mt-2 text-[15px] text-fg-mute">
              Opcional y anónimo. Si gana, puede salir en la gala junto a su nombre, nunca el tuyo.
            </p>
            <div className="mt-4 flex gap-2">
              <input
                id="vote-reason"
                className="field min-w-0 flex-1"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={140}
                placeholder={picked ? "Una frase corta" : "Primero vota a alguien"}
                disabled={!picked}
              />
              <button
                type="submit"
                className="btn btn-secondary shrink-0"
                disabled={!picked || savingReason || reason.trim() === storedReason}
              >
                {savingReason ? "Guardando…" : "Guardar"}
              </button>
            </div>
          </form>

          <div className="rounded-md bg-surface p-5 sm:p-6">
            <label htmlFor="vote-guess" className="text-[20px] leading-none font-extrabold text-fg uppercase">
              La porra
            </label>
            <p className="mt-2 text-[15px] text-fg-mute">
              No es tu voto: ¿quién crees que va a ganar? Al final de la gala sale quién acertó más.
            </p>
            <div className="mt-4 flex items-center gap-3">
              <select
                id="vote-guess"
                className="field min-w-0 flex-1"
                value={guess}
                onChange={(e) => changeGuess(e.target.value)}
                disabled={savingGuess}
              >
                <option value="">Sin apuesta</option>
                {nominees.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name}
                  </option>
                ))}
              </select>
              {savingGuess && <LoaderCircle size={20} className="shrink-0 animate-spin text-primary" aria-label="Guardando" />}
            </div>
          </div>
        </div>
      )}
      {/* Tras votar: a la siguiente categoría sin votar, a un toque. */}
      {picked && !locked && !isAdmin && nextId && nextId !== categoryId && sending === null && (
        <div className="next-cta pointer-events-none fixed inset-x-0 bottom-[calc(76px+env(safe-area-inset-bottom))] z-30 flex justify-center px-4 lg:bottom-6">
          <Link
            href={`/votar/${nextId}`}
            className="btn btn-primary btn-lg pointer-events-auto shadow-glow-primary"
          >
            Siguiente categoría
            <ArrowRight size={20} strokeWidth={2.5} aria-hidden />
          </Link>
        </div>
      )}
    </section>
  );
}
