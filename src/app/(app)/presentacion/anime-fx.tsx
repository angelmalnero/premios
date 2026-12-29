"use client";

// Efectos de anime de lucha para el tráiler y los créditos: líneas de
// velocidad, aura de energía, ondas de choque, destellos y el «nivel de
// poder». Todo es CSS (ver globals.css, «Anime») y se queda quieto con
// movimiento reducido.
import { useEffect, useState } from "react";
import { rand } from "./stage";

/** Trazos de tinta: cada uno con su ángulo, grosor, largo y fuerza. */
const STROKES = Array.from({ length: 64 }, (_, i) => {
  const angle = ((i + rand(i, 41) * 0.9) / 64) * Math.PI * 2;
  const from = 34 + rand(i, 42) ** 2 * 58;
  const to = Math.min(170, from + 40 + rand(i, 43) * 120);
  const half = (0.25 + rand(i, 44) ** 3 * 2.4) * (Math.PI / 180);
  const at = (r: number, a: number) => `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`;
  return { d: `M${at(from, angle)}L${at(to, angle - half)}L${at(to, angle + half)}Z`, opacity: 0.35 + rand(i, 45) * 0.65 };
});

/** Trazos de velocidad que saltan del centro en un impacto y se desvanecen. */
export function SpeedLines({ strong = false, delay = 0 }: { strong?: boolean; delay?: number }) {
  return (
    <svg
      aria-hidden
      className="anime-speed"
      viewBox="-100 -60 200 120"
      preserveAspectRatio="xMidYMid slice"
      style={{ animationDelay: `${delay}s` }}
    >
      {STROKES.slice(0, strong ? 64 : 36).map((s, i) => (
        // Con pocos, salteados, para que sigan rodeando la escena.
        <path key={i} d={(strong ? s : STROKES[(i * 23) % 64]).d} opacity={s.opacity * (strong ? 1 : 0.7)} />
      ))}
    </svg>
  );
}

/** Aura de energía: llamas de luz que suben y laten. */
export function Aura({ tone = "gold", still = false }: { tone?: "gold" | "blue"; still?: boolean }) {
  return (
    <div aria-hidden className={`anime-aura anime-aura-${tone} ${still ? "anime-still" : ""}`}>
      <span />
      <span />
      <span />
    </div>
  );
}

/** Onda de choque: anillos que se abren desde el centro una vez. */
export function Shockwave({ delay = 0 }: { delay?: number }) {
  return (
    <div aria-hidden className="anime-shock" style={{ "--shock-delay": `${delay}s` } as React.CSSProperties}>
      <span />
      <span />
    </div>
  );
}

/** Destello blanco de impacto. */
export function ImpactFlash({ delay = 0 }: { delay?: number }) {
  return <div aria-hidden className="anime-flash" style={{ animationDelay: `${delay}s` }} />;
}

/** Número fijo para cada nombre: el mismo cada vez que sale. */
function powerOf(name: string) {
  const n = [...name].reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) % 99991, 7);
  return 8000 + (n % 92000);
}

/** «Nivel de poder» que sube a toda velocidad hasta su cifra. Es de broma: no son votos. */
export function PowerLevel({ name, seconds = 1.2, reduce }: { name: string; seconds?: number; reduce: boolean }) {
  const target = powerOf(name);
  const [value, setValue] = useState(reduce ? target : 0);
  useEffect(() => {
    if (reduce) return;
    let frame = 0;
    const start = performance.now();
    const tick = () => {
      const t = Math.min(1, (performance.now() - start) / (seconds * 1000));
      setValue(Math.round(target * (1 - Math.pow(1 - t, 3))));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, seconds, reduce]);
  return (
    <div className="anime-power">
      <span className="anime-power-label">Nivel de poder</span>
      <span className="anime-power-value tabular">{value.toLocaleString("es-ES")}</span>
      <span className="anime-power-bar">
        <span style={{ transform: `scaleX(${value / 100000})` }} />
      </span>
    </div>
  );
}

/** Rótulo inclinado, como los de presentación de personaje. */
export function AnimeBanner({ children, tone = "gold" }: { children: React.ReactNode; tone?: "gold" | "blue" }) {
  return (
    <span className={`anime-banner anime-banner-${tone}`}>
      <span>{children}</span>
    </span>
  );
}
