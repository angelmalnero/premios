"use client";

// El teatro de la gala: telón, bambalina, focos y títulos que se encienden.
// Todo el movimiento es CSS (ver globals.css, «Teatro»): sigue fluido aunque
// la página esté cargando fotos, y se queda quieto con movimiento reducido.
import { Fragment } from "react";

type Vars = React.CSSProperties & Record<`--${string}`, string | number>;

/**
 * Telón de dos hojas. Abre o cierra a los `at` segundos; abierto, la tela se
 * queda recogida a los lados.
 */
export function StageCurtain({
  play,
  at = 0,
  valance = false,
  reduce,
}: {
  /** `closed`: quieto y cerrado. */
  play: "open" | "close" | "closed";
  at?: number;
  /** La bambalina: el festón de tela de arriba. */
  valance?: boolean;
  reduce: boolean;
}) {
  return (
    <div
      aria-hidden
      className="theater-curtain"
      data-play={play}
      data-still={reduce || undefined}
      style={{ "--at": `${at}s` } as Vars}
    >
      <div className="theater-panel" data-side="left" />
      <div className="theater-panel" data-side="right" />
      {valance && (
        <svg className="theater-valance" viewBox="0 0 1200 120" preserveAspectRatio="none">
          <defs>
            <linearGradient id="valance-cloth" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#0b2831" />
              <stop offset="1" stopColor="#24505b" />
            </linearGradient>
          </defs>
          {Array.from({ length: 6 }, (_, i) => {
            const x = i * 200;
            return (
              <g key={i}>
                <path d={`M${x} 0H${x + 200}V52Q${x + 100} 158 ${x} 52Z`} fill="url(#valance-cloth)" />
                {[18, 38, 60].map((y) => (
                  <path key={y} d={`M${x} ${y * 0.4}Q${x + 100} ${y * 2} ${x + 200} ${y * 0.4}`} fill="none" stroke="#06181e" strokeOpacity="0.55" strokeWidth="5" />
                ))}
                <path d={`M${x} 52Q${x + 100} 158 ${x + 200} 52`} fill="none" stroke="#f2a366" strokeWidth="5" />
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}

/** Dos focos que buscan por el telón a oscuras y se juntan en el centro. */
export function SearchSpots() {
  return (
    <div aria-hidden className="search-spots">
      <div className="search-dark" />
      <div className="search-spot" data-side="left" />
      <div className="search-spot" data-side="right" />
      <div className="search-spot" data-side="left" data-glow="" />
      <div className="search-spot" data-side="right" data-glow="" />
    </div>
  );
}

/** Haces de luz desde los focos de arriba, cruzados sobre el escenario. */
export function Beams({ at = 0, reduce }: { at?: number; reduce: boolean }) {
  const beams = [
    { x: 4, from: -58, to: -30 },
    { x: 30, from: 18, to: -9 },
    { x: 70, from: -18, to: 9 },
    { x: 96, from: 58, to: 30 },
  ];
  return (
    <div aria-hidden className="beams" data-still={reduce || undefined}>
      {beams.map((b, i) => (
        <span
          key={b.x}
          className="beam"
          style={{ left: `${b.x}%`, "--from": `${b.from}deg`, "--to": `${b.to}deg`, "--at": `${at + i * 0.09}s` } as Vars}
        />
      ))}
    </div>
  );
}

/** Título que se enciende letra a letra, como bombillas que se templan. */
export function LitTitle({ text, at = 0, reduce }: { text: string; at?: number; reduce: boolean }) {
  if (reduce) return <>{text}</>;
  const words = text.split(/\s+/).filter(Boolean);
  const starts = words.map((_, i) => words.slice(0, i).reduce((n, w) => n + [...w].length, 0));
  const total = words.reduce((n, w) => n + [...w].length, 0);
  const step = Math.min(0.05, 1 / Math.max(1, total));
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden>
        {words.map((word, w) => (
          <Fragment key={w}>
            <span className="inline-block whitespace-nowrap">
              {[...word].map((letter, i) => (
                <span key={i} className="lit-letter" style={{ "--at": `${(at + (starts[w] + i) * step).toFixed(3)}s` } as Vars}>
                  {letter}
                </span>
              ))}
            </span>
            {w < words.length - 1 && " "}
          </Fragment>
        ))}
      </span>
    </>
  );
}
