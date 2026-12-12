"use client";

import { Check } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { castVote } from "@/app/actions/vote";
import { initials } from "@/lib/format";
import { imageUrl, type NomineeView } from "@/lib/types";

export function VoteForm({
  categoryId,
  nominees,
  savedNomineeId,
  closed,
  isAdmin,
  nextId,
}: {
  categoryId: string;
  nominees: NomineeView[];
  savedNomineeId: string | null;
  closed: boolean;
  isAdmin: boolean;
  nextId: string | null;
}) {
  const [selected, setSelected] = useState(savedNomineeId);
  const [saved, setSaved] = useState(savedNomineeId);
  const [pending, startTransition] = useTransition();

  const locked = closed || isAdmin;
  const selectedNominee = nominees.find((n) => n.id === selected);
  const savedNominee = nominees.find((n) => n.id === saved);
  const dirty = selected !== null && selected !== saved;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!selectedNominee || !dirty || locked) return;
    const nominee = selectedNominee;
    startTransition(async () => {
      const result = await castVote(categoryId, nominee.id);
      if (result.ok) {
        setSaved(nominee.id);
        toast.success(`Voto guardado para ${nominee.name}`);
      } else {
        toast.error(result.error);
      }
    });
  }

  let status: React.ReactNode;
  let action: React.ReactNode = null;

  if (isAdmin) {
    status = "Vista de votante: el admin no vota.";
    action = (
      <Link href={`/creacion/categorias/${categoryId}`} className="btn btn-secondary">
        Editar categoría
      </Link>
    );
  } else if (closed) {
    status = savedNominee
      ? <>Votaste a <b className="text-ink">{savedNominee.name}</b>.</>
      : "No llegaste a votar en esta categoría.";
    action = (
      <Link href="/votar" className="btn btn-secondary">
        Ver todas
      </Link>
    );
  } else if (dirty && selectedNominee) {
    status = savedNominee ? (
      <>
        Cambiar tu voto a <b className="text-ink">{selectedNominee.name}</b>
      </>
    ) : (
      <>
        Vas a votar a <b className="text-ink">{selectedNominee.name}</b>
      </>
    );
    action = (
      <button type="submit" className="btn btn-primary btn-lg" disabled={pending}>
        {pending ? "Guardando…" : savedNominee ? "Cambiar voto" : "Votar"}
      </button>
    );
  } else if (savedNominee) {
    status = (
      <span className="inline-flex items-center gap-2">
        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-success-pale text-success-deep">
          <Check size={14} strokeWidth={3} aria-hidden />
        </span>
        <span className="truncate">
          Tu voto: <b className="text-ink">{savedNominee.name}</b>
        </span>
      </span>
    );
    action = nextId ? (
      <Link href={`/votar/${nextId}`} className="btn btn-dark btn-lg">
        Siguiente categoría
      </Link>
    ) : (
      <Link href="/votar" className="btn btn-dark btn-lg">
        Ver todas
      </Link>
    );
  } else {
    status = "Toca a un nominado para elegirlo.";
    action = (
      <button type="submit" className="btn btn-primary btn-lg" disabled>
        Votar
      </button>
    );
  }

  return (
    <form onSubmit={submit}>
      <fieldset disabled={locked}>
        <legend className="sr-only">Nominados</legend>
        <div className="grid grid-cols-2 gap-x-2 gap-y-5 sm:grid-cols-3 sm:gap-x-4 sm:gap-y-7 lg:grid-cols-4 xl:grid-cols-5">
          {nominees.map((n) => {
            const isSelected = n.id === selected;
            return (
              <label
                key={n.id}
                className={`vote-card group block ${locked ? "" : "cursor-pointer"}`}
                data-selected={isSelected || undefined}
              >
                <input
                  type="radio"
                  name="nominee"
                  value={n.id}
                  checked={isSelected}
                  onChange={() => setSelected(n.id)}
                  className="sr-only"
                />
                <span className="vote-media relative block">
                  <span className="relative block aspect-[4/5] overflow-hidden rounded-md bg-surface-card">
                    {n.imageId ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={imageUrl(n.imageId)}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="size-full object-cover"
                      />
                    ) : (
                      <span className="grid size-full place-items-center font-condensed text-[56px] font-extrabold text-stone">
                        {initials(n.name)}
                      </span>
                    )}
                    {!locked && (
                      <span className="absolute inset-0 bg-ink/0 transition-colors duration-150 group-hover:bg-ink/10" />
                    )}
                  </span>
                  <span className="vote-ring" aria-hidden />
                  <span className="vote-check" aria-hidden>
                    <Check size={18} strokeWidth={3} />
                  </span>
                </span>
                <span className="block px-1 pt-3">
                  <span className="block text-heading-md text-ink">{n.name}</span>
                  {n.achievement && (
                    <span className="mt-1 block text-body-sm whitespace-pre-line text-mute">
                      {n.achievement}
                    </span>
                  )}
                  {saved === n.id && (
                    <span className="chip mt-2 bg-success-pale text-success-deep">
                      Tu voto actual
                    </span>
                  )}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="sticky bottom-0 z-30 -mx-4 mt-10 border-t border-hairline-soft bg-canvas/95 px-4 py-3 backdrop-blur-md sm:-mx-6 sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 text-[15px] sm:text-[16px]" aria-live="polite">
            {status}
          </p>
          <div className="shrink-0">{action}</div>
        </div>
      </div>
    </form>
  );
}
