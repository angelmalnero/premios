"use client";

import { Lock, LoaderCircle } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import type { CapsuleNote, GalaPoll, ShowSlide } from "@/lib/types";
import { buzz } from "./drama";
import { EASE_OUT, Embers, FadeIn, Kicker, MaskedWords, rand } from "./stage";

/**
 * Para escribir la cápsula: en la pantalla grande, cuántas predicciones van
 * selladas; en el móvil, dónde escribir la tuya.
 */
export function CapsuleWriteSlide({
  slide,
  phone,
  live,
  capsule,
  reduce,
  onSeal,
}: {
  slide: ShowSlide;
  phone: boolean;
  live: boolean;
  capsule: GalaPoll["capsule"];
  reduce: boolean;
  onSeal: (text: string) => Promise<boolean>;
}) {
  const sealed = capsule?.sealed ?? 0;
  return (
    <div className="stage-warm relative h-full overflow-hidden">
      <Embers count={20} reduce={reduce} />
      <div className="relative flex h-full flex-col gap-[4vmin] overflow-y-auto p-[6vmin] pb-[16vmin]">
        <div>
          <FadeIn reduce={reduce}>
            <Kicker>Para la gala del año que viene</Kicker>
          </FadeIn>
          <h2 className="title-serif mt-[1.5vmin] text-[clamp(44px,8vw,150px)] leading-[0.98] text-fg">
            <MaskedWords text={slide.title} delay={0.1} reduce={reduce} />
          </h2>
          <FadeIn delay={0.6} reduce={reduce}>
            <p className="mt-[3vmin] max-w-[44ch] text-[clamp(17px,1.8vw,30px)] leading-snug text-fg">
              Escribe desde el móvil qué crees que pasará este año. Nadie lo leerá hasta la próxima gala.
            </p>
          </FadeIn>
        </div>

        {phone && live ? (
          <CapsuleForm mine={capsule?.mine ?? null} onSeal={onSeal} />
        ) : (
          <div className="mt-auto flex flex-wrap items-end gap-[3vmin]" aria-live="polite">
            <div className="relative flex h-[16vmin] w-[min(60vw,700px)] flex-wrap content-end gap-[0.8vmin]">
              <AnimatePresence>
                {Array.from({ length: sealed }, (_, i) => (
                  <motion.span
                    key={i}
                    aria-hidden
                    className="grid h-[5vmin] w-[7vmin] place-items-center rounded-sm bg-[#f3e2c0] text-[2.4vmin] text-[#7a4a12] shadow-float"
                    style={{ rotate: `${(rand(i, 5) - 0.5) * 18}deg` }}
                    initial={reduce ? { opacity: 0 } : { opacity: 0, y: -120, scale: 0.6 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: 0.6, ease: EASE_OUT }}
                  >
                    <Lock size="1em" />
                  </motion.span>
                ))}
              </AnimatePresence>
            </div>
            <p className="font-serif text-[clamp(28px,3.6vw,64px)] leading-none text-primary tabular">
              {sealed} {sealed === 1 ? "predicción sellada" : "predicciones selladas"}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function CapsuleForm({ mine, onSeal }: { mine: string | null; onSeal: (text: string) => Promise<boolean> }) {
  const [text, setText] = useState(mine ?? "");
  const [editing, setEditing] = useState(mine === null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(mine);
  const current = sent ?? mine;

  if (current !== null && !editing) {
    return (
      <div className="rounded-md bg-surface/90 p-5" onClick={(e) => e.stopPropagation()}>
        <p className="flex items-center gap-2 font-bold text-primary">
          <Lock size={18} aria-hidden /> Sellada hasta la próxima gala
        </p>
        <p className="mt-2 font-serif text-[20px] leading-snug text-fg">«{current}»</p>
        <button type="button" className="btn btn-outline btn-sm mt-4" onClick={() => setEditing(true)}>
          Cambiarla
        </button>
      </div>
    );
  }
  return (
    <form
      className="rounded-md bg-surface/90 p-5"
      onClick={(e) => e.stopPropagation()}
      onSubmit={async (e) => {
        e.preventDefault();
        if (!text.trim()) return;
        setBusy(true);
        const ok = await onSeal(text.trim());
        setBusy(false);
        if (ok) {
          buzz([60, 80, 160]);
          setSent(text.trim());
          setEditing(false);
        }
      }}
    >
      <label htmlFor="capsule-text" className="label">
        Tu predicción
      </label>
      <textarea
        id="capsule-text"
        className="field"
        rows={3}
        maxLength={200}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Pepe se casará antes de la próxima gala."
      />
      <p className="mt-1 text-right text-[13px] text-fg-mute tabular">{text.length}/200</p>
      <button type="submit" className="btn btn-primary mt-3 w-full" disabled={busy || !text.trim()}>
        {busy ? <LoaderCircle size={18} className="animate-spin" aria-hidden /> : <Lock size={18} aria-hidden />}
        Sellar en la cápsula
      </button>
    </form>
  );
}

/** Se abre la cápsula del año pasado: una predicción por clic. */
export function CapsuleOpenSlide({ notes, step, reduce }: { notes: CapsuleNote[]; step: number; reduce: boolean }) {
  const note = step >= 1 ? notes[Math.min(step, notes.length) - 1] : null;
  return (
    <div className="stage-warm relative h-full overflow-hidden">
      <Embers count={24} reduce={reduce} />
      <div className="relative grid h-full place-items-center p-[6vmin] pb-[14vmin] text-center">
        <AnimatePresence mode="wait">
          {note ? (
            <motion.figure
              key={step}
              className="capsule-letter"
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: "40%", rotate: -5, scaleY: 0.5 }}
              animate={{ opacity: 1, y: "0%", rotate: reduce ? 0 : (rand(step, 9) - 0.5) * 3, scaleY: 1 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: -30 }}
              transition={{ duration: 0.6, ease: EASE_OUT }}
            >
              <blockquote
                className={`font-serif leading-[1.15] text-balance ${
                  note.text.length > 110 ? "text-[clamp(22px,2.9vw,54px)]" : "text-[clamp(28px,4.2vw,78px)]"
                }`}
              >
                «{note.text}»
              </blockquote>
              <figcaption className="mt-[4vmin] flex items-baseline justify-between gap-6 text-[clamp(17px,1.9vw,32px)]">
                <span className="font-extrabold">{note.name}</span>
                <span className="text-[0.75em] opacity-75">
                  {step} de {notes.length}
                </span>
              </figcaption>
            </motion.figure>
          ) : (
            <motion.div key="closed" exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
              <div aria-hidden className="mb-[4vmin] flex justify-center">
                {notes.slice(0, 9).map((_, i) => (
                  <motion.span
                    key={i}
                    className="-mx-[1.4vmin] grid h-[10vmin] w-[14vmin] place-items-center rounded-sm bg-[#f3e2c0] text-[4vmin] text-[#7a4a12] shadow-float"
                    initial={reduce ? { opacity: 0 } : { opacity: 0, y: -160, rotate: 0 }}
                    animate={{ opacity: 1, y: rand(i, 3) * 14, rotate: (rand(i, 5) - 0.5) * 24 }}
                    transition={{ delay: 0.1 + i * 0.09, duration: 0.6, ease: EASE_OUT }}
                  >
                    <Lock size="1em" />
                  </motion.span>
                ))}
              </div>
              <Kicker>La cápsula del tiempo</Kicker>
              <h2 className="title-serif mt-[2vmin] text-[clamp(44px,8vw,150px)] leading-[0.98] text-fg">
                <MaskedWords text="Hace un año escribisteis esto" delay={0.2} reduce={reduce} />
              </h2>
              <p className="mt-[3vmin] text-[clamp(17px,1.8vw,30px)] text-fg-mute">
                {notes.length} {notes.length === 1 ? "predicción" : "predicciones"}. ¿Se cumplieron?
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
