"use client";

import confetti from "canvas-confetti";
import {
  ChevronLeft,
  ChevronRight,
  Maximize,
  Minimize,
  X,
} from "lucide-react";
import { animate, AnimatePresence, motion, useReducedMotion } from "motion/react";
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
  | { kind: "final" }
  | { kind: "outro" };

/** Fase de la diapositiva de nominados: presentarlos, eliminar, ganador. */
type Phase = 0 | 1 | 2;

function buildSlides(data: ShowData): Slide[] {
  const slides: Slide[] = [{ kind: "intro" }];
  data.categories.forEach((category, index) => {
    slides.push({ kind: "category", category, index });
    slides.push({ kind: "nominees", category, index });
    slides.push({ kind: "results", category, index });
  });
  if (data.categories.length > 0) slides.push({ kind: "final" });
  slides.push({ kind: "outro" });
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

/** Pseudoaleatorio estable (mismo valor en servidor y cliente). */
function rand(i: number, seed: number) {
  const x = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/* ───────────── Encaje en pantalla ───────────── */

function useElementSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize((s) =>
        s && Math.abs(s.w - width) < 1 && Math.abs(s.h - height) < 1
          ? s
          : { w: width, h: height },
      );
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, size] as const;
}

type SubMode = "none" | "auto" | "always";

/** Medidas de barra y textos según el tamaño de la foto. */
function cardMetrics(size: number, sub: SubMode) {
  const big = size >= 260;
  const mid = size >= 170;
  const barH = big ? 56 : mid ? 46 : 36;
  const barFont = big ? 18 : mid ? 15 : 13;
  const nameFont = big ? 26 : mid ? 20 : 16;
  const subFont = big ? 17 : 14;
  const showSub = sub === "always" || (sub === "auto" && size >= 220);
  const nameLines = mid ? 2 : 1;
  const text =
    barH + 12 + nameFont * 1.1 * nameLines + (showSub ? 6 + subFont * 1.35 * (sub === "always" ? 1 : 2) : 0);
  return { barH, barFont, nameFont, subFont, showSub, nameLines, text };
}

type CardLayout = ReturnType<typeof cardMetrics> & {
  cols: number;
  size: number;
  gapX: number;
  gapY: number;
  scroll: boolean;
};

/**
 * Busca cuántas columnas dan las tarjetas más grandes sin salirse de la
 * pantalla. Así caben hasta los 17 votantes de una vez.
 */
function fitCards(n: number, w: number, h: number, sub: SubMode, maxSize: number): CardLayout {
  const gapX = Math.round(Math.min(32, Math.max(12, w * 0.018)));
  const gapY = Math.round(gapX * 1.15);
  let best = { cols: 1, size: 0 };
  for (let cols = 1; cols <= Math.max(1, n); cols++) {
    const rows = Math.ceil(n / cols);
    const byW = Math.floor((w - gapX * (cols - 1)) / cols);
    let lo = 0;
    let hi = Math.max(0, Math.min(byW, Math.floor(maxSize)));
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      const fits = rows * (mid + cardMetrics(mid, sub).text) + gapY * (rows - 1) <= h;
      if (fits) lo = mid;
      else hi = mid - 1;
    }
    if (lo > best.size) best = { cols, size: lo };
  }
  if (best.size < 96) {
    // Pantalla muy pequeña: columnas fijas y se desplaza.
    const cols = w < 700 ? 2 : 3;
    const size = Math.floor((w - gapX * (cols - 1)) / cols);
    return { cols, size, gapX, gapY, scroll: true, ...cardMetrics(size, sub) };
  }
  return { ...best, gapX, gapY, scroll: false, ...cardMetrics(best.size, sub) };
}

/* ───────────── Presentación ───────────── */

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
          {slide.kind === "intro" && <IntroSlide data={data} reduce={reduce} />}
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
          {slide.kind === "outro" && <OutroSlide data={data} reduce={reduce} />}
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

/** Línea naranja que cruza bajo los títulos. */
function Sweep({ delay, reduce }: { delay: number; reduce: boolean }) {
  return (
    <motion.div
      aria-hidden
      className="mt-[3vmin] h-[3px] w-[min(60vw,760px)] origin-left bg-primary shadow-glow-primary"
      initial={reduce ? { opacity: 0 } : { scaleX: 0 }}
      animate={reduce ? { opacity: 1 } : { scaleX: 1 }}
      transition={{ delay, duration: 1.1, ease: EASE_IN_OUT }}
    />
  );
}

/** Número que cuenta desde cero. */
function CountUp({
  to,
  delay = 0,
  duration = 1.4,
  reduce,
}: {
  to: number;
  delay?: number;
  duration?: number;
  reduce: boolean;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (reduce || to === 0) return;
    const controls = animate(0, to, {
      delay,
      duration,
      ease: EASE_OUT,
      onUpdate: (v) => {
        if (ref.current) ref.current.textContent = String(Math.round(v));
      },
    });
    return () => controls.stop();
  }, [to, delay, duration, reduce]);
  return (
    <span ref={ref} className="tabular">
      {reduce ? to : 0}
    </span>
  );
}

/** Brasas naranjas que suben. */
function Embers({ count, reduce }: { count: number; reduce: boolean }) {
  if (reduce) return null;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {Array.from({ length: count }, (_, i) => {
        const size = 2 + rand(i, 1) * 5;
        return (
          <span
            key={i}
            className="ember"
            style={
              {
                left: `${rand(i, 2) * 100}%`,
                width: size,
                height: size,
                animationDuration: `${7 + rand(i, 3) * 8}s`,
                animationDelay: `${-rand(i, 4) * 15}s`,
                "--drift": `${(rand(i, 5) - 0.5) * 140}px`,
              } as React.CSSProperties
            }
          />
        );
      })}
    </div>
  );
}

/** Muro inclinado con fotos del álbum, de fondo. */
function PhotoWall({ photos, reduce }: { photos: string[]; reduce: boolean }) {
  if (photos.length === 0) return null;
  const tiles = Array.from({ length: 48 }, (_, i) => photos[i % photos.length]);
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className={`photo-wall opacity-50 ${reduce ? "" : "photo-wall-drift"}`}>
        {tiles.map((src, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={i}
            src={src}
            alt=""
            draggable={false}
            decoding="async"
            className="aspect-square w-full rounded-md object-cover"
          />
        ))}
      </div>
      <div className="wall-shade absolute inset-0" />
    </div>
  );
}

function burstFrom(el: HTMLElement | undefined) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  confetti({
    particleCount: 80,
    spread: 90,
    startVelocity: 40,
    origin: {
      x: (r.left + r.width / 2) / window.innerWidth,
      y: (r.top + r.height / 3) / window.innerHeight,
    },
    colors: CONFETTI,
    zIndex: 45,
    scalar: 0.9,
    disableForReducedMotion: true,
  });
}

/* ───────────── Diapositivas ───────────── */

function IntroSlide({ data, reduce }: { data: ShowData; reduce: boolean }) {
  const count = data.categories.length;
  const votes = data.categories.reduce((sum, c) => sum + c.totalVotes, 0);
  const stats = [
    { value: count, label: count === 1 ? "Premio" : "Premios" },
    { value: data.voterCount, label: data.voterCount === 1 ? "Votante" : "Votantes" },
    { value: votes, label: votes === 1 ? "Voto" : "Votos" },
  ];

  return (
    <div className="stage-warm relative h-full overflow-hidden">
      <PhotoWall photos={data.photos} reduce={reduce} />
      <Embers count={28} reduce={reduce} />
      <div className="relative flex h-full flex-col justify-between overflow-y-auto p-[6vmin]">
        <motion.div
          initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.8, ease: EASE_OUT }}
          className="origin-top-left"
        >
          <BrandMark size={64} tone="primary" />
        </motion.div>
        <div>
          <FadeIn reduce={reduce}>
            <Kicker>Empieza la gala</Kicker>
          </FadeIn>
          <h1 className="title-serif mt-[2vmin] text-[clamp(64px,12vw,220px)] leading-[0.98] text-fg">
            <MaskedWords text={data.eventName} delay={0.15} reduce={reduce} />
          </h1>
          <Sweep delay={0.85} reduce={reduce} />
          {count > 0 ? (
            <div className="mt-[4vmin] flex flex-wrap gap-x-[7vmin] gap-y-5">
              {stats.map((s, i) => (
                <FadeIn key={s.label} delay={1.15 + i * 0.15} reduce={reduce}>
                  <p className="font-serif text-[clamp(48px,6.5vw,120px)] leading-none text-primary">
                    <CountUp to={s.value} delay={1.2 + i * 0.15} reduce={reduce} />
                  </p>
                  <p className="mt-2 text-[clamp(14px,1.4vw,22px)] font-extrabold tracking-[0.06em] text-fg uppercase">
                    {s.label}
                  </p>
                </FadeIn>
              ))}
            </div>
          ) : (
            <FadeIn delay={1} reduce={reduce}>
              <p className="mt-[4vmin] text-[clamp(18px,2vw,30px)] text-fg">
                Todavía no hay categorías que presentar.
              </p>
            </FadeIn>
          )}
        </div>
        <FadeIn delay={2} reduce={reduce}>
          <p className="text-[15px] font-bold tracking-[0.06em] text-fg-mute uppercase">
            Avanza con la flecha derecha, la barra espaciadora o un clic
          </p>
        </FadeIn>
      </div>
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
    <div className="relative h-full overflow-hidden">
      {/* Número del premio, enorme y en contorno */}
      <motion.span
        aria-hidden
        className="pointer-events-none absolute -right-[3vw] -bottom-[10vh] font-serif text-[clamp(220px,52vh,620px)] leading-none text-transparent [-webkit-text-stroke:2px_rgb(99_157_167/0.3)]"
        initial={reduce ? { opacity: 0 } : { opacity: 0, x: 90 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 1.6, ease: EASE_OUT }}
      >
        {String(index + 1).padStart(2, "0")}
      </motion.span>

      <div
        className={`relative grid h-full items-center gap-[6vmin] overflow-y-auto p-[6vmin] ${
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
          <Sweep delay={0.55} reduce={reduce} />
          {c.description && (
            <FadeIn delay={0.75} reduce={reduce}>
              <p className="mt-[3vmin] max-w-[44ch] text-[clamp(18px,1.9vw,30px)] leading-snug whitespace-pre-line text-fg">
                {c.description}
              </p>
            </FadeIn>
          )}
          <FadeIn delay={1} reduce={reduce}>
            <p className="mt-[3vmin] text-[clamp(14px,1.3vw,20px)] font-extrabold tracking-[0.06em] text-fg-mute uppercase">
              {plural(c.nominees.length, "nominado", "nominados")}
            </p>
          </FadeIn>
        </div>
        {c.image && (
          <motion.div
            className="hidden lg:block"
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.25, duration: 0.9, ease: EASE_OUT }}
          >
            <div className="award-media kenburns mx-auto size-[min(70vh,38vw)] rounded-md shadow-glow">
              <AwardImage src={c.image} name={c.title} eager />
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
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
  const [boxRef, box] = useElementSize<HTMLDivElement>();

  useEffect(() => {
    if (phase !== 1) return;
    const timers: number[] = [];
    // Rápido al principio; los dos últimos se hacen esperar.
    const quick = Math.max(300, Math.min(900, 5200 / Math.max(1, losers.length)));
    let t = 900;
    losers.forEach((_, k) => {
      const fromEnd = losers.length - k;
      if (k > 0) t += fromEnd === 1 ? 2000 : fromEnd === 2 ? 1300 : quick;
      timers.push(window.setTimeout(() => setGone(k + 1), t));
    });
    if (losers.length === 0) t = 400;
    if (winners.length > 0) {
      timers.push(
        window.setTimeout(() => {
          setCrowned(true);
          if (!reduce) burstFrom(cardRefs.current.get(winners[0].id));
        }, t + 900),
      );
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
        t + (winners.length > 0 ? 3200 : 700),
      ),
    );
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [phase, losers, winners, onRevealEnd, reduce]);

  const removedCount = phase === 2 ? losers.length : phase === 1 ? gone : 0;
  const removed = new Set(losers.slice(0, removedCount));
  const remaining = c.nominees.length - removed.size;
  const isCrowned = crowned || phase === 2;
  const deserted = winners.length === 0 && phase >= 1;
  const finalists =
    phase === 1 && !isCrowned && losers.length > 0 && remaining === winners.length + 1;

  let heading = "Y el premio es para…";
  if (phase === 0) heading = "Los nominados";
  else if (deserted) heading = "Sin votos";
  else if (isCrowned) heading = winners.length > 1 ? "¡Empate!" : "¡Tenemos ganador!";
  else if (finalists) heading = remaining === 2 ? "Mano a mano" : "Los finalistas";

  const showCounter = phase === 1 && !isCrowned && !deserted && losers.length > 0;
  const layout = box
    ? fitCards(c.nominees.length, box.w, box.h, "auto", Math.min(440, box.h * 0.62))
    : null;

  return (
    <div className="relative flex h-full flex-col p-[5vmin] pb-[10vmin]">
      <motion.div
        aria-hidden
        className="vignette pointer-events-none absolute inset-0"
        initial={false}
        animate={{ opacity: phase >= 1 ? 1 : 0 }}
        transition={{ duration: 1.6, ease: "easeInOut" }}
      />

      <div className="relative flex items-end justify-between gap-6">
        <div className="min-w-0">
          <Kicker>{c.title}</Kicker>
          <div className="mt-[1vmin] h-[clamp(40px,7.5vh,84px)]">
            <AnimatePresence mode="wait" initial={false}>
              <motion.h2
                key={heading}
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, y: -12 }}
                transition={{ duration: 0.3, ease: EASE_OUT }}
                className="title-serif truncate text-[clamp(32px,4.6vw,75px)] leading-[1.05]"
              >
                {heading}
              </motion.h2>
            </AnimatePresence>
          </div>
        </div>
        {showCounter && (
          <div className="shrink-0 text-right" aria-live="polite">
            <p className="text-[clamp(13px,1.2vw,18px)] font-extrabold tracking-[0.06em] text-fg-mute uppercase">
              Quedan
            </p>
            <p className="relative h-[clamp(44px,5.2vw,88px)] overflow-hidden font-serif text-[clamp(44px,5.2vw,88px)] leading-none text-primary tabular">
              <AnimatePresence initial={false} mode="popLayout">
                <motion.span
                  key={remaining}
                  className="block"
                  initial={reduce ? { opacity: 0 } : { y: "100%" }}
                  animate={reduce ? { opacity: 1 } : { y: "0%" }}
                  exit={reduce ? { opacity: 0 } : { y: "-100%" }}
                  transition={{ duration: 0.25, ease: EASE_OUT }}
                >
                  {remaining}
                </motion.span>
              </AnimatePresence>
            </p>
          </div>
        )}
      </div>

      <div
        ref={boxRef}
        className="relative mt-[2vmin] min-h-0 flex-1 p-5"
        style={{ overflowY: layout?.scroll ? "auto" : "visible" }}
      >
        {layout && (
          <ul
            className={`grid justify-center ${layout.scroll ? "" : "h-full content-center"}`}
            style={{
              gridTemplateColumns: `repeat(${layout.cols}, ${layout.size}px)`,
              columnGap: layout.gapX,
              rowGap: layout.gapY,
            }}
          >
            {c.nominees.map((n, i) => {
              const won = isCrowned && winners.includes(n);
              const out = removed.has(n.id) || deserted;
              const state = won ? "winner" : out ? "out" : finalists ? "finalist" : "idle";
              const label = won
                ? "Ganador"
                : out
                  ? deserted
                    ? "Sin votos"
                    : "Fuera"
                  : finalists
                    ? "Finalista"
                    : "Nominado";
              return (
                <motion.li
                  key={n.id}
                  ref={(el) => {
                    if (el) cardRefs.current.set(n.id, el);
                    else cardRefs.current.delete(n.id);
                  }}
                  className="award-card"
                  data-state={state}
                  style={{ width: layout.size }}
                  initial={reduce ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{
                    delay: 0.15 + i * Math.min(0.07, 0.9 / c.nominees.length),
                    duration: 0.55,
                    ease: EASE_OUT,
                  }}
                >
                  <div className="award-frame" style={SLOW_FRAME}>
                    <div className="award-media">
                      <AwardImage src={n.image} name={n.name} eager />
                    </div>
                    <div
                      className="award-bar"
                      style={{ minHeight: layout.barH, fontSize: layout.barFont }}
                    >
                      {label}
                    </div>
                  </div>
                  <p
                    className={`award-title ${layout.nameLines === 2 ? "line-clamp-2" : "truncate"}`}
                    style={{ fontSize: layout.nameFont, marginTop: 10 }}
                  >
                    {n.name}
                  </p>
                  {layout.showSub && n.achievement && (
                    <p
                      className="award-sub line-clamp-2"
                      style={{ fontSize: layout.subFont }}
                    >
                      {n.achievement}
                    </p>
                  )}
                </motion.li>
              );
            })}
          </ul>
        )}
      </div>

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
        startVelocity: 64,
        origin: { x, y: 0.95 },
        colors: CONFETTI,
        zIndex: 45,
        disableForReducedMotion: true,
      });
    let frame = 0;
    let rainUntil = 0;
    const rain = () => {
      if (performance.now() > rainUntil) return;
      confetti({
        particleCount: 2,
        startVelocity: 0,
        ticks: 320,
        gravity: 0.55,
        drift: Math.random() - 0.5,
        origin: { x: Math.random(), y: -0.05 },
        colors: CONFETTI,
        scalar: 1.1,
        zIndex: 45,
        disableForReducedMotion: true,
      });
      frame = requestAnimationFrame(rain);
    };
    const timers = [
      window.setTimeout(() => {
        burst(0.08, 60, 120);
        burst(0.92, 120, 120);
      }, 550),
      window.setTimeout(() => {
        burst(0.25, 75, 70);
        burst(0.75, 105, 70);
      }, 1150),
      window.setTimeout(() => {
        rainUntil = performance.now() + 3200;
        rain();
      }, 1500),
    ];
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      cancelAnimationFrame(frame);
    };
  }, [reduce, winners.length]);

  if (winners.length === 0) {
    return (
      <div className="stage-night absolute inset-0 z-10 grid place-items-center p-[6vmin] text-center">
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
      className="stage-warm absolute inset-0 z-10 overflow-hidden"
      initial={reduce ? { opacity: 0 } : { clipPath: `circle(0% at ${at})` }}
      animate={reduce ? { opacity: 1 } : { clipPath: `circle(150% at ${at})` }}
      transition={{ duration: reduce ? 0.4 : 1, ease: EASE_IN_OUT }}
    >
      {!reduce && (
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="light-rays top-1/2 left-1/2 lg:left-[30%]" />
        </div>
      )}
      <Embers count={32} reduce={reduce} />
      <div className="relative grid h-full items-center gap-[6vmin] overflow-y-auto p-[6vmin] pb-[12vmin] lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="relative flex items-start justify-center gap-[2.5vmin] pt-6">
          {winners.slice(0, 3).map((w, i) => (
            <motion.div
              key={w.id}
              className="award-card w-full max-w-[min(56vh,100%)]"
              data-state="winner"
              initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.9, y: 30 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ delay: 0.4 + i * 0.1, duration: 0.9, ease: EASE_OUT }}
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
          <Sweep delay={1} reduce={reduce} />
          {!tie && single.achievement && (
            <FadeIn delay={1.2} reduce={reduce}>
              <p className="mt-[3vmin] max-w-[40ch] text-[clamp(18px,1.9vw,30px)] leading-snug whitespace-pre-line text-fg">
                {single.achievement}
              </p>
            </FadeIn>
          )}
          <FadeIn delay={1.4} reduce={reduce}>
            <p className="chip mt-[3vmin] min-h-11 bg-primary px-4 text-[16px] text-on-primary tabular">
              <CountUp to={single.votes} delay={1.5} duration={1} reduce={reduce} />
              {single.votes === 1 ? " voto" : " votos"} de {c.totalVotes}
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
  const [boxRef, box] = useElementSize<HTMLDivElement>();

  // Con muchos nominados, dos columnas; la altura de fila se ajusta a la pantalla.
  const n = ranked.length;
  const cols = box && n > 8 && box.w >= 900 ? 2 : 1;
  const perCol = Math.ceil(n / cols);
  const fitRow = box ? box.h / (perCol * 1.22) : 60;
  const rowH = Math.round(Math.max(36, Math.min(84, fitRow)));
  const scroll = fitRow < 36;
  const gapY = Math.round(rowH * 0.22);

  return (
    <div className="flex h-full flex-col p-[6vmin] pb-[11vmin]">
      <FadeIn reduce={reduce}>
        <Kicker>{c.title}</Kicker>
        <h2 className="title-serif mt-[1.5vmin] text-[clamp(36px,5vw,75px)] leading-[1.05]">
          Así votasteis
        </h2>
        <p className="mt-2 text-[clamp(16px,1.5vw,24px)] text-fg-mute">
          {plural(c.totalVotes, "voto", "votos")} en total
        </p>
      </FadeIn>

      <div
        ref={boxRef}
        className="mt-[4vmin] min-h-0 flex-1"
        style={{ overflowY: scroll ? "auto" : "visible" }}
      >
        {box && (
          <ol
            className={`grid ${scroll ? "" : "h-full content-center"}`}
            style={{
              gridAutoFlow: "column",
              gridTemplateRows: `repeat(${perCol}, ${rowH}px)`,
              gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
              columnGap: "5vmin",
              rowGap: gapY,
              fontSize: rowH * 0.36,
            }}
          >
            {ranked.map((nominee, i) => {
              const winner = top > 0 && nominee.votes === top;
              return (
                <motion.li
                  key={nominee.id}
                  className="grid items-center gap-[0.7em]"
                  style={{
                    gridTemplateColumns: `${Math.round(rowH * 0.9)}px minmax(0, ${cols === 2 ? 8 : 11}em) minmax(0, 1fr) 2.6em`,
                  }}
                  initial={reduce ? { opacity: 0 } : { opacity: 0, x: -16 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.15 + i * 0.06, duration: 0.45, ease: EASE_OUT }}
                >
                  <span
                    className="award-media block rounded-sm"
                    style={{ width: Math.round(rowH * 0.9), height: Math.round(rowH * 0.9) }}
                  >
                    <AwardImage src={nominee.image} name={nominee.name} eager />
                  </span>
                  <span
                    className={`truncate font-extrabold uppercase ${
                      winner ? "text-primary" : "text-fg"
                    }`}
                  >
                    {nominee.name}
                  </span>
                  <span
                    className="overflow-hidden rounded-xs bg-slate"
                    style={{ height: Math.max(10, Math.round(rowH * 0.3)) }}
                  >
                    <motion.span
                      className={`block h-full origin-left ${
                        winner ? "bg-primary shadow-glow-primary" : "bg-teal"
                      }`}
                      initial={reduce ? { opacity: 0, scaleX: nominee.votes / max } : { scaleX: 0 }}
                      animate={{ opacity: 1, scaleX: nominee.votes / max }}
                      transition={{ delay: 0.3 + i * 0.06, duration: 1.1, ease: EASE_OUT }}
                    />
                  </span>
                  <span
                    className={`text-right font-serif leading-none ${
                      winner ? "text-primary" : "text-fg"
                    }`}
                    style={{ fontSize: rowH * 0.62 }}
                  >
                    <CountUp to={nominee.votes} delay={0.3 + i * 0.06} duration={1.1} reduce={reduce} />
                  </span>
                </motion.li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
}

function FinalSlide({ data, reduce }: { data: ShowData; reduce: boolean }) {
  const [boxRef, box] = useElementSize<HTMLDivElement>();
  const n = data.categories.length;
  const layout = box ? fitCards(n, box.w, box.h, "always", Math.min(380, box.h * 0.6)) : null;

  return (
    <div className="flex h-full flex-col p-[5vmin] pb-[10vmin]">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
        <h2 className="title-serif text-[clamp(44px,6.5vw,120px)] leading-[0.98]">
          <MaskedWords text="Palmarés" reduce={reduce} />
        </h2>
        <FadeIn delay={0.3} reduce={reduce}>
          <p className="text-[clamp(16px,1.7vw,26px)] text-fg-mute">
            {data.eventName}. Gracias por votar.
          </p>
        </FadeIn>
      </div>

      <div
        ref={boxRef}
        className="relative mt-[3vmin] min-h-0 flex-1 p-5"
        style={{ overflowY: layout?.scroll ? "auto" : "visible" }}
      >
        {layout && (
          <ul
            className={`grid justify-center ${layout.scroll ? "" : "h-full content-center"}`}
            style={{
              gridTemplateColumns: `repeat(${layout.cols}, ${layout.size}px)`,
              columnGap: layout.gapX,
              rowGap: layout.gapY,
            }}
          >
            {data.categories.map((c, i) => {
              const winners = winnersOf(c);
              return (
                <motion.li
                  key={c.id}
                  className="award-card"
                  data-state={winners.length ? "picked" : "closed"}
                  style={{ width: layout.size }}
                  initial={reduce ? { opacity: 0 } : { opacity: 0, y: 30, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ delay: 0.45 + i * 0.12, duration: 0.7, ease: EASE_OUT }}
                >
                  <div className="award-frame">
                    <div className="award-media">
                      <AwardImage
                        src={winners[0]?.image ?? null}
                        name={winners[0]?.name ?? c.title}
                        eager
                      />
                    </div>
                    <div
                      className="award-bar"
                      style={{ minHeight: layout.barH, fontSize: layout.barFont }}
                    >
                      {winners.length ? "Ganador" : "Desierto"}
                    </div>
                  </div>
                  <p
                    className={`award-title ${layout.nameLines === 2 ? "line-clamp-2" : "truncate"}`}
                    style={{ fontSize: layout.nameFont, marginTop: 10 }}
                  >
                    {winners.length ? joinNames(winners.map((w) => w.name)) : "Sin votos"}
                  </p>
                  <p className="award-sub truncate" style={{ fontSize: layout.subFont }}>
                    {c.title}
                  </p>
                </motion.li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

function OutroSlide({ data, reduce }: { data: ShowData; reduce: boolean }) {
  // Fuegos artificiales de despedida durante unos segundos.
  useEffect(() => {
    if (reduce) return;
    let shots = 0;
    const id = window.setInterval(() => {
      shots += 1;
      confetti({
        particleCount: 90,
        spread: 360,
        startVelocity: 32,
        ticks: 110,
        gravity: 0.9,
        scalar: 0.9,
        origin: { x: 0.12 + Math.random() * 0.76, y: 0.12 + Math.random() * 0.38 },
        colors: CONFETTI,
        zIndex: 45,
        disableForReducedMotion: true,
      });
      if (shots >= 9) window.clearInterval(id);
    }, 900);
    return () => window.clearInterval(id);
  }, [reduce]);

  return (
    <div className="stage-warm relative h-full overflow-hidden">
      <PhotoWall photos={data.photos} reduce={reduce} />
      <Embers count={36} reduce={reduce} />
      <div className="relative grid h-full place-items-center overflow-y-auto p-[6vmin] text-center">
        <div className="flex flex-col items-center">
          <motion.div
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.6, rotate: -8 }}
            animate={{ opacity: 1, scale: 1, rotate: 0 }}
            transition={{ duration: 0.9, ease: EASE_OUT }}
          >
            <BrandMark size={88} tone="primary" />
          </motion.div>
          <FadeIn delay={0.2} reduce={reduce} className="mt-[3vmin]">
            <Kicker>Fin de la gala</Kicker>
          </FadeIn>
          <h2 className="title-serif mt-[2vmin] max-w-[14ch] text-[clamp(52px,9vw,170px)] leading-[0.98]">
            <MaskedWords text="Hasta el año que viene" delay={0.35} reduce={reduce} />
          </h2>
          <FadeIn delay={1.2} reduce={reduce}>
            <p className="mt-[3vmin] text-[clamp(18px,2vw,30px)] text-fg">
              Gracias por votar en {data.eventName}.
            </p>
          </FadeIn>
        </div>
      </div>
    </div>
  );
}
