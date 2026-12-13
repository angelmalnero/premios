"use client";

// Diapositivas que no dependen de una categoría: la sala de espera, el
// sobre del destape, «El año en un minuto» y los créditos finales.
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { BrandMark } from "@/components/brand-mark";
import { QrCode } from "@/components/qr-code";
import { joinNames, winnersOf } from "@/lib/gala";
import { initials, plural } from "@/lib/format";
import type { CreditStats, Selfie, ShowData, ShowSlide } from "@/lib/types";
import { RedCarpet, SelfieButton } from "./red-carpet";
import {
  EASE_OUT,
  Embers,
  FadeIn,
  Kicker,
  MaskedWords,
  PhotoWall,
  rand,
  Sweep,
  useOrigin,
} from "./stage";

/* ───────────── Sala de espera ───────────── */

const subscribeSecond = (onChange: () => void) => {
  const id = window.setInterval(onChange, 1000);
  return () => window.clearInterval(id);
};
const getSecond = () => Math.floor(Date.now() / 1000) * 1000;
const getServerSecond = () => null;

/** "12:05" o "1:02:05" hasta la hora; null si ya ha pasado o no hay hora. */
function useCountdown(iso: string | null) {
  const now = useSyncExternalStore(subscribeSecond, getSecond, getServerSecond);
  if (!iso || now === null) return null;
  const left = Math.floor((Date.parse(iso) - now) / 1000);
  if (left <= 0) return null;
  const h = Math.floor(left / 3600);
  const m = Math.floor((left % 3600) / 60);
  const sec = left % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

/** En el ejemplo, la gente va «entrando» sola para ver cómo queda. */
function useDemoArrivals(names: string[], active: boolean) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(
      () => setCount((n) => (n >= names.length ? n : n + 1)),
      900,
    );
    return () => window.clearInterval(id);
  }, [active, names.length]);
  return names.slice(0, count);
}

export function LobbySlide({
  data,
  present,
  selfies,
  phone,
  live,
  sound,
  demo,
  reduce,
}: {
  data: ShowData;
  /** Quién ha entrado con el móvil; null si no se sabe (vista previa). */
  present: string[] | null;
  selfies: Selfie[];
  /** Se ve en el móvil de alguien que sigue la gala. */
  phone: boolean;
  /** Gala en directo (los selfies solo van en directo). */
  live: boolean;
  sound: boolean;
  demo: boolean;
  reduce: boolean;
}) {
  const faces = new Map(selfies.map((s) => [s.name, s.photo]));
  const origin = useOrigin();
  const countdown = useCountdown(data.startsAt);
  const simulated = useDemoArrivals(data.people, demo);
  const here = demo ? simulated : (present ?? []);
  const total = data.people.length;

  return (
    <div className="stage-warm relative h-full overflow-hidden">
      <PhotoWall photos={data.photos} reduce={reduce} />
      <Embers count={24} reduce={reduce} />
      <div className="relative flex h-full flex-col gap-[4vmin] overflow-y-auto p-[6vmin] pb-[16vmin]">
        <div className="flex items-start justify-between gap-6">
          <div className="min-w-0">
            <FadeIn reduce={reduce}>
              <BrandMark size={phone ? 40 : 56} tone="primary" />
            </FadeIn>
            <FadeIn delay={0.1} reduce={reduce} className="mt-[3vmin]">
              <Kicker>{phone ? "Ya estás dentro" : "Sala de espera"}</Kicker>
            </FadeIn>
            <h1 className="title-serif mt-[1.5vmin] text-[clamp(44px,9vw,170px)] leading-[0.98] text-fg">
              <MaskedWords text={data.eventName} delay={0.15} reduce={reduce} />
            </h1>
            <Sweep delay={0.7} reduce={reduce} />
            {phone && live && !demo && (
              <FadeIn delay={0.8} reduce={reduce} className="mt-[4vmin]">
                <SelfieButton />
              </FadeIn>
            )}
          </div>
          {!phone && origin && (
            <FadeIn delay={0.6} reduce={reduce} className="hidden shrink-0 flex-col items-center gap-3 sm:flex">
              <QrCode
                text={`${origin}/presentacion`}
                size="min(24vh, 220px)"
                label="Código QR para seguir la gala desde el móvil"
              />
              <p className="max-w-[16ch] text-center text-[clamp(14px,1.2vw,19px)] leading-snug text-fg">
                Entra desde el móvil para reaccionar y votar
              </p>
            </FadeIn>
          )}
        </div>

        <FadeIn delay={0.9} reduce={reduce}>
          <p className="text-[clamp(14px,1.3vw,20px)] font-extrabold tracking-[0.06em] text-fg uppercase">
            {countdown ? "Empezamos en" : "Empezamos enseguida"}
          </p>
          {countdown && (
            <p
              role="timer"
              className="mt-1 font-serif text-[clamp(56px,9vw,150px)] leading-none text-primary tabular"
            >
              {countdown}
            </p>
          )}
        </FadeIn>

        <div className="mt-auto">
          <p className="flex flex-wrap items-baseline gap-x-3 text-[clamp(14px,1.3vw,20px)] font-extrabold tracking-[0.06em] text-fg uppercase">
            Ya estáis aquí
            {total > 0 && (
              <span className="font-serif text-[clamp(26px,2.6vw,44px)] leading-none font-normal tracking-normal text-primary normal-case tabular">
                {here.length} de {total}
              </span>
            )}
          </p>
          {present === null && !demo ? (
            <p className="mt-3 max-w-[48ch] text-[clamp(15px,1.4vw,22px)] text-fg-mute">
              En directo, aquí irán saliendo los nombres según entre cada uno con el móvil.
            </p>
          ) : here.length === 0 ? (
            <p className="mt-3 text-[clamp(15px,1.4vw,22px)] text-fg-mute">
              Todavía no ha entrado nadie.
            </p>
          ) : (
            <ul className="mt-[2vmin] flex flex-wrap gap-[1.2vmin]" aria-live="polite">
              {here.map((name) => (
                <motion.li
                  key={name}
                  className="flex items-center gap-[1vmin] rounded-full bg-surface/85 py-[0.8vmin] pr-[2vmin] pl-[0.8vmin] text-[clamp(15px,1.6vw,26px)] font-extrabold text-fg uppercase shadow-soft"
                  initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.85, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ duration: 0.45, ease: EASE_OUT }}
                >
                  {faces.has(name) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={faces.get(name)}
                      alt=""
                      className="size-[clamp(28px,3.2vw,52px)] rounded-full object-cover"
                    />
                  ) : (
                    <span
                      aria-hidden
                      className="grid size-[clamp(28px,3.2vw,52px)] place-items-center rounded-full bg-primary text-[0.7em] text-on-primary"
                    >
                      {initials(name)}
                    </span>
                  )}
                  {name}
                </motion.li>
              ))}
            </ul>
          )}
          <p className="mt-[3vmin] text-[clamp(13px,1.1vw,17px)] font-bold tracking-[0.06em] text-fg-mute uppercase">
            {phone
              ? "Mira la pantalla grande. Desde aquí puedes reaccionar con los botones de abajo"
              : "Empieza cuando quieras con la flecha derecha o desde el mando, aunque falte gente"}
          </p>
        </div>
      </div>
      {!phone && live && <RedCarpet selfies={selfies} sound={sound} reduce={reduce} />}
    </div>
  );
}

/* ───────────── El sobre ───────────── */

/**
 * Sobre dorado del destape: entra, tiembla con el redoble, se abre la
 * solapa y sube la tarjeta con el nombre.
 */
export function Envelope({
  title,
  names,
  open,
  reduce,
  cardRef,
}: {
  title: string;
  names: string[];
  open: boolean;
  reduce: boolean;
  cardRef?: React.Ref<HTMLDivElement>;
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
        animate={reduce ? { opacity: 1 } : { opacity: 1, y: open ? "14%" : "0%", rotate: 0 }}
        transition={{ duration: 0.75, ease: EASE_OUT }}
      >
        <div className="envelope-body">
          <div className="envelope-back" />
          <div ref={cardRef} className="envelope-card" aria-live="assertive">
            {open && (
              <>
                <p className="envelope-card-kicker">
                  {names.length > 1 ? "Empate. El premio es para" : "Y el premio es para"}
                </p>
                <p className="envelope-card-name">{joinNames(names)}</p>
              </>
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
                <Kicker>{plural(months.length, "mes", "meses")} · {plural(total, "foto", "fotos")}</Kicker>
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
              <p className="text-[clamp(14px,1.3vw,20px)] font-extrabold tracking-[0.06em] text-primary uppercase tabular">
                {current.month + 1} / {months.length}
              </p>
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

type Block =
  | { kind: "lines"; role: string; lines: string[]; wide?: boolean }
  | { kind: "winners"; role: string; rows: { title: string; name: string; image: string | null; quote: string | null }[] }
  | { kind: "bloopers"; role: string; photos: { photo: string; n: number }[] };

let creditsRequest: Promise<CreditStats | null> | null = null;

/** Pide las cifras de la noche una vez (se adelanta antes de llegar a los créditos). */
export function prefetchCredits() {
  creditsRequest ??= fetch("/api/gala/credits", { cache: "no-store" })
    .then((r) => (r.ok ? (r.json() as Promise<CreditStats>) : null))
    .catch(() => null);
  return creditsRequest;
}

const DEMO_STATS: CreditStats = {
  senders: [
    { name: "Pepe", emoji: "😂", n: 47 },
    { name: "Lucía", emoji: "🔥", n: 21 },
  ],
  totalReactions: 312,
  moments: [],
  tagged: { name: "Marta", n: 40 },
  bloopers: [],
};

/** Cifras locas: quién mandó más de cada emoji, quién sumó más votos… */
function nightFacts(
  data: ShowData,
  stats: CreditStats | null,
  labels: Map<string, string>,
  ranking: CreditRanking,
  quizBoard: QuizBoard,
) {
  const facts: string[] = [];
  const quizTop = quizBoard[0];
  if (quizTop && quizTop.points > 0) facts.push(`Campeón del quiz: ${quizTop.name}, con ${quizTop.points} puntos`);
  for (const s of stats?.senders ?? []) facts.push(`${s.name} mandó ${s.n} ${s.emoji}`);
  if (stats && stats.totalReactions > 0) facts.push(`${stats.totalReactions} reacciones desde los móviles`);
  const moment = stats?.moments.find((m) => labels.has(m.key));
  if (moment) facts.push(`Lo que más se celebró: ${labels.get(moment.key)} (${plural(moment.n, "reacción", "reacciones")})`);

  const votes = new Map<string, number>();
  const nominations = new Map<string, number>();
  for (const c of data.categories) {
    for (const n of c.nominees) {
      votes.set(n.name, (votes.get(n.name) ?? 0) + n.votes);
      nominations.set(n.name, (nominations.get(n.name) ?? 0) + 1);
    }
  }
  const mostVoted = [...votes].sort((a, b) => b[1] - a[1])[0];
  if (mostVoted && mostVoted[1] > 1) facts.push(`${mostVoted[0]} se llevó ${mostVoted[1]} votos en toda la noche`);
  const mostNominated = [...nominations].sort((a, b) => b[1] - a[1])[0];
  if (mostNominated && mostNominated[1] > 1) facts.push(`${mostNominated[0]}, nominado ${mostNominated[1]} veces`);
  const best = ranking.find((r) => r.hits > 0);
  if (best) facts.push(`${best.name} es quien mejor conoce al grupo: ${plural(best.hits, "acierto", "aciertos")}`);
  if (stats?.tagged) facts.push(`${stats.tagged.name} sale en ${stats.tagged.n} fotos del álbum`);
  return facts;
}

type CreditRanking = { name: string; hits: number }[];
type QuizBoard = { name: string; points: number }[];

/** Lo que sale en los créditos, de arriba abajo. */
function creditBlocks(
  data: ShowData,
  stats: CreditStats | null,
  labels: Map<string, string>,
  ranking: CreditRanking,
  quizBoard: QuizBoard,
): Block[] {
  const blocks: Block[] = [];
  if (data.people.length) {
    blocks.push({ kind: "lines", role: "Con la participación de", lines: data.people, wide: true });
  }
  const winners = data.categories.flatMap((c) => {
    const top = winnersOf(c);
    if (!top.length) return [];
    const quote = top.flatMap((w) => w.reasons).find((r) => r.trim().length >= 4) ?? null;
    return [{ title: c.title, name: joinNames(top.map((w) => w.name)), image: top[0].image, quote }];
  });
  const awards = data.slides
    .filter((x) => x.kind === "award" && x.winnerName)
    .map((x) => ({ title: x.title, name: x.winnerName, image: x.image, quote: null }));
  if (winners.length || awards.length) blocks.push({ kind: "winners", role: "Los ganadores", rows: [...winners, ...awards] });

  const facts = nightFacts(data, stats, labels, ranking, quizBoard);
  if (facts.length) blocks.push({ kind: "lines", role: "Las cifras de la noche", lines: facts });

  const best = data.porra[0]?.points ?? 0;
  if (best > 0) {
    blocks.push({
      kind: "lines",
      role: "Pitoniso del año",
      lines: [joinNames(data.porra.filter((p) => p.points === best).map((p) => p.name))],
    });
  }
  if (stats?.bloopers.length) blocks.push({ kind: "bloopers", role: "Tomas falsas", photos: stats.bloopers });
  if (data.photographers.length) {
    blocks.push({
      kind: "lines",
      role: "Fotografía",
      lines: data.photographers.map((p) => `${p.name} (${plural(p.count, "foto", "fotos")})`),
      wide: data.photographers.length > 6,
    });
  }
  if (data.host) blocks.push({ kind: "lines", role: "Organiza", lines: [data.host] });
  return blocks;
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
    <div className="relative h-full overflow-hidden bg-bg">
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
              <h2 className="title-serif mt-[3vmin] text-[clamp(48px,7vw,130px)] leading-[0.98]">
                {data.eventName}
              </h2>
            </div>
            {blocks.map((b) => (
              <section key={b.role} className="py-[5vh]">
                <p className="text-[clamp(14px,1.4vw,22px)] font-extrabold tracking-[0.08em] text-primary uppercase">
                  {b.role}
                </p>
                {b.kind === "lines" && (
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
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={w.image}
                            alt=""
                            decoding="async"
                            className="aspect-[4/5] w-[min(18vw,26vh)] shrink-0 rounded-md object-cover shadow-float"
                          />
                        )}
                        <div className="min-w-0">
                          <p className="text-[clamp(14px,1.3vw,20px)] font-bold text-fg-mute">{w.title}</p>
                          <p className="title-serif mt-[0.5vmin] text-[clamp(36px,4.4vw,80px)] leading-[1] text-fg">{w.name}</p>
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
              <p className="title-serif text-[clamp(48px,7vw,130px)] leading-[0.98]">Gracias</p>
              <p className="mt-[2vmin] text-[clamp(18px,1.8vw,28px)] text-fg-mute">por un año más.</p>
            </div>
          </motion.div>
        )}
      </div>
    </div>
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
