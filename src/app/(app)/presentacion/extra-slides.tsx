"use client";

// «El año en un minuto»: el montaje de fotos mes a mes.
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { plural } from "@/lib/format";
import type { ShowSlide } from "@/lib/types";
import {
  EASE_OUT,
  Embers,
  FadeIn,
  Kicker,
  MaskedWords,
  rand,
  Sweep,
} from "./stage";

/* ───────────── El año en un minuto ───────────── */

type Beat = { kind: "title" } | { kind: "photo"; month: number; shown: number } | { kind: "end" };

/** Guion del montaje: título, cada mes con sus fotos una a una, y final. */
function yearBeats(slide: ShowSlide) {
  const beats: { beat: Beat; ms: number }[] = [{ beat: { kind: "title" }, ms: 2600 }];
  slide.months.forEach((m, month) => {
    beats.push({ beat: { kind: "photo", month, shown: 0 }, ms: 700 });
    m.photos.forEach((_, k) => {
      const last = k === m.photos.length - 1;
      beats.push({ beat: { kind: "photo", month, shown: k + 1 }, ms: last ? 1500 : 800 });
    });
  });
  beats.push({ beat: { kind: "end" }, ms: 0 });
  return beats;
}

/** Fotos del mes que viene: que estén descargadas antes de salir. */
function preload(urls: string[]) {
  for (const url of urls) {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
  }
}

export function YearSlide({ slide, reduce }: { slide: ShowSlide; reduce: boolean }) {
  const [step, setStep] = useState(0);
  const beats = useMemo(() => yearBeats(slide), [slide]);
  const current = beats[Math.min(step, beats.length - 1)].beat;
  const months = slide.months;

  useEffect(() => {
    const { ms } = beats[step] ?? { ms: 0 };
    if (!ms) return;
    const id = window.setTimeout(() => setStep((s) => s + 1), ms);
    return () => window.clearTimeout(id);
  }, [step, beats]);

  const monthIndex = current.kind === "photo" ? current.month : -1;
  useEffect(() => {
    const next = months[monthIndex + 1];
    if (next) preload(next.photos);
  }, [monthIndex, months]);

  if (months.length === 0) {
    return (
      <div className="stage-warm relative grid h-full place-items-center p-[6vmin] text-center">
        <div>
          <h2 className="title-serif text-[clamp(44px,7vw,130px)] leading-[0.98]">{slide.title}</h2>
          <p className="mt-4 text-[clamp(18px,1.8vw,28px)] text-fg-mute">
            El álbum todavía no tiene fotos para el montaje.
          </p>
        </div>
      </div>
    );
  }

  const total = months.reduce((sum, m) => sum + m.photos.length, 0);

  return (
    <div className="relative h-full overflow-hidden bg-bg">
      <Embers count={14} reduce={reduce} />
      <AnimatePresence mode="wait" initial={false}>
        {current.kind === "title" && (
          <motion.div
            key="title"
            className="absolute inset-0 grid place-items-center p-[6vmin] text-center"
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4 }}
          >
            <div>
              <FadeIn reduce={reduce}>
                <Kicker>{plural(total, "foto", "fotos")} de {plural(months.length, "mes", "meses")}</Kicker>
              </FadeIn>
              <h2 className="title-serif mt-[2vmin] text-[clamp(52px,9vw,170px)] leading-[0.98]">
                <MaskedWords text={slide.title} delay={0.1} reduce={reduce} />
              </h2>
              {slide.body && (
                <FadeIn delay={0.7} reduce={reduce}>
                  <p className="mx-auto mt-[3vmin] max-w-[40ch] text-[clamp(18px,1.9vw,30px)] leading-snug text-fg">
                    {slide.body}
                  </p>
                </FadeIn>
              )}
            </div>
          </motion.div>
        )}

        {current.kind === "photo" && (
          <motion.div
            key={`m${current.month}`}
            className="absolute inset-0"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, x: "-6vw" }}
            transition={{ duration: 0.45, ease: EASE_OUT }}
          >
            {/* Las fotos del mes caen sobre la mesa como fotos de papel */}
            <div className="absolute inset-0">
              {months[current.month].photos.slice(0, current.shown).map((src, k) => {
                const x = 30 + rand(k, current.month + 1) * 42;
                const y = 6 + rand(k, current.month + 7) * 40;
                const tilt = (rand(k, current.month + 13) - 0.5) * 18;
                return (
                  <motion.figure
                    key={src}
                    className="year-print absolute"
                    style={{ left: `${x}%`, top: `${y}%` }}
                    initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 1.25, rotate: tilt * 2, y: -40 }}
                    animate={{ opacity: 1, scale: 1, rotate: reduce ? 0 : tilt, y: 0 }}
                    transition={{ duration: 0.5, ease: EASE_OUT }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt="" draggable={false} decoding="async" />
                  </motion.figure>
                );
              })}
            </div>
            <div className="year-shade absolute inset-0" />
            <div className="absolute bottom-0 left-0 p-[6vmin] pb-[14vmin]">
              <h2 className="title-serif mt-[1vmin] text-[clamp(56px,10vw,190px)] leading-[0.95]">
                <MaskedWords text={months[current.month].label} reduce={reduce} />
              </h2>
            </div>
          </motion.div>
        )}

        {current.kind === "end" && (
          <motion.div
            key="end"
            className="absolute inset-0 grid place-items-center p-[6vmin] text-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6 }}
          >
            <div>
              <h2 className="title-serif text-[clamp(52px,9vw,170px)] leading-[0.98]">
                <MaskedWords text="Y así fue el año" reduce={reduce} />
              </h2>
              <Sweep delay={0.6} reduce={reduce} />
              <FadeIn delay={0.9} reduce={reduce}>
                <p className="mt-[3vmin] text-[clamp(18px,1.9vw,30px)] text-fg">
                  {plural(total, "foto", "fotos")} de {plural(months.length, "mes", "meses")}.
                </p>
              </FadeIn>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Meses: una marca por mes, la actual encendida */}
      <div aria-hidden className="absolute inset-x-[6vmin] bottom-[9vmin] flex gap-1.5">
        {months.map((m, i) => (
          <span
            key={m.label}
            className={`h-1 flex-1 rounded-full transition-colors duration-300 ${
              current.kind === "end" || i <= monthIndex ? "bg-primary" : "bg-slate"
            }`}
          />
        ))}
      </div>
    </div>
  );
}
