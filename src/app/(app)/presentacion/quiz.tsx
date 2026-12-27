"use client";

import { Check, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { AwardImage } from "@/components/award-image";
import { tick } from "@/lib/sound";
import type { GalaPoll, GalaQuiz, ShowSlide } from "@/lib/types";
import { buzz } from "./drama";
import { EASE_OUT, FadeIn, Kicker } from "./stage";

const SHAPES = ["▲", "◆", "●", "■"];

/** Reloj de la pregunta: lo que dice el servidor si llega; si no, desde que salió. */
function useDeadline(seconds: number, quiz: GalaQuiz | null, slideId: string, active: boolean) {
  const [deadline, setDeadline] = useState(() => Date.now() + seconds * 1000);
  const synced = useRef(false);
  const remaining = quiz && quiz.slideId === slideId ? quiz.remaining : null;
  useEffect(() => {
    if (remaining === null || synced.current || !active) return;
    synced.current = true;
    setDeadline(Date.now() + remaining);
  }, [remaining, active]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [active]);
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

/**
 * Una pregunta del quiz. Paso 0: pregunta y cuenta atrás (en el móvil, los
 * botones para responder). Paso 1: la buena, cuántos eligieron cada una y la
 * clasificación.
 */
export function QuizSlide({
  slide,
  step,
  phone,
  live,
  quiz: poll,
  board,
  sound,
  reduce,
  onAnswer,
}: {
  slide: ShowSlide;
  step: number;
  phone: boolean;
  live: boolean;
  quiz: GalaQuiz | null;
  board: GalaPoll["quizBoard"];
  sound: boolean;
  reduce: boolean;
  onAnswer: (answer: number) => Promise<boolean>;
}) {
  const spec = slide.quiz!;
  const quiz = poll && poll.slideId === slide.id ? poll : null;
  const revealed = step >= 1;
  const left = useDeadline(spec.seconds, quiz, slide.id, !revealed);
  const timeUp = !revealed && left === 0;
  const [picked, setPicked] = useState<number | null>(null);
  const mine = quiz?.mine ?? picked;
  const correct = revealed ? (quiz?.correct ?? spec.correct) : null;

  // Tic-tac en los últimos 5 segundos (pantalla grande con sonido).
  const latest = useRef(sound);
  useEffect(() => {
    latest.current = sound;
  });
  useEffect(() => {
    if (revealed || left === 0 || left > 5) return;
    if (latest.current && !phone) tick();
    if (phone && mine === null) buzz(40);
  }, [left, revealed, phone, mine]);

  async function answer(i: number) {
    if (mine !== null || timeUp || revealed) return;
    setPicked(i);
    buzz(30);
    if (!(await onAnswer(i))) setPicked(null);
  }

  const canAnswer = phone && live && !revealed && !timeUp && mine === null;
  const counts = quiz?.counts ?? null;
  const most = counts ? Math.max(1, ...counts) : 1;

  return (
    <div className="stage-night relative flex h-full flex-col gap-[3vmin] overflow-y-auto p-[5vmin] pb-[14vmin]">
      <div className="flex items-start justify-between gap-6">
        <div className="min-w-0">
          <Kicker>Quiz</Kicker>
          <h2 className="title-serif mt-[1.5vmin] text-[clamp(30px,4.6vw,84px)] leading-[1.05] text-fg">{slide.title}</h2>
        </div>
        {!revealed && (
          <div
            role="timer"
            aria-label={`Quedan ${left} segundos`}
            className={`grid size-[clamp(64px,11vmin,150px)] relative shrink-0 place-items-center rounded-full font-serif text-[clamp(30px,5.5vmin,76px)] leading-none tabular ${
              left <= 5 ? "text-error" : "text-primary"
            }`}
          >
            {/* El aro se vacía con el tiempo. */}
            <svg aria-hidden viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" fill="none" strokeWidth="6">
              <circle cx="50" cy="50" r="46" className="stroke-slate" />
              <circle
                cx="50"
                cy="50"
                r="46"
                pathLength={1}
                stroke="currentColor"
                strokeDasharray="1 1"
                strokeDashoffset={1 - Math.min(1, left / Math.max(1, spec.seconds))}
                style={{ transition: "stroke-dashoffset 1s linear" }}
              />
            </svg>
            {left}
          </div>
        )}
      </div>

      {slide.image && !phone && (
        <div className="mx-auto h-[24vh] max-w-[50vw] overflow-hidden rounded-md">
          <AwardImage src={slide.image} name="" />
        </div>
      )}

      <ul className={`grid flex-1 content-center gap-[2vmin] ${phone ? "grid-cols-1" : "grid-cols-2"}`}>
        {spec.answers.map((text, i) => {
          const dim = (revealed && correct !== i) || (!revealed && mine !== null && mine !== i);
          return (
            <motion.li
              key={i}
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 16 }}
              animate={{ opacity: dim ? 0.35 : 1, y: 0, scale: revealed && correct === i && !reduce ? 1.03 : 1 }}
              transition={{ duration: 0.4, delay: revealed ? 0 : 0.1 + i * 0.08, ease: EASE_OUT }}
            >
              <button
                type="button"
                className={`quiz-${i} quiz-tile relative flex w-full items-center gap-[2vmin] overflow-hidden rounded-md px-[2.5vmin] py-[2.2vmin] text-left text-[clamp(18px,2.4vw,40px)] leading-tight font-extrabold disabled:cursor-default`}
                disabled={!canAnswer}
                aria-pressed={mine === i}
                onClick={(e) => {
                  e.stopPropagation();
                  void answer(i);
                }}
              >
                {counts && (
                  <motion.span
                    aria-hidden
                    className="absolute inset-y-0 left-0 w-full origin-left bg-[rgb(0_0_0/0.18)]"
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: counts[i] / most }}
                    transition={{ duration: 0.8, delay: 0.3, ease: EASE_OUT }}
                  />
                )}
                <span aria-hidden className="relative text-[0.9em]">
                  {SHAPES[i]}
                </span>
                <span className="relative min-w-0 flex-1">{text}</span>
                {counts && <span className="relative font-serif tabular">{counts[i]}</span>}
                {revealed && correct === i && <Check className="relative shrink-0" size={28} aria-label="La buena" />}
                {!revealed && mine === i && <span className="relative text-[0.6em]">Tu respuesta</span>}
              </button>
            </motion.li>
          );
        })}
      </ul>

      <div aria-live="polite" className="min-h-[6vmin] text-center">
        {!revealed && (
          <p className="text-[clamp(15px,1.6vw,26px)] font-bold text-fg">
            {phone
              ? mine !== null
                ? "¡Respuesta enviada! Mira la pantalla grande."
                : timeUp
                  ? "¡Tiempo!"
                  : live
                    ? "Toca tu respuesta, rápido: cuanto antes, más puntos."
                    : ""
              : timeUp
                ? "¡Tiempo!"
                : quiz
                  ? `${quiz.answered} de ${quiz.total} han respondido`
                  : live
                    ? "Responded desde el móvil"
                    : ""}
          </p>
        )}
        {revealed && phone && quiz && quiz.myPoints !== null && (
          <FadeIn reduce={reduce}>
            <p
              className={`chip min-h-11 px-4 text-[17px] ${quiz.myPoints > 0 ? "bg-primary text-on-primary" : "bg-surface text-fg"}`}
            >
              {quiz.mine === null ? (
                "No respondiste"
              ) : quiz.myPoints > 0 ? (
                <>
                  <Check size={18} aria-hidden /> ¡Correcto! +{quiz.myPoints}
                </>
              ) : (
                <>
                  <X size={18} aria-hidden /> Fallaste
                </>
              )}
              {(() => {
                const place = board.findIndex((b) => b.me);
                return place >= 0 ? `, vas ${place + 1}º` : "";
              })()}
            </p>
          </FadeIn>
        )}
      </div>

      <AnimatePresence>
        {revealed && !phone && board.length > 0 && <QuizBoard board={board} reduce={reduce} />}
      </AnimatePresence>
    </div>
  );
}

/** Clasificación del quiz: sube un poco después de destapar la buena. */
function QuizBoard({ board, reduce }: { board: GalaPoll["quizBoard"]; reduce: boolean }) {
  const top = board.slice(0, 5);
  const best = Math.max(1, top[0]?.points ?? 1);
  return (
    <motion.aside
      className="absolute right-[4vmin] bottom-[13vmin] z-10 w-[min(42vw,560px)] rounded-md bg-surface/95 p-[2.5vmin] shadow-float backdrop-blur-[30px]"
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 40 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.6, delay: 2.2, ease: EASE_OUT }}
      aria-label="Clasificación del quiz"
    >
      <p className="text-[clamp(13px,1.2vw,18px)] font-bold text-primary">Clasificación</p>
      <ol className="mt-[1.5vmin] space-y-[1vmin]">
        {top.map((r, i) => (
          <li key={r.name} className="relative flex items-center gap-3 overflow-hidden rounded-sm px-3 py-[0.8vmin]">
            <motion.span
              aria-hidden
              className="absolute inset-y-0 left-0 w-full origin-left bg-primary/25"
              initial={{ scaleX: 0 }}
              animate={{ scaleX: r.points / best }}
              transition={{ duration: 0.9, delay: 2.5 + i * 0.12, ease: EASE_OUT }}
            />
            <span className="relative w-6 font-serif text-[clamp(18px,1.8vw,28px)] text-primary tabular">{i + 1}</span>
            <span className="relative min-w-0 flex-1 truncate text-[clamp(16px,1.6vw,26px)] font-bold text-fg">{r.name}</span>
            <span className="relative font-serif text-[clamp(16px,1.6vw,26px)] text-fg tabular">{r.points}</span>
          </li>
        ))}
      </ol>
    </motion.aside>
  );
}
