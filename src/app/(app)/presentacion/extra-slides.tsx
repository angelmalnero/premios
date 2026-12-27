"use client";

// Diapositivas que no dependen de una categoría: el
// sobre del destape, «El año en un minuto» y los créditos finales.
import { AnimeBanner, Aura, SpeedLines } from "./anime-fx";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { BrandMark } from "@/components/brand-mark";
import { plural } from "@/lib/format";
import type { CreditStats, ShowData, ShowSlide } from "@/lib/types";
import { type Block, creditBlocks, toBlock, type CreditRanking, DEMO_STATS, type QuizBoard } from "./credit-blocks";
import {
  EASE_OUT,
  Embers,
  FadeIn,
  Kicker,
  MaskedWords,
  rand,
  Sweep,
} from "./stage";

/* ───────────── El sobre ───────────── */

/**
 * Sobre dorado del destape: entra, tiembla con el redoble, se abre la
 * solapa y sube la tarjeta. El nombre no se lee aquí: se dice después del
 * apagón, a lo grande.
 */
export function Envelope({
  title,
  tie,
  open,
  reduce,
}: {
  title: string;
  tie: boolean;
  open: boolean;
  reduce: boolean;
}) {
  return (
    <motion.div
      className="absolute inset-0 z-20 grid place-items-center"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35, ease: EASE_OUT }}
    >
      <div aria-hidden className="envelope-dim absolute inset-0" />
      <motion.div
        className="envelope"
        data-open={open || undefined}
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: "55vh", rotate: -6 }}
        animate={reduce ? { opacity: 1 } : { opacity: 1, y: open ? "20%" : "0%", scale: open ? 1.3 : 1, rotate: 0 }}
        transition={{ duration: open ? 1.8 : 0.75, ease: EASE_OUT }}
      >
        <div className="envelope-body">
          <div className="envelope-back" />
          <div aria-hidden className="envelope-light" />
          <div className="envelope-card" aria-live="assertive">
            {open && (
              <p className="envelope-card-name">{tie ? "Hay empate entre…" : "Y el premio es para…"}</p>
            )}
          </div>
          <div className="envelope-front">
            <span className="envelope-title">{title}</span>
          </div>
          <div className="envelope-flap" />
          <span className="envelope-seal">
            <BrandMark size={26} tone="dark" />
          </span>
        </div>
      </motion.div>
    </motion.div>
  );
}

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

/* ───────────── Créditos ───────────── */

let creditsRequest: Promise<CreditStats | null> | null = null;

/** Pide las cifras de la noche una vez (se adelanta antes de llegar a los créditos). */
export function prefetchCredits() {
  creditsRequest ??= fetch("/api/gala/credits", { cache: "no-store" })
    .then((r) => (r.ok ? (r.json() as Promise<CreditStats>) : null))
    .catch(() => null);
  return creditsRequest;
}

/**
 * Créditos como al final de una película: ganadores con su foto y la mejor
 * frase, las cifras más locas de la noche y las tomas falsas del álbum.
 */
export function CreditsSlide({
  data,
  reduce,
  demo,
  labels,
  ranking,
  quizBoard,
}: {
  data: ShowData;
  reduce: boolean;
  demo: boolean;
  labels: Map<string, string>;
  ranking: CreditRanking;
  quizBoard: QuizBoard;
}) {
  // undefined: aún llegando las cifras (como mucho 2,5 s; luego sale sin ellas).
  const [stats, setStats] = useState<CreditStats | null | undefined>(demo ? DEMO_STATS : undefined);
  useEffect(() => {
    if (demo) return;
    let done = false;
    const timer = window.setTimeout(() => {
      if (!done) setStats((s) => (s === undefined ? null : s));
    }, 2500);
    void prefetchCredits().then((result) => {
      done = true;
      setStats(result);
    });
    return () => window.clearTimeout(timer);
  }, [demo]);

  const ready = stats !== undefined;
  const blocks = ready ? creditBlocks(data, stats, labels, ranking, quizBoard) : [];
  const after: Block[] = data.credits.blocks.filter((b) => b.place === "after").map(toBlock);
  const viewRef = useRef<HTMLDivElement>(null);
  const rollRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ view: number; roll: number } | null>(null);

  useEffect(() => {
    const view = viewRef.current;
    const roll = rollRef.current;
    if (!view || !roll || !ready) return;
    const measure = () => {
      const next = { view: view.clientHeight, roll: roll.scrollHeight };
      setSize((s) => (s && s.view === next.view && s.roll === next.roll ? s : next));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(view);
    observer.observe(roll);
    return () => observer.disconnect();
  }, [ready]);

  // Una pantalla cada 9 segundos; termina con el «Gracias» en el centro.
  const from = size ? size.view : 0;
  const to = size ? -(size.roll - size.view * 0.6) : 0;
  const seconds = size ? Math.max(12, ((from - to) / size.view) * 9) : 0;
  const left = data.photos.filter((_, i) => i % 2 === 0);
  const right = data.photos.filter((_, i) => i % 2 === 1);

  return (
    <div className="relative h-full overflow-hidden bg-[radial-gradient(ellipse_at_50%_110%,#2a1406,#05080a_60%)]">
      {/* Fondo de energía: líneas de velocidad suaves, aura abajo y chispas. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-40">
        <SpeedLines still={reduce} />
      </div>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-[45%] opacity-70">
        <Aura tone="gold" still={reduce} />
      </div>
      <Embers count={30} reduce={reduce} />
      {!reduce && left.length > 0 && (
        <>
          <PhotoColumn photos={left} side="left" />
          <PhotoColumn photos={right.length ? right : left} side="right" />
        </>
      )}
      <div ref={viewRef} className={`absolute inset-0 ${reduce ? "overflow-y-auto" : ""}`}>
        {ready && (
          <motion.div
            ref={rollRef}
            className="mx-auto max-w-[min(70ch,62vw)] px-6 text-center"
            initial={false}
            animate={reduce || !size ? { y: reduce ? 0 : from } : { y: [from, to] }}
            transition={reduce || !size ? { duration: 0 } : { duration: seconds, ease: "linear" }}
          >
            <div className="py-[8vh]">
              <BrandMark size={64} tone="primary" />
              <h2 className="anime-title mt-[3vmin] text-[clamp(52px,7.6vw,140px)]">{data.eventName}</h2>
              <p className="mt-[3vmin] text-[clamp(14px,1.5vw,24px)]">
                <AnimeBanner tone="blue">Fin de la saga</AnimeBanner>
              </p>
            </div>
            {blocks.map((b, i) => (
              <section key={i} className="py-[5vh]">
                {b.role && (
                  <p className="text-[clamp(14px,1.4vw,22px)]">
                    <AnimeBanner tone={i % 2 ? "blue" : "gold"}>{b.role}</AnimeBanner>
                  </p>
                )}
                {(b.kind === "sponsors" || b.kind === "joke" || (b.kind === "lines" && b.lines.some(isPair))) && (
                  <CustomBlock block={b} />
                )}
                {b.kind === "lines" && !b.lines.some(isPair) && (
                  <ul
                    className={`mt-[2vmin] gap-x-[5vmin] gap-y-[1vmin] font-serif text-[clamp(24px,2.8vw,48px)] leading-tight text-fg ${
                      b.wide ? "columns-2" : ""
                    }`}
                  >
                    {b.lines.map((line, i) => (
                      <li key={i} className="break-inside-avoid py-[0.4vmin]">
                        {line}
                      </li>
                    ))}
                  </ul>
                )}
                {b.kind === "winners" && (
                  <ul className="mt-[4vmin] space-y-[6vh] text-left">
                    {b.rows.map((w, i) => (
                      <li key={i} className={`flex items-center gap-[4vmin] ${i % 2 ? "flex-row-reverse text-right" : ""}`}>
                        {w.image && (
                          <motion.div
                            className="anime-frame shrink-0"
                            initial={reduce ? false : { opacity: 0, scale: 1.6, rotate: i % 2 ? 8 : -8 }}
                            whileInView={{ opacity: 1, scale: 1, rotate: i % 2 ? 2 : -2 }}
                            viewport={{ once: true, amount: 0.5 }}
                            transition={{ duration: 0.35, ease: [0.2, 0, 0, 1.25] }}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={w.image}
                              alt=""
                              decoding="async"
                              className="block aspect-[4/5] w-[min(18vw,26vh)] rounded-md object-cover"
                            />
                          </motion.div>
                        )}
                        <div className="min-w-0">
                          <p className="text-[clamp(14px,1.3vw,20px)] font-extrabold tracking-[0.1em] text-[#9fd3dc] uppercase">{w.title}</p>
                          <motion.p
                            className={`anime-title mt-[1vmin] text-[clamp(38px,4.8vw,90px)] ${i % 2 ? "anime-title-blue" : ""}`}
                            initial={reduce ? false : { opacity: 0, scale: 2 }}
                            whileInView={{ opacity: 1, scale: 1 }}
                            viewport={{ once: true, amount: 0.6 }}
                            transition={{ duration: 0.3, delay: 0.1, ease: [0.2, 0, 0, 1.25] }}
                          >
                            {w.name}
                          </motion.p>
                          {w.quote && (
                            <p className="mt-[1.5vmin] font-serif text-[clamp(18px,1.8vw,30px)] leading-snug text-fg-mute italic">
                              «{w.quote}»
                            </p>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                {b.kind === "bloopers" && (
                  <ul className="mt-[3vmin] grid grid-cols-3 gap-[2vmin]">
                    {b.photos.map((p, i) => (
                      <li key={i} className="relative" style={{ rotate: `${(rand(i, 21) - 0.5) * 7}deg` }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={p.photo} alt="" decoding="async" className="aspect-square w-full rounded-md object-cover shadow-float" />
                        <span className="absolute right-[1vmin] bottom-[1vmin] rounded-full bg-[rgb(0_0_0/0.65)] px-[1.2vmin] py-[0.4vmin] text-[clamp(14px,1.3vw,20px)] text-white">
                          😂 {p.n}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
            <div className="py-[10vh]">
              <p className="anime-title text-[clamp(52px,7.6vw,140px)]">{data.credits.thanks}</p>
              {data.credits.thanksSub && (
                <p className="mt-[2vmin] text-[clamp(18px,1.8vw,28px)] text-fg-mute">{data.credits.thanksSub}</p>
              )}
            </div>
            {after.length > 0 && (
              // Escena post-créditos: cuando ya parecía que se acababa.
              <div className="pt-[60vh] pb-[10vh]">
                {after.map((b, i) => (
                  <section key={i} className="py-[5vh]">
                    {b.role && (
                      <p className="text-[clamp(14px,1.4vw,22px)] font-extrabold tracking-[0.08em] text-primary uppercase">
                        {b.role}
                      </p>
                    )}
                    <CustomBlock block={b} />
                  </section>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </div>
    </div>
  );
}

/** «Puesto: Nombre» en una lista de créditos. */
function isPair(line: string) {
  const at = line.indexOf(":");
  return at > 0 && at < line.length - 1;
}

/** Bloques escritos a mano: lista a dos columnas, patrocinadores como logos o una frase enorme. */
function CustomBlock({ block }: { block: Block }) {
  if (block.kind === "sponsors") {
    return (
      <ul className="mt-[3vmin] flex flex-wrap items-center justify-center gap-[2.5vmin]">
        {block.logos.map((logo, i) =>
          logo.image ? (
            <li key={i} className="flex flex-col items-center gap-[1vmin]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={logo.image}
                alt={logo.name}
                decoding="async"
                className="h-[min(18vh,16vw)] w-auto max-w-[min(26vw,320px)] rounded-md object-contain shadow-float"
              />
              <span className="text-[clamp(14px,1.4vw,22px)] font-bold text-fg-mute">{logo.name}</span>
            </li>
          ) : (
            <li key={i} className={`credit-logo credit-logo-${i % 4}`}>
              {logo.name}
            </li>
          ),
        )}
      </ul>
    );
  }
  if (block.kind === "joke") {
    return (
      <div className="mt-[2vmin] space-y-[2vmin]">
        {block.lines.map((line, i) => (
          <p key={i} className="title-serif text-[clamp(32px,4.4vw,80px)] leading-[1.05] text-fg">
            {line}
          </p>
        ))}
      </div>
    );
  }
  if (block.kind !== "lines") return null;
  return (
    <dl className="mt-[2vmin] grid grid-cols-2 items-baseline gap-x-[3vmin] gap-y-[1.2vmin] text-[clamp(20px,2.4vw,42px)] leading-tight">
      {block.lines.map((line, i) => {
        const at = line.indexOf(":");
        const job = isPair(line) ? line.slice(0, at).trim() : "";
        const name = isPair(line) ? line.slice(at + 1).trim() : line;
        return (
          <div key={i} className="contents">
            <dt className="text-right text-[0.7em] font-bold text-fg-mute uppercase">{job}</dt>
            <dd className="text-left font-serif text-fg">{name}</dd>
          </div>
        );
      })}
    </dl>
  );
}

/** Columna de fotos que sube despacio a un lado de los créditos. */
function PhotoColumn({ photos, side }: { photos: string[]; side: "left" | "right" }) {
  const list = [...photos, ...photos];
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute top-0 hidden w-[17vw] lg:block ${
        side === "left" ? "left-[3vw]" : "right-[3vw]"
      }`}
    >
      <div className={`credits-column ${side === "right" ? "credits-column-slow" : ""}`}>
        {list.map((src, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={i}
            src={src}
            alt=""
            draggable={false}
            decoding="async"
            className="mb-[3vh] aspect-[4/5] w-full rounded-md object-cover opacity-55 shadow-float"
            style={{ rotate: `${(rand(i, side === "left" ? 3 : 9) - 0.5) * 8}deg` }}
          />
        ))}
      </div>
    </div>
  );
}
