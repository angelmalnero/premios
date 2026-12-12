"use client";

import { Clock } from "lucide-react";
import { useSyncExternalStore } from "react";

const TICK = 30_000;

function subscribe(onChange: () => void) {
  const id = setInterval(onChange, TICK);
  return () => clearInterval(id);
}
// Redondeado para que la instantánea sea estable entre renders.
const getNow = () => Math.floor(Date.now() / TICK) * TICK;
const getServerNow = () => null;

export function useNow() {
  return useSyncExternalStore(subscribe, getNow, getServerNow);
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

export function Countdown({ closesAt }: { closesAt: string | null }) {
  const now = useNow();

  if (!closesAt) return null;

  const remaining = now === null ? Infinity : Date.parse(closesAt) - now;
  const closed = remaining <= 0;

  return (
    <span
      className={`chip tabular ${closed ? "bg-ink text-canvas" : ""}`}
      suppressHydrationWarning
    >
      <Clock size={14} strokeWidth={2.25} aria-hidden />
      {now === null
        ? "Votación abierta"
        : closed
          ? "Votación cerrada"
          : `Cierra en ${timeLeft(remaining)}`}
    </span>
  );
}
