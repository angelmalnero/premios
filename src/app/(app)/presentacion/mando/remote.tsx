"use client";

import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  EyeOff,
  Radio,
  RotateCcw,
  Vote,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { restartGala, setGalaMode } from "@/app/actions/admin";
import {
  buildSlides,
  indexOfKey,
  joinNames,
  mergeReveal,
  moveGala,
  type Slide,
  slideLabel,
  designOf,
  stepsOf,
  winnersOf,
} from "@/lib/gala";
import type { GalaPoll, ShowCategory, ShowData } from "@/lib/types";

type Mode = "closed" | "live" | "open";

function categoryOf(slide: Slide | undefined): ShowCategory | null {
  if (!slide) return null;
  return "category" in slide ? slide.category : null;
}

/** Qué hace el botón grande de avanzar desde aquí. */
function nextLabel(slide: Slide, step: number, isLast: boolean) {
  if (slide.kind === "lobby") return "Empezar la gala";
  if (step < stepsOf(slide) - 1) {
    if (designOf(slide)) return `Siguiente efecto (${step + 1} de ${stepsOf(slide) - 1})`;
    if (slide.kind === "custom" && slide.slide.kind === "quiz") return "Destapar la respuesta";
    if (slide.kind === "capsule") return `Siguiente predicción (${step + 1} de ${stepsOf(slide) - 1})`;
    return "Abrir el sobre";
  }
  return isLast ? "Fin" : "Siguiente";
}

export function Remote({
  data,
  initialPoll,
  mode,
  votes,
}: {
  data: ShowData;
  initialPoll: GalaPoll;
  mode: Mode;
  /** También participa: puede volver a la gala para votar. */
  votes: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [poll, setPoll] = useState(initialPoll);
  const [at, setAt] = useState({ key: initialPoll.key, step: initialPoll.step });
  const versionRef = useRef(initialPoll.version);
  const pushing = useRef(0);

  // El admin recibe todos los votos (también los de la votación en directo).
  const show = useMemo(
    () => mergeReveal(data, poll.reveal, poll.porra, poll.awards),
    [data, poll.reveal, poll.porra, poll.awards],
  );
  const slides = useMemo(() => buildSlides(show, { lobby: true }), [show]);
  const index = indexOfKey(slides, at.key);
  const slide = slides[index];
  const next = slides[index + 1];
  const step = Math.min(at.step, stepsOf(slide) - 1);
  const live = mode === "live";

  const onPoll = useEffectEvent((fresh: GalaPoll) => {
    setPoll(fresh);
    if (fresh.live !== live || fresh.open !== (mode === "open")) router.refresh();
    if (pushing.current === 0 && fresh.version > versionRef.current) {
      versionRef.current = fresh.version;
      setAt({ key: fresh.key, step: fresh.step });
    }
  });

  useEffect(() => {
    let stopped = false;
    let timer: number | undefined;
    async function check() {
      try {
        const response = await fetch("/api/gala?mando=1", { cache: "no-store" });
        if (response.ok) onPoll((await response.json()) as GalaPoll);
      } catch {
        // Sin conexión un momento: se vuelve a intentar.
      }
      if (!stopped) timer = window.setTimeout(check, 2000);
    }
    timer = window.setTimeout(check, 2000);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, []);

  async function goTo(target: { key: string; step: number }) {
    setAt(target);
    pushing.current += 1;
    try {
      const response = await fetch("/api/gala", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(target),
      });
      if (!response.ok) throw new Error();
      const { version } = (await response.json()) as { version: number };
      versionRef.current = Math.max(versionRef.current, version);
    } catch {
      toast.error("No se pudo mover la gala. Revisa la conexión.");
    } finally {
      pushing.current -= 1;
    }
  }

  function changeMode(target: Mode, message: string) {
    startTransition(async () => {
      const result = await setGalaMode(target);
      if (result.ok) {
        toast.success(message);
        router.refresh();
      } else toast.error(result.error);
    });
  }

  function restart() {
    if (!window.confirm("¿Volver a la portada? Todos los móviles irán al principio.")) return;
    startTransition(async () => {
      const result = await restartGala();
      if (result.ok) {
        versionRef.current += 1;
        setAt({ key: "intro", step: 0 });
      } else toast.error(result.error);
    });
  }

  const category = categoryOf(slide);
  const winners = category ? winnersOf(category) : [];
  const isLast = index === slides.length - 1;
  const vote = poll.liveVote && category && poll.liveVote.categoryId === category.id ? poll.liveVote : null;

  return (
    <div className="mx-auto flex max-w-[720px] flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="title-serif text-[clamp(32px,6vw,48px)] leading-none">Mando de la gala</h1>
        <span
          className={`chip ${live ? "bg-primary text-on-primary" : "bg-surface text-fg"}`}
          role="status"
        >
          {live && <Radio size={14} aria-hidden />}
          {live ? "En directo" : mode === "open" ? "Abierta a todos" : "Sin empezar"}
        </span>
      </header>

      {!live && (
        <section className="rounded-md border-2 border-primary bg-surface-deep p-5">
          <p className="text-[17px] leading-snug text-fg">
            {mode === "open"
              ? "La gala está abierta: cada uno la ve a su ritmo. Vuelve al directo si quieres llevarla tú otra vez."
              : "Cuando empieces el directo, los móviles de todos seguirán lo que hagas aquí y en la pantalla grande. Nadie podrá adelantarse."}
          </p>
          <button
            type="button"
            className="btn btn-primary btn-lg mt-4 w-full"
            onClick={() => changeMode("live", "Gala en directo")}
            disabled={pending}
          >
            <Radio size={18} aria-hidden />
            Empezar la gala en directo
          </button>
        </section>
      )}

      {/* Ahora */}
      <section className="rounded-md bg-surface p-5" aria-live="polite">
        <p className="text-[14px] font-extrabold tracking-[0.06em] text-primary uppercase">
          Ahora · {index + 1} de {slides.length}
        </p>
        <h2 className="mt-2 text-[24px] leading-tight font-extrabold text-fg">
          {slideLabel(slide)}
        </h2>
        {stepsOf(slide) > 1 && (
          <p className="mt-1 text-[16px] text-fg-mute">
            {designOf(slide)
              ? `Efectos al hacer clic: ${step} de ${stepsOf(slide) - 1}`
              : step === 0
                ? "Sin destapar todavía"
                : "Ya destapado"}
          </p>
        )}

        {slide.kind === "lobby" && (
          <div className="mt-3">
            <p className="text-[18px] text-fg">
              Han entrado{" "}
              <b className="font-serif text-[28px] font-normal text-primary tabular">
                {poll.present.length}
              </b>
              {data.people.length > 0 && ` de ${data.people.length}`}.
            </p>
            <p className="mt-1 text-[16px] leading-snug text-fg-mute">
              {poll.present.length > 0
                ? joinNames(poll.present)
                : live
                  ? "Todavía nadie. Puedes empezar igualmente cuando quieras."
                  : "Cuando empieces el directo, aquí verás quién va entrando."}
            </p>
          </div>
        )}

        {vote && (
          <p className="mt-3 text-[18px] text-fg">
            Han votado{" "}
            <b className="font-serif text-[28px] font-normal text-primary tabular">{vote.voters}</b> de{" "}
            {vote.total}. La votación se cierra al pasar a los nominados.
          </p>
        )}

        {category && slide.kind !== "category" && (
          <div className="mt-4 rounded-md border border-primary/60 bg-surface-deep p-4">
            <p className="flex items-center gap-2 text-[13px] font-extrabold tracking-[0.06em] text-primary uppercase">
              <EyeOff size={15} aria-hidden />
              Solo lo ves tú
            </p>
            <p className="mt-2 text-[20px] leading-snug text-fg">
              {winners.length === 0
                ? "Sin votos: el premio queda desierto."
                : `${winners.length > 1 ? "Empate: " : "Gana "}${joinNames(winners.map((w) => w.name))} con ${winners[0].votes} ${
                    winners[0].votes === 1 ? "voto" : "votos"
                  } de ${category.totalVotes}.`}
            </p>
          </div>
        )}

        {slide.kind === "custom" && slide.slide.notes && (
          <div className="mt-4">
            <p className="text-[13px] font-extrabold tracking-[0.06em] text-fg-mute uppercase">
              Tus notas
            </p>
            <p className="mt-1 text-[18px] leading-snug whitespace-pre-line text-fg">
              {slide.slide.notes}
            </p>
          </div>
        )}

        {slide.kind === "custom" && slide.slide.kind === "award" && (
          <p className="mt-4 rounded-md border border-primary/60 bg-surface-deep p-4 text-[20px] text-fg">
            Se lo lleva {slide.slide.winnerName}
          </p>
        )}

        {category?.presenter && (
          <p className="mt-4 text-[17px] text-fg">
            Entrega el premio: <b>{category.presenter}</b>
          </p>
        )}
        {category?.notes && (
          <div className="mt-4">
            <p className="text-[13px] font-extrabold tracking-[0.06em] text-fg-mute uppercase">
              Tus notas
            </p>
            <p className="mt-1 text-[18px] leading-snug whitespace-pre-line text-fg">
              {category.notes}
            </p>
          </div>
        )}
      </section>

      {/* Botones grandes */}
      <div className="grid grid-cols-[auto_1fr] gap-3">
        <button
          type="button"
          className="btn btn-outline btn-lg min-h-20 px-6"
          onClick={() => goTo(moveGala(slides, { key: slide.key, step }, -1))}
          disabled={index === 0 && step === 0}
          aria-label="Anterior"
        >
          <ChevronLeft size={26} aria-hidden />
        </button>
        <button
          type="button"
          className="btn btn-primary btn-lg min-h-20 text-[20px]"
          onClick={() => goTo(moveGala(slides, { key: slide.key, step }, 1))}
          disabled={isLast && step >= stepsOf(slide) - 1}
        >
          {nextLabel(slide, step, isLast)}
          <ChevronRight size={26} aria-hidden />
        </button>
      </div>

      {next && (
        <p className="text-[16px] text-fg-mute">
          Después: <span className="text-fg">{slideLabel(next)}</span>
        </p>
      )}

      {/* Guion completo */}
      <details className="rounded-md bg-surface p-5">
        <summary className="cursor-pointer text-[18px] font-extrabold text-fg">
          Saltar a otra diapositiva
        </summary>
        <ol className="mt-3 divide-y divide-slate">
          {slides.map((s, i) => (
            <li key={s.key}>
              <button
                type="button"
                className={`flex w-full items-baseline gap-3 py-3 text-left text-[16px] ${
                  i === index ? "font-extrabold text-primary" : "text-fg"
                }`}
                onClick={() => goTo({ key: s.key, step: 0 })}
                aria-current={i === index ? "step" : undefined}
              >
                <span className="w-7 shrink-0 text-right text-fg-mute tabular">{i + 1}</span>
                {slideLabel(s)}
              </button>
            </li>
          ))}
        </ol>
      </details>

      <div className="flex flex-wrap gap-2">
        {votes && live && (
          <Link href="/presentacion" className="btn btn-primary">
            <Vote size={18} aria-hidden />
            Votar y jugar
          </Link>
        )}
        <Link href="/presentacion?pantalla=1" target="_blank" className="btn btn-outline">
          <ExternalLink size={18} aria-hidden />
          Abrir la pantalla grande
        </Link>
        <button type="button" className="btn btn-outline" onClick={restart} disabled={pending}>
          <RotateCcw size={18} aria-hidden />
          Volver a la portada
        </button>
        {live && (
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => {
              if (window.confirm("¿Terminar el directo? La gala quedará abierta para que cada uno la vea a su ritmo, con todos los resultados.")) {
                changeMode("open", "Gala abierta a todos");
              }
            }}
            disabled={pending}
          >
            Terminar y abrir a todos
          </button>
        )}
        {mode !== "closed" && (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => changeMode("closed", "Gala cerrada: solo la ves tú")}
            disabled={pending}
          >
            Cerrar la gala
          </button>
        )}
      </div>
    </div>
  );
}
