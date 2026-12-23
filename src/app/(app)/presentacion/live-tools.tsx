"use client";

// Herramientas de quien lleva la gala, con una tecla: puntero láser, pintar
// encima de la diapositiva, pantalla en negro y efectos al momento (confeti,
// fuegos, redoble, fanfarria). Solo en la pantalla grande, nunca en los móviles.
import confetti from "canvas-confetti";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useEffectEvent, useState } from "react";
import { drumroll, fanfare, unlockAudio } from "@/lib/sound";
import { CONFETTI, EASE_OUT } from "./stage";

type Point = { x: number; y: number };
type Stroke = { slide: string; color: string; points: Point[] };

const PEN_COLORS = ["#f2a366", "#ffffff", "#ff8a7a", "#9fd3dc"];
const TRAIL = 14;

const KEYS: [string, string][] = [
  ["L", "Puntero láser"],
  ["D", "Pintar encima (otra vez D: dejar de pintar)"],
  ["1 – 4", "Color del pincel"],
  ["E", "Borrar lo pintado"],
  ["B", "Pantalla en negro"],
  ["C", "Lluvia de confeti"],
  ["X", "Fuegos artificiales"],
  ["R", "Redoble de tambor"],
  ["T", "Fanfarria"],
  ["P", "Que el personaje repita lo que dice"],
  ["G", "Índice de la gala"],
  ["F", "Pantalla completa"],
  ["?", "Esta ayuda"],
];

function confettiRain() {
  const end = Date.now() + 2200;
  const frame = () => {
    confetti({ particleCount: 6, angle: 60, spread: 70, origin: { x: 0, y: 0.6 }, colors: CONFETTI, zIndex: 60 });
    confetti({ particleCount: 6, angle: 120, spread: 70, origin: { x: 1, y: 0.6 }, colors: CONFETTI, zIndex: 60 });
    if (Date.now() < end) requestAnimationFrame(frame);
  };
  frame();
}

function fireworks() {
  let shots = 0;
  const id = window.setInterval(() => {
    shots += 1;
    confetti({
      particleCount: 110,
      spread: 360,
      startVelocity: 34,
      ticks: 120,
      gravity: 0.85,
      origin: { x: 0.1 + Math.random() * 0.8, y: 0.1 + Math.random() * 0.4 },
      colors: CONFETTI,
      zIndex: 60,
    });
    if (shots >= 7) window.clearInterval(id);
  }, 420);
}

export function LiveTools({
  active,
  slideKey,
  sound,
  reduce,
}: {
  /** Solo en la pantalla grande (no al seguirla desde el móvil). */
  active: boolean;
  slideKey: string;
  sound: boolean;
  reduce: boolean;
}) {
  const [laser, setLaser] = useState(false);
  const [pen, setPen] = useState(false);
  const [color, setColor] = useState(PEN_COLORS[0]);
  const [black, setBlack] = useState(false);
  const [help, setHelp] = useState(false);
  const [trail, setTrail] = useState<Point[]>([]);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [drawing, setDrawing] = useState<Stroke | null>(null);

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (!active || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.target instanceof Element && event.target.closest("input, textarea, select")) return;
    const key = event.key.toLowerCase();
    if (sound) unlockAudio();
    if (key === "l") {
      setLaser((v) => !v);
      setPen(false);
    } else if (key === "d") {
      setPen((v) => !v);
      setLaser(false);
    } else if (pen && ["1", "2", "3", "4"].includes(key)) {
      setColor(PEN_COLORS[Number(key) - 1]);
    } else if (key === "e") {
      setStrokes((list) => list.filter((s) => s.slide !== slideKey));
    } else if (key === "b") {
      setBlack((v) => !v);
    } else if (key === "c" && !reduce) {
      confettiRain();
    } else if (key === "x" && !reduce) {
      fireworks();
    } else if (key === "r" && sound) {
      drumroll(3);
    } else if (key === "t" && sound) {
      fanfare();
    } else if (key === "?" || key === "h") {
      setHelp((v) => !v);
    } else if (key === "escape") {
      setPen(false);
      setLaser(false);
      setHelp(false);
      setBlack(false);
    }
  });

  const onMove = useEffectEvent((event: PointerEvent) => {
    if (!laser) return;
    const p = { x: event.clientX, y: event.clientY };
    setTrail((t) => [...t.slice(-(TRAIL - 1)), p]);
  });

  useEffect(() => {
    const key = (e: KeyboardEvent) => onKey(e);
    const move = (e: PointerEvent) => onMove(e);
    window.addEventListener("keydown", key);
    window.addEventListener("pointermove", move);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("pointermove", move);
    };
  }, []);

  if (!active) return null;

  const at = (e: React.PointerEvent): Point => ({
    x: (e.clientX / window.innerWidth) * 1000,
    y: (e.clientY / window.innerHeight) * 1000,
  });
  const here = strokes.filter((s) => s.slide === slideKey);
  const live = drawing;

  return (
    <>
      {/* Lo pintado: se queda en su diapositiva (al volver, sigue ahí). */}
      <svg
        aria-hidden={!pen}
        viewBox="0 0 1000 1000"
        preserveAspectRatio="none"
        className={`absolute inset-0 z-[55] size-full ${pen ? "cursor-crosshair" : "pointer-events-none"}`}
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => {
          if (!pen) return;
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          setDrawing({ slide: slideKey, color, points: [at(e)] });
        }}
        onPointerMove={(e) => {
          if (!pen || !drawing) return;
          const p = at(e);
          setDrawing({ ...drawing, points: [...drawing.points, p] });
        }}
        onPointerUp={(e) => {
          e.stopPropagation();
          if (drawing && drawing.points.length > 1) setStrokes((list) => [...list, drawing]);
          setDrawing(null);
        }}
      >
        {[...here, ...(live ? [live] : [])].map((s, i) => (
          <polyline
            key={i}
            points={s.points.map((p) => `${p.x},${p.y}`).join(" ")}
            fill="none"
            stroke={s.color}
            strokeWidth={6}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            style={{ filter: `drop-shadow(0 0 6px ${s.color})` }}
          />
        ))}
      </svg>

      {/* Puntero láser con estela. */}
      {laser && (
        <div aria-hidden className="pointer-events-none absolute inset-0 z-[56]">
          {trail.map((p, i) => {
            const k = (i + 1) / trail.length;
            const size = 6 + k * 14;
            return (
              <span
                key={i}
                className="absolute rounded-full"
                style={{
                  left: p.x - size / 2,
                  top: p.y - size / 2,
                  width: size,
                  height: size,
                  background: i === trail.length - 1 ? "#ff5a36" : `rgb(255 90 54 / ${k * 0.5})`,
                  boxShadow: i === trail.length - 1 ? "0 0 12px 4px rgb(255 90 54 / 0.8), 0 0 40px rgb(255 90 54 / 0.6)" : undefined,
                }}
              />
            );
          })}
        </div>
      )}

      {/* Pantalla en negro: para hablar sin distraer. */}
      <AnimatePresence>
        {black && (
          <motion.div
            key="black"
            className="absolute inset-0 z-[57] bg-black"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4 }}
            onClick={(e) => {
              e.stopPropagation();
              setBlack(false);
            }}
          />
        )}
      </AnimatePresence>

      {/* Lo que está encendido, para no perderse. */}
      {(pen || laser) && (
        <div className="pointer-events-none absolute top-4 left-1/2 z-[58] -translate-x-1/2 rounded-full bg-surface/90 px-4 py-2 text-[13px] font-bold text-fg uppercase shadow-float backdrop-blur">
          {pen ? (
            <span className="flex items-center gap-2">
              <span className="size-3 rounded-full" style={{ background: color }} />
              Pintando · D para parar · E borra · 1–4 color
            </span>
          ) : (
            "Láser · L para apagarlo"
          )}
        </div>
      )}

      <AnimatePresence>
        {help && (
          <motion.div
            key="help"
            role="dialog"
            aria-label="Teclas de la gala"
            className="absolute right-6 bottom-24 z-[58] w-[min(360px,90vw)] rounded-md bg-surface/95 p-5 text-fg shadow-float backdrop-blur-[30px]"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: EASE_OUT }}
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-[16px] font-extrabold uppercase">Teclas de la gala</p>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[14px]">
              {KEYS.map(([k, what]) => (
                <div key={k} className="contents">
                  <dt>
                    <kbd className="rounded-xs bg-bg px-1.5 py-0.5 font-sans text-[12px] font-bold text-primary">{k}</kbd>
                  </dt>
                  <dd className="text-fg-mute">{what}</dd>
                </div>
              ))}
            </dl>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
