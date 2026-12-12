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
import { BrandMark } from "@/components/brand-mark";
import { initials } from "@/lib/format";
import type { ShowCategory, ShowData, ShowNominee } from "@/lib/types";

// Curvas fuertes (skill de animación): salida rápida, nada de ease-in.
const EASE_OUT = [0.23, 1, 0.32, 1] as const;
const EASE_IN_OUT = [0.77, 0, 0.175, 1] as const;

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
      className={`fixed inset-0 z-50 overflow-hidden bg-canvas text-ink select-none ${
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
      <div className="absolute inset-x-0 bottom-0 z-40 h-1 bg-ink/10">
        <div
          className="h-full origin-left bg-ink transition-transform duration-500 ease-out"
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
            <span className="chip bg-ink text-canvas">
              Ejemplo con datos inventados
            </span>
          )}
          {preview && !demo && (
            <span className="chip bg-ink text-canvas">
              Vista previa: los votantes aún no la ven
            </span>
          )}
        </div>
        <div
          className="flex items-center gap-0.5 rounded-full bg-canvas/90 p-1 text-ink shadow-[0_0_0_1px_rgb(0_0_0/0.06)] backdrop-blur-md"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={() => go(-1)}
            disabled={index === 0}
            aria-label="Anterior"
          >
            <ChevronLeft size={20} aria-hidden />
          </button>
          <span className="tabular min-w-14 text-center text-[13px] font-semibold">
            {index + 1} / {slides.length}
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={() => go(1)}
            disabled={index === slides.length - 1}
            aria-label="Siguiente"
          >
            <ChevronRight size={20} aria-hidden />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={toggleFullscreen}
            aria-label={fullscreen ? "Salir de pantalla completa" : "Pantalla completa"}
            title="Pantalla completa (F)"
          >
            {fullscreen ? <Minimize size={18} aria-hidden /> : <Maximize size={18} aria-hidden />}
          </button>
          <Link
            href={exitHref}
            className="btn btn-ghost btn-icon"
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

function Photo({
  src,
  name,
  className = "",
  tone = "light",
}: {
  src: string | null;
  name: string;
  className?: string;
  tone?: "light" | "red";
}) {
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt=""
        draggable={false}
        className={`size-full object-cover object-[50%_30%] ${className}`}
      />
    );
  }
  return (
    <span
      className={`grid size-full place-items-center font-condensed text-[clamp(40px,6vw,120px)] font-extrabold ${
        tone === "red" ? "bg-primary-pressed text-on-dark-mute" : "bg-surface-card text-stone"
      } ${className}`}
    >
      {initials(name)}
    </span>
  );
}

/* ───────────── Diapositivas ───────────── */

function IntroSlide({ data, reduce }: { data: ShowData; reduce: boolean }) {
  const count = data.categories.length;
  return (
    <div className="flex h-full flex-col justify-between bg-primary p-[6vmin] text-on-primary">
      <BrandMark inverted />
      <div>
        <h1 className="font-condensed text-[clamp(72px,15vw,280px)] leading-[0.84] font-extrabold tracking-[-0.035em] text-on-primary">
          <MaskedWords text={data.eventName} delay={0.15} reduce={reduce} />
        </h1>
        <FadeIn delay={0.8} reduce={reduce}>
          <p className="mt-[3vmin] max-w-[40ch] text-[clamp(18px,2vw,30px)] leading-snug text-on-dark-mute">
            {count > 0
              ? `Esta noche entregamos ${plural(count, "premio", "premios")}. Han votado ${plural(data.voterCount, "persona", "personas")}.`
              : "Todavía no hay categorías que presentar."}
          </p>
        </FadeIn>
      </div>
      <FadeIn delay={1.4} reduce={reduce}>
        <p className="text-[15px] font-semibold text-on-dark-mute">
          Avanza con la flecha derecha, la barra espaciadora o un clic.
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
      className={`grid h-full items-center gap-[6vmin] overflow-y-auto bg-canvas p-[6vmin] ${
        c.image ? "lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]" : ""
      }`}
    >
      <div>
        <FadeIn reduce={reduce}>
          <p className="text-[clamp(16px,1.6vw,24px)] font-semibold text-mute">
            Premio {index + 1} de {total}
          </p>
        </FadeIn>
        <h2 className="mt-[1.5vmin] font-condensed text-[clamp(56px,9vw,180px)] leading-[0.86] font-extrabold tracking-[-0.03em]">
          <MaskedWords text={c.title} delay={0.1} reduce={reduce} />
        </h2>
        {c.description && (
          <FadeIn delay={0.55} reduce={reduce}>
            <p className="mt-[3vmin] max-w-[44ch] text-[clamp(18px,1.9vw,30px)] leading-snug whitespace-pre-line">
              {c.description}
            </p>
          </FadeIn>
        )}
      </div>
      {c.image && (
        <motion.div
          className="hidden h-[78vh] overflow-hidden rounded-lg lg:block"
          initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.25, duration: 0.8, ease: EASE_OUT }}
        >
          <Photo src={c.image} name={c.title} />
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
  // Salen primero los menos votados. Los ganadores nunca salen.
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
    timers.push(
      window.setTimeout(() => {
        // El barrido rojo nace en la foto del ganador.
        const el = winners[0] && cardRefs.current.get(winners[0].id);
        if (el) {
          const r = el.getBoundingClientRect();
          setOrigin({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
        }
        onRevealEnd();
      }, start + step * losers.length + 600),
    );
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [phase, losers, winners, onRevealEnd]);

  const removed = new Set(losers.slice(0, phase === 2 ? losers.length : phase === 1 ? gone : 0));
  const visible = c.nominees.filter((n) => !removed.has(n.id));
  const cols = columnsFor(c.nominees.length);
  const rows = Math.ceil(c.nominees.length / cols);

  const heading =
    phase === 0 ? `Nominados a ${c.title}` : "Y el premio es para…";

  return (
    <div className="relative flex h-full flex-col overflow-y-auto bg-canvas p-[6vmin] pb-[10vmin]">
      <div className="h-[clamp(44px,7vh,90px)]">
        <AnimatePresence mode="wait" initial={false}>
          <motion.h2
            key={heading}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -12 }}
            transition={{ duration: 0.3, ease: EASE_OUT }}
            className="font-condensed text-[clamp(32px,4.6vw,76px)] leading-[0.95] font-extrabold tracking-[-0.025em]"
          >
            {heading}
          </motion.h2>
        </AnimatePresence>
      </div>

      <ul
        className="mt-[4vmin] grid grid-cols-2 gap-x-[2vmin] gap-y-[3vmin] lg:grid-cols-[repeat(var(--cols),minmax(0,1fr))]"
        style={{ "--cols": cols } as React.CSSProperties}
      >
        <AnimatePresence mode="popLayout">
          {visible.map((n, i) => (
            <motion.li
              key={n.id}
              ref={(el) => {
                if (el) cardRefs.current.set(n.id, el);
                else cardRefs.current.delete(n.id);
              }}
              layout={!reduce}
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={
                reduce
                  ? { opacity: 0, transition: { duration: 0.3 } }
                  : { opacity: 0, scale: 0.9, y: 28, transition: { duration: 0.4, ease: EASE_OUT } }
              }
              transition={{
                default: { delay: phase === 0 ? 0.15 + i * 0.07 : 0, duration: 0.55, ease: EASE_OUT },
                layout: { type: "spring", duration: 0.6, bounce: 0.15 },
              }}
            >
              <div
                className="overflow-hidden rounded-md bg-surface-card"
                style={{
                  height: `max(160px, calc((100dvh - 34vmin - 90px) / ${rows} - 84px))`,
                }}
              >
                <Photo src={n.image} name={n.name} />
              </div>
              <p className="mt-3 text-[clamp(18px,1.7vw,28px)] leading-tight font-semibold text-ink">
                {n.name}
              </p>
              {n.achievement && (
                <p className="mt-1 line-clamp-2 text-[clamp(13px,1.05vw,17px)] leading-snug text-mute">
                  {n.achievement}
                </p>
              )}
            </motion.li>
          ))}
        </AnimatePresence>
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
    const colors = ["#ffffff", "#262622", "#c7f0da", "#e5e5e0"];
    const burst = (x: number, angle: number, count: number) =>
      confetti({
        particleCount: count,
        angle,
        spread: 70,
        startVelocity: 62,
        origin: { x, y: 0.95 },
        colors,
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
      <div className="absolute inset-0 grid place-items-center bg-canvas p-[6vmin] text-center">
        <div>
          <h2 className="font-condensed text-[clamp(48px,7vw,120px)] leading-[0.9] font-extrabold tracking-[-0.03em]">
            Nadie votó en esta categoría
          </h2>
          <p className="mt-4 text-[clamp(18px,1.8vw,28px)] text-mute">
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
      className="absolute inset-0 z-10 overflow-y-auto bg-primary text-on-primary"
      initial={reduce ? { opacity: 0 } : { clipPath: `circle(0% at ${at})` }}
      animate={reduce ? { opacity: 1 } : { clipPath: `circle(150% at ${at})` }}
      transition={{ duration: reduce ? 0.4 : 0.95, ease: EASE_IN_OUT }}
    >
      <div className="grid min-h-full items-center gap-[5vmin] p-[6vmin] pb-[12vmin] lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        <div className="flex gap-[2vmin]">
          {winners.slice(0, 3).map((w, i) => (
            <motion.div
              key={w.id}
              className="aspect-[4/5] max-h-[74vh] flex-1 overflow-hidden rounded-lg"
              initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: 24 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ delay: 0.4 + i * 0.1, duration: 0.8, ease: EASE_OUT }}
            >
              <Photo src={w.image} name={w.name} tone="red" />
            </motion.div>
          ))}
        </div>
        <div>
          <FadeIn delay={0.5} reduce={reduce}>
            <p className="text-[clamp(16px,1.7vw,26px)] font-semibold text-on-dark-mute">
              {tie ? `Empate en ${c.title}` : `Se lleva ${c.title}`}
            </p>
          </FadeIn>
          <h2 className="mt-[1.5vmin] font-condensed text-[clamp(56px,9.5vw,190px)] leading-[0.86] font-extrabold tracking-[-0.03em] text-on-primary">
            <MaskedWords
              text={joinNames(winners.map((w) => w.name))}
              delay={0.6}
              reduce={reduce}
            />
          </h2>
          {!tie && single.achievement && (
            <FadeIn delay={1.1} reduce={reduce}>
              <p className="mt-[3vmin] max-w-[40ch] text-[clamp(18px,1.9vw,30px)] leading-snug whitespace-pre-line text-on-primary">
                {single.achievement}
              </p>
            </FadeIn>
          )}
          <FadeIn delay={1.3} reduce={reduce}>
            <p className="chip mt-[3vmin] min-h-10 bg-canvas px-4 text-[15px] text-primary tabular">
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
    <div className="flex h-full flex-col overflow-y-auto bg-canvas p-[6vmin] pb-[10vmin]">
      <FadeIn reduce={reduce}>
        <h2 className="font-condensed text-[clamp(36px,5vw,84px)] leading-[0.95] font-extrabold tracking-[-0.025em]">
          Así votasteis en {c.title}
        </h2>
        <p className="mt-2 text-[clamp(16px,1.5vw,24px)] text-mute">
          {plural(c.totalVotes, "voto", "votos")} en total
        </p>
      </FadeIn>

      <ol className="mt-[5vmin] flex flex-1 flex-col justify-center gap-[clamp(10px,1.8vh,22px)]">
        {ranked.map((n, i) => {
          const winner = top > 0 && n.votes === top;
          return (
            <motion.li
              key={n.id}
              className="grid grid-cols-[auto_minmax(0,clamp(120px,18vw,300px))_minmax(0,1fr)_auto] items-center gap-[2vmin]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.15 + i * 0.08, duration: 0.4 }}
            >
              <span className="block size-[clamp(36px,5vh,60px)] overflow-hidden rounded-full">
                <Photo src={n.image} name={n.name} />
              </span>
              <span className="truncate text-[clamp(16px,1.7vw,28px)] font-semibold text-ink">
                {n.name}
              </span>
              <span className="h-[clamp(12px,2.2vh,26px)] overflow-hidden rounded-full bg-hairline-soft">
                <motion.span
                  className={`block h-full origin-left rounded-full ${
                    winner ? "bg-primary" : "bg-charcoal"
                  }`}
                  initial={reduce ? { opacity: 0, scaleX: n.votes / max } : { scaleX: 0 }}
                  animate={{ opacity: 1, scaleX: n.votes / max }}
                  transition={{ delay: 0.25 + i * 0.08, duration: 0.9, ease: EASE_OUT }}
                />
              </span>
              <span
                className={`tabular min-w-[2ch] text-right font-condensed text-[clamp(22px,2.6vw,44px)] font-extrabold ${
                  winner ? "text-primary" : "text-ink"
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
    <div className="h-full overflow-y-auto bg-canvas p-[6vmin] pb-[12vmin]">
      <h2 className="font-condensed text-[clamp(64px,10vw,200px)] leading-[0.84] font-extrabold tracking-[-0.035em]">
        <MaskedWords text="Palmarés" reduce={reduce} />
      </h2>
      <FadeIn delay={0.3} reduce={reduce}>
        <p className="mt-[2vmin] text-[clamp(18px,1.9vw,30px)] text-mute">
          {data.eventName}. Gracias por votar.
        </p>
      </FadeIn>

      <ul className="mt-[5vmin] grid grid-cols-2 gap-x-[2vmin] gap-y-[4vmin] md:grid-cols-[repeat(auto-fill,minmax(220px,1fr))]">
        {data.categories.map((c, i) => {
          const winners = winnersOf(c);
          return (
            <motion.li
              key={c.id}
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.45 + i * 0.06, duration: 0.6, ease: EASE_OUT }}
            >
              <div className="aspect-square overflow-hidden rounded-md">
                <Photo src={winners[0]?.image ?? null} name={winners[0]?.name ?? "?"} />
              </div>
              <p className="mt-3 text-[clamp(13px,1.1vw,17px)] text-mute">{c.title}</p>
              <p className="text-[clamp(18px,1.6vw,26px)] leading-tight font-semibold text-ink">
                {winners.length ? joinNames(winners.map((w) => w.name)) : "Desierto"}
              </p>
            </motion.li>
          );
        })}
      </ul>
    </div>
  );
}
