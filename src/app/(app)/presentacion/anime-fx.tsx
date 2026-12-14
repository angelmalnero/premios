"use client";

// Efectos de anime de lucha para el tráiler y los créditos: líneas de
// velocidad, aura de energía, ondas de choque, destellos y el «nivel de
// poder». Todo es CSS (ver globals.css, «Anime») y se queda quieto con
// movimiento reducido.
import { useEffect, useState } from "react";

/** Líneas de velocidad que salen del centro (o de un lado). */
export function SpeedLines({ strong = false, still = false }: { strong?: boolean; still?: boolean }) {
  return <div aria-hidden className={`anime-speed ${strong ? "anime-speed-strong" : ""} ${still ? "anime-still" : ""}`} />;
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
