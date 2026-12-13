"use client";

import confetti from "canvas-confetti";
import {
  ChevronLeft,
  ChevronRight,
  Maximize,
  Minimize,
  X,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AwardImage } from "@/components/award-image";
import { BrandMark } from "@/components/brand-mark";
import type { ShowCategory, ShowData, ShowNominee } from "@/lib/types";

// Curvas fuertes: salida rápida, nada de ease-in.
const EASE_OUT = [0.23, 1, 0.32, 1] as const;
const EASE_IN_OUT = [0.77, 0, 0.175, 1] as const;
const CONFETTI = ["#f2a366", "#ff9f59", "#ffffff", "#639da7"];

// En la gala las tarjetas cambian de estado despacio, para que se vea.
const SLOW_FRAME = {
  transition:
    "box-shadow 700ms var(--ease-out), transform 700ms var(--ease-out)",
};

type Slide =
  | { kind: "intro" }
  | { kind: "category" | "nominees" | "results"; category: ShowCategory; index: number }
  | { kind: "final" };

/** Fase de la diapositiva de nominados: presentarlos, eliminar, ganador. */
type Phase = 0 | 1 | 2;

function buildSlides(data: ShowData): Slide[] {
  const slides: Slide[] = [{ kind: "intro" }];
  data.categories.forEach((category, index) => {
    slides.push({ kind: "category", category, index });
    slides.push({ kind: "nominees", category, index });
    slides.push({ kind: "results", category, index });
  });
  slides.push({ kind: "final" });
  return slides;
}

function winnersOf(c: ShowCategory) {
  const max = Math.max(0, ...c.nominees.map((n) => n.votes));
  return max > 0 ? c.nominees.filter((n) => n.votes === max) : [];
}

function joinNames(names: string[]) {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} y ${names.at(-1)}`;
}

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

export function Presentation({
  data,
  preview,
  exitHref,
  demo = false,
}: {
  data: ShowData;
  preview: boolean;
  exitHref: string;
  demo?: boolean;
}) {
  const reduce = useReducedMotion() ?? false;
  const slides = useMemo(() => buildSlides(data), [data]);
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [phase, setPhase] = useState<Phase>(0);
  const [idle, setIdle] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const idleTimer = useRef<number | undefined>(undefined);

  const slide = slides[index];

  const go = useCallback(
    (delta: 1 | -1) => {
      if (delta === 1 && slide.kind === "nominees" && phase < 2) {
        // Primer paso: empieza la eliminación. Segundo: salta al ganador.
        setPhase((p) => (p + 1) as Phase);
        return;
      }
      const next = Math.min(slides.length - 1, Math.max(0, index + delta));
      if (next === index) return;
      setDirection(delta);
      setIndex(next);
      // Al volver atrás a los nominados, se ven ya con el ganador.
      setPhase(delta === -1 && slides[next].kind === "nominees" ? 2 : 0);
    },
    [index, phase, slide.kind, slides],
  );

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.().catch(() => {});
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const onControl =
        event.target instanceof Element &&
        event.target.closest("button, a, input");
      if (["ArrowRight", "PageDown"].includes(event.key) ||
          ((event.key === " " || event.key === "Enter") && !onControl)) {
        event.preventDefault();
        go(1);
      } else if (["ArrowLeft", "PageUp", "Backspace"].includes(event.key)) {
        event.preventDefault();
        go(-1);
      } else if (event.key === "f" || event.key === "F") {
        toggleFullscreen();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, toggleFullscreen]);

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      document.body.style.overflow = previous;
      window.clearTimeout(idleTimer.current);
      confetti.reset();
    };
  }, []);

  function wake() {
    setIdle(false);
    window.clearTimeout(idleTimer.current);
    idleTimer.current = window.setTimeout(() => setIdle(true), 2500);
  }

  const onRevealEnd = useCallback(() => setPhase(2), []);

  const variants = {
    enter: (dir: number) => ({ opacity: 0, x: reduce ? 0 : dir * 56 }),
    center: { opacity: 1, x: 0 },
    exit: (dir: number) => ({ opacity: 0, x: reduce ? 0 : dir * -56 }),
  };

  return (
    <div
      className={`stage-night fixed inset-0 z-50 overflow-hidden text-fg select-none ${
        idle ? "cursor-none" : ""
      }`}
      onClick={() => go(1)}
      onMouseMove={wake}
      role="region"
      aria-roledescription="presentación"
      aria-label={data.eventName}
    >
      <AnimatePresence initial={false} custom={direction}>
        <motion.section
          key={index}
          custom={direction}
          variants={variants}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{ duration: 0.45, ease: EASE_OUT }}
          className="absolute inset-0"
        >
          {slide.kind === "intro" && (
            <IntroSlide data={data} reduce={reduce} />
          )}
          {slide.kind === "category" && (
            <CategorySlide
              category={slide.category}
              index={slide.index}
              total={data.categories.length}
              reduce={reduce}
            />
          )}
          {slide.kind === "nominees" && (
            <NomineesSlide
              category={slide.category}
              phase={phase}
              onRevealEnd={onRevealEnd}
              reduce={reduce}
            />
          )}
          {slide.kind === "results" && (
            <ResultsSlide category={slide.category} reduce={reduce} />
          )}
          {slide.kind === "final" && <FinalSlide data={data} reduce={reduce} />}
        </motion.section>
      </AnimatePresence>

      {/* Progreso */}
      <div className="absolute inset-x-0 bottom-0 z-40 h-1 bg-slate">
        <div
          className="h-full origin-left bg-primary transition-transform duration-500 ease-(--ease-out)"
          style={{ transform: `scaleX(${(index + 1) / slides.length})` }}
        />
      </div>

      {/* Controles: se ocultan cuando el ratón no se mueve */}
      <div
        className={`absolute inset-x-0 bottom-1 z-40 flex items-end justify-between gap-3 p-4 transition-opacity duration-300 ${
          idle ? "pointer-events-none opacity-0" : "opacity-100"
        }`}
      >
        <div className="flex flex-wrap gap-2" onClick={(e) => e.stopPropagation()}>
          {demo && (
            <span className="chip bg-primary text-on-primary">
              Ejemplo con datos inventados
            </span>
          )}
          {preview && !demo && (
            <span className="chip bg-primary text-on-primary">
              Vista previa: los votantes aún no la ven
            </span>
          )}
        </div>
        <div
          className="flex items-center gap-1.5 rounded-md bg-surface/90 p-1.5 shadow-float backdrop-blur-[30px]"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="btn btn-outline btn-icon"
            onClick={() => go(-1)}
            disabled={index === 0}
            aria-label="Anterior"
          >
            <ChevronLeft size={20} aria-hidden />
          </button>
          <span className="tabular min-w-16 text-center text-[14px] font-bold">
            {index + 1} / {slides.length}
          </span>
          <button
            type="button"
            className="btn btn-outline btn-icon"
            onClick={() => go(1)}
            disabled={index === slides.length - 1}
            aria-label="Siguiente"
          >
            <ChevronRight size={20} aria-hidden />
          </button>
          <button
            type="button"
            className="btn btn-outline btn-icon"
            onClick={toggleFullscreen}
            aria-label={fullscreen ? "Salir de pantalla completa" : "Pantalla completa"}
            title="Pantalla completa (F)"
          >
            {fullscreen ? <Minimize size={18} aria-hidden /> : <Maximize size={18} aria-hidden />}
          </button>
          <Link
            href={exitHref}
            className="btn btn-outline btn-icon"
            aria-label="Salir de la presentación"
            title="Salir"
          >
            <X size={20} aria-hidden />
          </Link>
        </div>
      </div>
    </div>
  );
}

/* ───────────── Piezas ───────────── */

/** Palabras que suben desde una máscara, una detrás de otra. */
function MaskedWords({
  text,
  delay = 0,
  reduce,
}: {
  text: string;
  delay?: number;
  reduce: boolean;
}) {
  const words = text.split(/\s+/).filter(Boolean);
  return (
    <>
      {words.map((word, i) => (
        <Fragment key={i}>
          <span className="-mb-[0.1em] inline-block overflow-hidden pb-[0.1em] align-top">
            <motion.span
              className="inline-block"
              initial={reduce ? { opacity: 0 } : { y: "110%" }}
              animate={reduce ? { opacity: 1 } : { y: "0%" }}
              transition={{ delay: delay + i * 0.07, duration: 0.85, ease: EASE_OUT }}
            >
              {word}
            </motion.span>
          </span>
          {i < words.length - 1 && " "}
        </Fragment>
      ))}
    </>
  );
}

function FadeIn({
  delay = 0,
  reduce,
  className,
  children,
}: {
  delay?: number;
  reduce: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <motion.div
      className={className}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.6, ease: EASE_OUT }}
    >
      {children}
    </motion.div>
  );
}

/** Rótulo naranja en mayúsculas que encabeza cada diapositiva. */
function Kicker({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[clamp(15px,1.5vw,24px)] font-extrabold tracking-[0.06em] text-primary uppercase">
      {children}
    </p>
  );
}

/* ───────────── Diapositivas ───────────── */

function IntroSlide({ data, reduce }: { data: ShowData; reduce: boolean }) {
  const count = data.categories.length;
  return (
    <div className="stage-warm flex h-full flex-col justify-between p-[6vmin]">
      <BrandMark size={56} tone="primary" />
      <div>
        <FadeIn reduce={reduce}>
          <Kicker>Empieza la gala</Kicker>
        </FadeIn>
        <h1 className="title-serif mt-[2vmin] text-[clamp(64px,12vw,220px)] leading-[0.98] text-fg">
          <MaskedWords text={data.eventName} delay={0.15} reduce={reduce} />
        </h1>
        <FadeIn delay={0.8} reduce={reduce}>
          <p className="mt-[3vmin] max-w-[40ch] text-[clamp(18px,2vw,30px)] leading-snug text-fg">
            {count > 0
              ? `Esta noche entregamos ${plural(count, "premio", "premios")}. Han votado ${plural(data.voterCount, "persona", "personas")}.`
              : "Todavía no hay categorías que presentar."}
          </p>
        </FadeIn>
      </div>
      <FadeIn delay={1.4} reduce={reduce}>
        <p className="text-[15px] font-bold tracking-[0.06em] text-fg-mute uppercase">
          Avanza con la flecha derecha, la barra espaciadora o un clic
        </p>
      </FadeIn>
    </div>
  );
}

function CategorySlide({
  category: c,
  index,
  total,
  reduce,
}: {
  category: ShowCategory;
  index: number;
  total: number;
  reduce: boolean;
}) {
  return (
    <div
      className={`grid h-full items-center gap-[6vmin] overflow-y-auto p-[6vmin] ${
        c.image ? "lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]" : ""
      }`}
    >
      <div>
        <FadeIn reduce={reduce}>
          <Kicker>
            Premio {index + 1} de {total}
          </Kicker>
        </FadeIn>
        <h2 className="title-serif mt-[2vmin] text-[clamp(52px,8.5vw,160px)] leading-[0.98]">
          <MaskedWords text={c.title} delay={0.1} reduce={reduce} />
        </h2>
        {c.description && (
          <FadeIn delay={0.55} reduce={reduce}>
            <p className="mt-[3vmin] max-w-[44ch] text-[clamp(18px,1.9vw,30px)] leading-snug whitespace-pre-line text-fg">
              {c.description}
            </p>
          </FadeIn>
        )}
      </div>
      {c.image && (
        <motion.div
          className="hidden lg:block"
          initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.25, duration: 0.8, ease: EASE_OUT }}
        >
          <div className="award-media mx-auto size-[min(70vh,38vw)] rounded-md shadow-glow">
            <AwardImage src={c.image} name={c.title} eager />
          </div>
        </motion.div>
      )}
    </div>
  );
}

function columnsFor(n: number) {
  if (n <= 4) return Math.max(n, 2);
  if (n <= 6) return 3;
  if (n <= 8) return 4;
  if (n <= 10) return 5;
  return 6;
}

function NomineesSlide({
  category: c,
  phase,
  onRevealEnd,
  reduce,
}: {
  category: ShowCategory;
  phase: Phase;
  onRevealEnd: () => void;
  reduce: boolean;
}) {
  const winners = useMemo(() => winnersOf(c), [c]);
  // Se apagan primero los menos votados. Los ganadores nunca se apagan.
  // Sin votos no hay eliminación: el premio queda desierto.
  const losers = useMemo(
    () =>
      winners.length === 0
        ? []
        : c.nominees
            .map((n, position) => ({ n, position }))
            .filter(({ n }) => !winners.includes(n))
            .sort((a, b) => a.n.votes - b.n.votes || b.position - a.position)
            .map(({ n }) => n.id),
    [c, winners],
  );
  const [gone, setGone] = useState(0);
  const [crowned, setCrowned] = useState(false);
  const [origin, setOrigin] = useState<{ x: number; y: number } | null>(null);
  const cardRefs = useRef(new Map<string, HTMLElement>());

  useEffect(() => {
    if (phase !== 1) return;
    const timers: number[] = [];
    const start = 900;
    const step = Math.min(1100, Math.max(450, 4500 / Math.max(1, losers.length)));
    losers.forEach((_, k) => {
      timers.push(window.setTimeout(() => setGone(k + 1), start + step * k));
    });
    const end = start + step * losers.length;
    // Primero se ilumina la tarjeta ganadora; después llega el gran momento.
    if (winners.length > 0) {
      timers.push(window.setTimeout(() => setCrowned(true), end + 300));
    }
    timers.push(
      window.setTimeout(
        () => {
          const el = winners[0] && cardRefs.current.get(winners[0].id);
          if (el) {
            const r = el.getBoundingClientRect();
            setOrigin({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
          }
          onRevealEnd();
        },
        end + (winners.length > 0 ? 2300 : 600),
      ),
    );
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [phase, losers, winners, onRevealEnd]);

  const removed = new Set(
    losers.slice(0, phase === 2 ? losers.length : phase === 1 ? gone : 0),
  );
  const isCrowned = crowned || phase === 2;
  const deserted = winners.length === 0 && phase >= 1;
  const cols = columnsFor(c.nominees.length);
  const rows = Math.ceil(c.nominees.length / cols);

  const heading = phase === 0 ? "Los nominados" : "Y el premio es para…";

  return (
    <div className="relative flex h-full flex-col overflow-y-auto p-[5vmin] pb-[11vmin]">
      <Kicker>{c.title}</Kicker>
      <div className="mt-[1vmin] h-[clamp(44px,8vh,90px)]">
        <AnimatePresence mode="wait" initial={false}>
          <motion.h2
            key={heading}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -12 }}
            transition={{ duration: 0.3, ease: EASE_OUT }}
            className="title-serif text-[clamp(32px,4.6vw,75px)] leading-[1.05]"
          >
            {heading}
          </motion.h2>
        </AnimatePresence>
      </div>

      <ul
        className="mt-[4vmin] grid grid-cols-2 gap-x-[2.5vmin] gap-y-[4vmin] lg:grid-cols-[repeat(var(--cols),minmax(0,1fr))]"
        style={
          {
            "--cols": cols,
            "--card": `calc((100dvh - 30vmin - 150px) / ${rows} - 120px)`,
          } as React.CSSProperties
        }
      >
        {c.nominees.map((n, i) => {
          const won = isCrowned && winners.includes(n);
          const out = removed.has(n.id) || deserted;
          const state = won ? "winner" : out ? "out" : "idle";
          return (
            <motion.li
              key={n.id}
              ref={(el) => {
                if (el) cardRefs.current.set(n.id, el);
                else cardRefs.current.delete(n.id);
              }}
              className="award-card mx-auto w-full lg:max-w-[max(150px,var(--card))]"
              data-state={state}
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 + i * 0.07, duration: 0.55, ease: EASE_OUT }}
            >
              <div className="award-frame" style={SLOW_FRAME}>
                <div className="award-media">
                  <AwardImage src={n.image} name={n.name} eager />
                </div>
                <div className="award-bar text-[clamp(14px,1.3vw,18px)]">
                  {won ? "Ganador" : out ? (deserted ? "Sin votos" : "Fuera") : "Nominado"}
                </div>
              </div>
              <p className="award-title text-[clamp(17px,1.6vw,26px)]">{n.name}</p>
              {n.achievement && (
                <p className="award-sub line-clamp-2 text-[clamp(13px,1.1vw,18px)]">
                  {n.achievement}
                </p>
              )}
            </motion.li>
          );
        })}
      </ul>

      {phase === 2 && (
        <WinnerReveal category={c} winners={winners} origin={origin} reduce={reduce} />
      )}
    </div>
  );
}

function WinnerReveal({
  category: c,
  winners,
  origin,
  reduce,
}: {
  category: ShowCategory;
  winners: ShowNominee[];
  origin: { x: number; y: number } | null;
  reduce: boolean;
}) {
  useEffect(() => {
    if (reduce || winners.length === 0) return;
    const burst = (x: number, angle: number, count: number) =>
      confetti({
        particleCount: count,
        angle,
        spread: 70,
        startVelocity: 62,
        origin: { x, y: 0.95 },
        colors: CONFETTI,
        zIndex: 45,
        disableForReducedMotion: true,
      });
    const timers = [
      window.setTimeout(() => {
        burst(0.08, 60, 110);
        burst(0.92, 120, 110);
      }, 550),
      window.setTimeout(() => {
        burst(0.25, 75, 60);
        burst(0.75, 105, 60);
      }, 1150),
    ];
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [reduce, winners.length]);

  if (winners.length === 0) {
    return (
      <div className="stage-night absolute inset-0 grid place-items-center p-[6vmin] text-center">
        <div>
          <Kicker>{c.title}</Kicker>
          <h2 className="title-serif mt-[2vmin] text-[clamp(48px,7vw,120px)] leading-[1]">
            Nadie votó
          </h2>
          <p className="mt-4 text-[clamp(18px,1.8vw,28px)] text-fg-mute">
            El premio queda desierto.
          </p>
        </div>
      </div>
    );
  }

  const at = origin ? `${origin.x}px ${origin.y}px` : "50% 55%";
  const tie = winners.length > 1;
  const single = winners[0];

  return (
    <motion.div
      className="stage-warm absolute inset-0 z-10 overflow-y-auto"
      initial={reduce ? { opacity: 0 } : { clipPath: `circle(0% at ${at})` }}
      animate={reduce ? { opacity: 1 } : { clipPath: `circle(150% at ${at})` }}
      transition={{ duration: reduce ? 0.4 : 0.95, ease: EASE_IN_OUT }}
    >
      <div className="grid min-h-full items-center gap-[6vmin] p-[6vmin] pb-[12vmin] lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="flex items-start justify-center gap-[2.5vmin] pt-4">
          {winners.slice(0, 3).map((w, i) => (
            <motion.div
              key={w.id}
              className="award-card w-full max-w-[min(56vh,100%)]"
              data-state="winner"
              initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 24 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ delay: 0.4 + i * 0.1, duration: 0.8, ease: EASE_OUT }}
            >
              <div className="award-frame">
                <div className="award-media">
                  <AwardImage src={w.image} name={w.name} eager />
                </div>
                <div className="award-bar text-[clamp(15px,1.5vw,22px)]">Ganador</div>
              </div>
            </motion.div>
          ))}
        </div>
        <div>
          <FadeIn delay={0.5} reduce={reduce}>
            <Kicker>{tie ? `Empate en ${c.title}` : `Se lleva ${c.title}`}</Kicker>
          </FadeIn>
          <h2 className="title-serif mt-[2vmin] text-[clamp(52px,9vw,170px)] leading-[0.98] text-fg">
            <MaskedWords
              text={joinNames(winners.map((w) => w.name))}
              delay={0.6}
              reduce={reduce}
            />
          </h2>
          {!tie && single.achievement && (
            <FadeIn delay={1.1} reduce={reduce}>
              <p className="mt-[3vmin] max-w-[40ch] text-[clamp(18px,1.9vw,30px)] leading-snug whitespace-pre-line text-fg">
                {single.achievement}
              </p>
            </FadeIn>
          )}
          <FadeIn delay={1.3} reduce={reduce}>
            <p className="chip mt-[3vmin] min-h-11 bg-primary px-4 text-[16px] text-on-primary tabular">
              {plural(single.votes, "voto", "votos")} de {c.totalVotes}
              {tie ? " cada uno" : ""}
            </p>
          </FadeIn>
        </div>
      </div>
    </motion.div>
  );
}

function ResultsSlide({
  category: c,
  reduce,
}: {
  category: ShowCategory;
  reduce: boolean;
}) {
  const ranked = [...c.nominees].sort((a, b) => b.votes - a.votes);
  const max = Math.max(1, ranked[0]?.votes ?? 0);
  const top = ranked[0]?.votes ?? 0;

  return (
    <div className="flex h-full flex-col overflow-y-auto p-[6vmin] pb-[11vmin]">
      <FadeIn reduce={reduce}>
        <Kicker>{c.title}</Kicker>
        <h2 className="title-serif mt-[1.5vmin] text-[clamp(36px,5vw,75px)] leading-[1.05]">
          Así votasteis
        </h2>
        <p className="mt-2 text-[clamp(16px,1.5vw,24px)] text-fg-mute">
          {plural(c.totalVotes, "voto", "votos")} en total
        </p>
      </FadeIn>

      <ol className="mt-[5vmin] flex flex-1 flex-col justify-center gap-[clamp(10px,1.8vh,22px)]">
        {ranked.map((n, i) => {
          const winner = top > 0 && n.votes === top;
          return (
            <motion.li
              key={n.id}
              className="grid grid-cols-[auto_minmax(0,clamp(120px,20vw,320px))_minmax(0,1fr)_auto] items-center gap-[2vmin]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.15 + i * 0.08, duration: 0.4 }}
            >
              <span className="award-media block size-[clamp(40px,6vh,68px)] rounded-sm">
                <AwardImage src={n.image} name={n.name} eager />
              </span>
              <span
                className={`truncate text-[clamp(16px,1.7vw,28px)] font-extrabold uppercase ${
                  winner ? "text-primary" : "text-fg"
                }`}
              >
                {n.name}
              </span>
              <span className="h-[clamp(12px,2.2vh,26px)] overflow-hidden rounded-xs bg-slate">
                <motion.span
                  className={`block h-full origin-left ${winner ? "bg-primary" : "bg-teal"}`}
                  initial={reduce ? { opacity: 0, scaleX: n.votes / max } : { scaleX: 0 }}
                  animate={{ opacity: 1, scaleX: n.votes / max }}
                  transition={{ delay: 0.25 + i * 0.08, duration: 0.9, ease: EASE_OUT }}
                />
              </span>
              <span
                className={`tabular min-w-[2ch] text-right font-serif text-[clamp(26px,3vw,50px)] leading-none ${
                  winner ? "text-primary" : "text-fg"
                }`}
              >
                {n.votes}
              </span>
            </motion.li>
          );
        })}
      </ol>
    </div>
  );
}

function FinalSlide({ data, reduce }: { data: ShowData; reduce: boolean }) {
  return (
    <div className="h-full overflow-y-auto p-[6vmin] pb-[12vmin]">
      <h2 className="title-serif text-[clamp(56px,9vw,170px)] leading-[0.98]">
        <MaskedWords text="Palmarés" reduce={reduce} />
      </h2>
      <FadeIn delay={0.3} reduce={reduce}>
        <p className="mt-[2vmin] text-[clamp(18px,1.9vw,30px)] text-fg-mute">
          {data.eventName}. Gracias por votar.
        </p>
      </FadeIn>

      <ul className="mt-[6vmin] grid grid-cols-2 gap-x-[3vmin] gap-y-[5vmin] md:grid-cols-[repeat(auto-fill,minmax(220px,1fr))]">
        {data.categories.map((c, i) => {
          const winners = winnersOf(c);
          return (
            <motion.li
              key={c.id}
              className="award-card"
              data-state={winners.length ? "picked" : "closed"}
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.45 + i * 0.06, duration: 0.6, ease: EASE_OUT }}
            >
              <div className="award-frame">
                <div className="award-media">
                  <AwardImage
                    src={winners[0]?.image ?? null}
                    name={winners[0]?.name ?? c.title}
                    eager
                  />
                </div>
                <div className="award-bar">{winners.length ? "Ganador" : "Desierto"}</div>
              </div>
              <p className="award-title text-[clamp(17px,1.5vw,24px)]">
                {winners.length ? joinNames(winners.map((w) => w.name)) : "Sin votos"}
              </p>
              <p className="award-sub text-[clamp(14px,1.1vw,18px)]">{c.title}</p>
            </motion.li>
          );
        })}
      </ul>
    </div>
  );
}
