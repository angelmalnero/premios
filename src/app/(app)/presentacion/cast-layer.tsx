"use client";

// Los personajes salen por encima de la diapositiva, dicen sus frases (en voz
// alta en la pantalla grande, solo con bocadillo en los móviles) y se van.
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useEffectEvent, useState } from "react";
import { CharacterView } from "@/components/character/character-view";
import type { Character } from "@/lib/characters";
import { type Mouth, speak } from "@/lib/speech";
import { EASE_OUT } from "./stage";

export type SpokenLine = { character: Character; text: string; size: "corner" | "big" };

export function CastLayer({
  lines,
  wait,
  low,
  mascot,
  scene,
  sound,
  reduce,
  onTalking,
}: {
  lines: SpokenLine[];
  /** Milisegundos antes de salir a hablar (mientras se abre el telón). */
  wait: number;
  /** Más pequeño y pegado abajo, para no tapar las tarjetas. */
  low: boolean;
  /** El personaje del premio: se queda en una esquina aunque no hable. */
  mascot: Character | null;
  /** Cambia con la diapositiva y el momento: empieza otra escena. */
  scene: string;
  sound: boolean;
  reduce: boolean;
  onTalking: (talking: boolean) => void;
}) {
  return (
    <AnimatePresence>
      {lines.length > 0 ? (
        <Entrance key={scene} wait={wait}>
        <Scene
          lines={lines}
          low={low}
          stay={mascot !== null}
          sound={sound}
          reduce={reduce}
          onTalking={onTalking}
        />
        </Entrance>
      ) : (
        mascot && (
          <motion.div
            key={`mascot-${mascot.id}`}
            aria-hidden
            className="pointer-events-none absolute right-[3vw] bottom-0 z-[44]"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: "60%" }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5, ease: EASE_OUT }}
          >
            <CharacterView look={mascot.look} className="h-[min(32vh,40vw)] w-auto" />
          </motion.div>
        )
      )}
    </AnimatePresence>
  );
}

/** Espera entre bastidores hasta que le toca. */
function Entrance({ wait, children }: { wait: number; children: React.ReactNode }) {
  const [ready, setReady] = useState(wait === 0);
  useEffect(() => {
    if (wait === 0) return;
    const timer = window.setTimeout(() => setReady(true), wait);
    return () => window.clearTimeout(timer);
  }, [wait]);
  return ready ? children : null;
}

function Scene({
  lines,
  low,
  stay,
  sound,
  reduce,
  onTalking,
}: {
  lines: SpokenLine[];
  low: boolean;
  /** Al acabar no se va: se queda en su esquina, callado. */
  stay: boolean;
  sound: boolean;
  reduce: boolean;
  onTalking: (talking: boolean) => void;
}) {
  const [at, setAt] = useState(0);
  const [heard, setHeard] = useState(0);
  const [mouth, setMouth] = useState<Mouth>(0);
  const [talking, setTalking] = useState(false);
  const [gone, setGone] = useState(false);
  const line = lines[Math.min(at, lines.length - 1)];
  const text = line.text;

  const begin = useEffectEvent(() => {
    setTalking(true);
    onTalking(true);
    return speak({
      text,
      voice: line.character.voice,
      silent: !sound,
      onProgress: (index, shape) => {
        setHeard(index);
        setMouth(shape);
      },
      onEnd: () => {
        setTalking(false);
        setMouth(0);
        if (at + 1 < lines.length) {
          setHeard(0);
          setAt(at + 1);
        } else {
          onTalking(false);
          setAt(lines.length);
        }
      },
    });
  });

  useEffect(() => {
    if (at >= lines.length) {
      // Ya lo ha dicho todo: un momento para acabar de leer, y se va.
      const timer = window.setTimeout(() => setGone(true), 1800);
      return () => window.clearTimeout(timer);
    }
    let stop: (() => void) | undefined;
    const timer = window.setTimeout(
      () => {
        stop = begin();
      },
      at === 0 ? 700 : 250,
    );
    return () => {
      window.clearTimeout(timer);
      stop?.();
    };
  }, [at, lines.length, text, sound]);

  // Al cambiar de diapositiva a mitad de frase, la música recupera su volumen.
  useEffect(() => () => onTalking(false), [onTalking]);

  const cast = [...new Map(lines.map((l) => [l.character.id, l.character])).values()];
  // A cada lado, el último que ha hablado (por orden de aparición: derecha, izquierda…).
  const sideOf = (id: string) => cast.findIndex((c) => c.id === id) % 2;
  const spoken = lines.slice(0, Math.min(at, lines.length - 1) + 1);
  const slots = [0, 1].flatMap((side) => {
    const last = spoken.findLast((l) => sideOf(l.character.id) === side);
    return last ? [{ side, character: last.character }] : [];
  });
  // A lo grande solo mientras habla; si se queda, vuelve a la esquina.
  const big = line.size === "big" && !(stay && gone);
  const leaves = gone && !stay;

  return (
    <motion.div
      className="pointer-events-none absolute inset-0 z-[44] overflow-hidden"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
    >
      <AnimatePresence>
        {big && !gone && (
          <motion.div
            key="shade"
            aria-hidden
            className="absolute inset-0 bg-bg/75"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5 }}
          />
        )}
      </AnimatePresence>
      <div
        className={`absolute inset-x-0 bottom-0 flex items-end px-[3vw] ${big ? "justify-center gap-[4vw]" : "justify-between"}`}
      >
        <AnimatePresence>
          {!leaves &&
            slots.map(({ side, character }) => {
              const speaking = character.id === line.character.id;
              return (
                <motion.div
                  key={character.id}
                  className={`flex min-w-0 ${
                    big
                      ? "flex-col-reverse items-center gap-[2vh]"
                      : `items-end gap-[1vw] ${side === 0 ? "ml-auto flex-row-reverse" : "order-first"}`
                  }`}
                  initial={reduce ? { opacity: 0 } : { opacity: 0, y: "60%" }}
                  animate={{ opacity: speaking ? 1 : 0.7, y: 0 }}
                  exit={reduce ? { opacity: 0 } : { opacity: 0, y: "70%" }}
                  transition={{ duration: 0.5, ease: EASE_OUT }}
                >
                  <CharacterView
                    look={character.look}
                    mouth={speaking ? mouth : 0}
                    talking={speaking && talking}
                    className={`w-auto shrink-0 ${big ? "h-[min(56vh,110vw)]" : low ? "h-[min(27vh,44vw)]" : "h-[min(36vh,44vw)]"}`}
                  />
                  {speaking && !gone && (
                    <motion.div
                      key={at}
                      className={`cast-bubble min-w-0 ${
                        big
                          ? "max-w-[min(88vw,1100px)] text-center text-[clamp(18px,3.4vh,40px)]"
                          : low
                            ? "mb-[9vh] max-w-[min(62vw,980px)] text-[clamp(14px,2.3vh,28px)]"
                            : "mb-[16vh] max-w-[min(56vw,620px)] text-[clamp(15px,2.4vh,28px)]"
                      }`}
                      initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.22, ease: EASE_OUT }}
                    >
                      <span className="block text-[0.68em] font-extrabold text-[#9c4f1c]">{character.name}</span>
                      <span className="sr-only">{text}</span>
                      {/* Las palabras aparecen según las dice; el hueco ya está reservado. */}
                      <span aria-hidden>
                        {at >= lines.length ? text : text.slice(0, wordEnd(text, heard))}
                        <span className="opacity-0">{at >= lines.length ? "" : text.slice(wordEnd(text, heard))}</span>
                      </span>
                    </motion.div>
                  )}
                </motion.div>
              );
            })}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

/** Hasta el final de la palabra que se está diciendo. */
function wordEnd(text: string, index: number) {
  if (index <= 0) return 0;
  const next = text.indexOf(" ", index);
  return next === -1 ? text.length : next;
}
