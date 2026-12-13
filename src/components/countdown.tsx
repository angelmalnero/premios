"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore } from "react";

// Reloj compartido. En el servidor no hay hora (null): así lo que se pinta
// al cargar coincide siempre con lo que se hidrata.
function every(ms: number, onChange: () => void) {
  const id = setInterval(onChange, ms);
  return () => clearInterval(id);
}
const subscribeMinute = (onChange: () => void) => every(30_000, onChange);
const subscribeSecond = (onChange: () => void) => every(1000, onChange);
// Redondeado para que la instantánea sea estable entre renders.
const getMinute = () => Math.floor(Date.now() / 30_000) * 30_000;
const getSecond = () => Math.floor(Date.now() / 1000) * 1000;
const getServerNow = () => null;

export function useNow() {
  return useSyncExternalStore(subscribeMinute, getMinute, getServerNow);
}

function useNowSeconds() {
  return useSyncExternalStore(subscribeSecond, getSecond, getServerNow);
}

export type Phase = "before" | "open" | "closed";

function phaseAt(now: number, opensAt: string | null, closesAt: string | null): Phase {
  if (closesAt && Date.parse(closesAt) <= now) return "closed";
  if (opensAt && Date.parse(opensAt) > now) return "before";
  return "open";
}

export function timeLeft(ms: number) {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  if (days > 0) return `${days} d ${hours} h`;
  if (hours > 0) return `${hours} h ${mins} min`;
  return `${mins} min`;
}

type Dates = { opensAt: string | null; closesAt: string | null };

/** Texto corto para la banda naranja ("Abre en 2 d 4 h", "Cierra en 3 h 5 min"). */
export function Countdown({ opensAt, closesAt }: Dates) {
  const now = useNow();

  if (now === null) {
    return <span>{opensAt ? "Abre pronto" : "Votación abierta"}</span>;
  }

  const phase = phaseAt(now, opensAt, closesAt);
  let text: string;
  if (phase === "closed") text = "Votación cerrada";
  else if (phase === "before") text = `Abre en ${timeLeft(Date.parse(opensAt!) - now)}`;
  else if (closesAt) text = `Cierra en ${timeLeft(Date.parse(closesAt) - now)}`;
  else text = "Votación abierta";

  return <span className="tabular">{text}</span>;
}

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Cuenta atrás grande de la página principal: hasta la apertura y, después,
 * hasta el cierre. Al llegar a cero recarga los datos para abrir o cerrar.
 */
export function BigCountdown({
  opensAt,
  closesAt,
  opensLabel,
  closesLabel,
  serverPhase,
}: Dates & {
  opensLabel: string | null;
  closesLabel: string | null;
  /** Fase con la que el servidor pintó la página. */
  serverPhase: Phase;
}) {
  const router = useRouter();
  const now = useNowSeconds();

  const phase = now === null ? null : phaseAt(now, opensAt, closesAt);
  const target = phase === "before" ? opensAt : phase === "open" ? closesAt : null;

  // Al llegar a cero, se piden los datos nuevos (una vez por cambio de fase,
  // por si el reloj del móvil no va en hora).
  const refreshedFor = useRef<Phase | null>(null);
  useEffect(() => {
    if (!phase || phase === serverPhase || refreshedFor.current === phase) return;
    refreshedFor.current = phase;
    router.refresh();
  }, [phase, serverPhase, router]);

  if (now === null || !target) return null;

  const remaining = Math.max(0, Date.parse(target) - now);
  const total = Math.floor(remaining / 1000);
  const units = [
    { value: Math.floor(total / 86_400), label: "Días" },
    { value: Math.floor((total % 86_400) / 3600), label: "Horas" },
    { value: Math.floor((total % 3600) / 60), label: "Min" },
    { value: total % 60, label: "Seg" },
  ];
  const before = phase === "before";
  const when = before ? opensLabel : closesLabel;

  return (
    <section
      aria-label={before ? "Cuenta atrás para abrir la votación" : "Cuenta atrás para cerrar la votación"}
      className="w-full max-w-[560px]"
    >
      <p className="text-[14px] font-bold tracking-[0.06em] text-primary uppercase md:text-[16px]">
        {before ? "La votación abre en" : "La votación cierra en"}
      </p>
      <div role="timer" className="mt-3 grid grid-cols-4 gap-2 sm:gap-3">
        {units.map((u) => (
          <div
            key={u.label}
            className="rounded-md border border-slate bg-surface-deep px-1 pt-3 pb-2.5 text-center shadow-soft"
          >
            <span className="tabular block font-serif text-[clamp(40px,9vw,80px)] leading-none text-fg">
              {pad(u.value)}
            </span>
            <span className="mt-2 block text-[12px] font-bold tracking-[0.08em] text-teal uppercase sm:text-[14px]">
              {u.label}
            </span>
          </div>
        ))}
      </div>
      {when && (
        <p className="mt-3 text-[15px] text-fg-mute">
          {before ? "Se abre el " : "Se cierra el "}
          {when}.
        </p>
      )}
    </section>
  );
}
