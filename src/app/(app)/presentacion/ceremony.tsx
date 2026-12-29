"use client";

// Los momentos grandes de la entrega: se presenta el premio, sale cada
// nominado, se destapa el ganador y suben los votos. Las fotos no van en
// tarjetas: salen de la oscuridad, como quien pisa el escenario.
import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { AwardImage } from "@/components/award-image";
import { joinNames } from "@/lib/gala";
import { preloadImages } from "@/lib/preload";
import { applause, fanfare, impact, spotOn, whoosh } from "@/lib/sound";
import type { ShowCategory, ShowNominee } from "@/lib/types";
import { Shockwave, SpeedLines } from "./anime-fx";
import { EPIC_WIDE, EpicTitle } from "./epic-title";
import { Backdrop, CountUp, EASE_OUT, Embers, FadeIn, type Tier, useCelebration } from "./stage";
import { Beams, LitTitle, StageCurtain } from "./theater";

type Vars = React.CSSProperties & Record<`--${string}`, string | number>;

/** Un sonido al entrar en escena; si se pasa de largo, no suena. */
export function useCue(play: () => void, at: number, on: boolean) {
  const latest = useRef(play);
  useEffect(() => {
    latest.current = play;
  });
  useEffect(() => {
    if (!on) return;
    const timer = window.setTimeout(() => latest.current(), at * 1000);
    return () => window.clearTimeout(timer);
  }, [at, on]);
}

/** Letra lo más grande posible sin partir la palabra más larga. */
export function bigText(text: string, share: number, most: number, wide = 0.7): Vars {
  const longest = Math.max(4, ...text.split(/\s+/).map((w) => [...w].length));
  // Los nombres largos de varias palabras también bajan, para no comerse la pantalla.
  const lines = Math.max(1, [...text].length / 24);
  return {
    "--fit": `${Math.min(most, share / (longest * wide), (most * 1.25) / Math.sqrt(lines)).toFixed(2)}vw`,
    // En pantallas anchas y bajas manda el alto.
    "--fit-tall": `${(95 / Math.sqrt(Math.max(1, [...text].length))).toFixed(2)}vh`,
    "--fit-phone": `${Math.min(15, 84 / (longest * wide)).toFixed(2)}vw`,
  };
}

/** Una foto a toda altura que se funde con la oscuridad del escenario. */
export function StageFigure({
  src,
  name,
  side,
  at = 0,
}: {
  src: string | null;
  name: string;
  side: "left" | "right" | "center";
  at?: number;
}) {
  return (
    <div className="stage-figure" data-side={side} style={{ "--at": `${at}s` } as Vars}>
      <div className="stage-figure-push">
        <AwardImage src={src} name={name} eager />
      </div>
    </div>
  );
}

/** Placa de latón grabada, como la de un trofeo. */
export function Plate({ children, at = 0 }: { children: React.ReactNode; at?: number }) {
  return (
    <p className="brass-plate" style={{ "--at": `${at}s` } as Vars}>
      <span>{children}</span>
    </p>
  );
}

/* ───────────── Se presenta el premio ───────────── */

export function CategorySlide({
  category: c,
  index,
  total,
  sound,
  reduce,
}: {
  category: ShowCategory;
  index: number;
  total: number;
  sound: boolean;
  reduce: boolean;
}) {
  const main = c.tier === "main";
  // Con foto, el texto va a un lado: encima taparía la cara.
  const centered = main && !c.image;
  // Los principales entran con telón: el contenido espera a que se abra.
  const d = main && !reduce ? 1.2 : 0;
  useCue(main ? whoosh : spotOn, main ? 0.25 : 0.3, sound && !reduce);
  const place = `${main ? "Premio principal" : c.tier === "minor" ? "Premio menor" : "Premio"}, ${index + 1} de ${total}`;
  return (
    <div className={`relative h-full overflow-hidden ${main ? "stage-warm" : ""}`}>
      <Backdrop src={c.background} reduce={reduce} />
      {main && <Embers count={18} reduce={reduce} />}
      {c.image ? (
        <StageFigure src={c.image} name={c.title} side="right" at={d + 0.2} />
      ) : (
        <div aria-hidden className="spotlight cone-on pointer-events-none absolute inset-0" style={{ "--at": `${d + 0.2}s` } as Vars} />
      )}
      <div
        className={`relative flex h-full flex-col overflow-x-hidden overflow-y-auto p-[6vmin] pb-[13vmin] ${
          centered ? "items-center justify-center text-center" : "items-start justify-end lg:justify-center"
        }`}
      >
        <FadeIn delay={d + 0.1} reduce={reduce} className={centered ? "" : "lg:max-w-[56vw]"}>
          <p className="text-[clamp(16px,1.6vw,26px)] font-bold text-primary">
            {place}
            {c.liveVote ? ". Se vota ahora" : ""}
          </p>
        </FadeIn>
        <h2
          className={`stage-name title-serif mt-[1.6vmin] ${centered ? "max-w-[88vw]" : c.image ? "lg:max-w-[56vw]" : ""}`}
          style={bigText(c.title, c.image ? 52 : 82, main ? 11 : 9)}
        >
          <LitTitle text={c.title} at={d + 0.3} reduce={reduce} />
        </h2>
        {c.description && (
          <FadeIn delay={d + 0.9} reduce={reduce}>
            <p className="mt-[2.6vmin] max-w-[44ch] text-[clamp(18px,1.9vw,32px)] leading-snug text-balance whitespace-pre-line text-fg">
              {c.description}
            </p>
          </FadeIn>
        )}
        {c.presenter && (
          <FadeIn delay={d + 1.4} reduce={reduce}>
            <p className="mt-[3.4vmin] text-[clamp(16px,1.6vw,26px)] text-fg-mute">
              Entrega el premio
              <span className="mt-1 block font-serif text-[clamp(28px,3.4vw,60px)] leading-none text-fg">{c.presenter}</span>
            </p>
          </FadeIn>
        )}
        {total > 1 && total <= 40 && <AwardProgress index={index} total={total} at={d + 0.6} reduce={reduce} />}
      </div>
      {main && <StageCurtain play="open" at={0.3} reduce={reduce} />}
    </div>
  );
}

/** Por dónde va la gala: una bombilla por premio. */
function AwardProgress({ index, total, at, reduce }: { index: number; total: number; at: number; reduce: boolean }) {
  return (
    <ol aria-hidden className="mt-[4vmin] flex flex-wrap gap-[1.1vmin]">
      {Array.from({ length: total }, (_, i) => (
        <motion.li
          key={i}
          className={`size-[1.5vmin] min-h-2 min-w-2 rounded-full ${
            i === index ? "bg-primary shadow-glow-primary" : i < index ? "bg-primary/55" : "bg-fg/20"
          }`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: reduce ? 0 : at + i * 0.04, duration: 0.3 }}
        />
      ))}
    </ol>
  );
}

/* ───────────── Los nominados, uno a uno ───────────── */

/** Cuánto se queda cada nominado: con muchos, más deprisa. */
const rollTime = (n: number) => Math.max(1300, Math.min(2800, 17000 / n));

/** Cada nominado tiene su momento antes de verse todos juntos. */
export function NomineeRoll({
  category: c,
  room,
  sound,
  onEnd,
}: {
  category: ShowCategory;
  /** Hay un personaje hablando abajo: el texto le deja sitio. */
  room: boolean;
  sound: boolean;
  onEnd: () => void;
}) {
  const [i, setI] = useState(0);
  const count = c.nominees.length;
  const latest = useRef({ sound, onEnd });
  useEffect(() => {
    latest.current = { sound, onEnd };
  });
  useEffect(() => {
    if (latest.current.sound) spotOn();
    // La foto siguiente, ya descargada cuando le toque.
    preloadImages([c.nominees[i + 1]?.image]);
    const timer = window.setTimeout(() => (i + 1 < count ? setI(i + 1) : latest.current.onEnd()), rollTime(count));
    return () => window.clearTimeout(timer);
    // Los datos llegan de nuevo cada dos segundos: solo cuenta a quién le toca.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, count]);
  const n = c.nominees[Math.min(i, count - 1)];
  const left = i % 2 === 0;
  return (
    <motion.div
      className="absolute inset-0 z-10 overflow-hidden bg-bg"
      exit={{ opacity: 0 }}
      transition={{ duration: 0.45, ease: EASE_OUT }}
    >
      <NomineeScene key={n.id} title={c.title} nominee={n} side={left ? "left" : "right"} room={room} />
    </motion.div>
  );
}

export function NomineeScene({
  title,
  nominee: n,
  side,
  room,
}: {
  title: string;
  nominee: ShowNominee;
  side: "left" | "right";
  room: boolean;
}) {
  return (
    <div className="stage-night absolute inset-0">
      <StageFigure src={n.image} name={n.name} side={side} />
      <div
        className={`absolute inset-y-0 flex w-full flex-col justify-end p-[6vmin] lg:w-[56%] lg:justify-center ${
          side === "left" ? "right-0" : "left-0"
        } ${room ? "pb-[max(14vmin,31vh)]" : "pb-[12vmin]"}`}
      >
        <p className="text-[clamp(16px,1.6vw,26px)] font-bold text-primary">{title}</p>
        <p className="stage-name title-serif mt-[1.4vmin]" style={bigText(n.name, 50, 9.5)}>
          <LitTitle text={n.name} at={0.08} reduce={false} />
        </p>
        {n.achievement && (
          <FadeIn delay={0.4} reduce={false}>
            <p className="mt-[2.6vmin] line-clamp-3 max-w-[34ch] text-[clamp(19px,2.1vw,36px)] leading-snug text-fg">{n.achievement}</p>
          </FadeIn>
        )}
      </div>
    </div>
  );
}

/* ───────────── El ganador ───────────── */

/**
 * Tras el apagón: vuelve la luz de golpe y ahí está quien gana. Su nombre no
 * se ha visto antes en ninguna parte.
 */
export function WinnerScene({
  award,
  people,
  line,
  votes,
  quotes = [],
  background = null,
  tier = "other",
  sound,
  reduce,
  children,
}: {
  award: string;
  people: { id: string; name: string; image: string | null }[];
  line: string;
  /** Votos de quien gana y total; null si no se enseñan o no hubo votación. */
  votes: { won: number; total: number } | null;
  quotes?: string[];
  background?: string | null;
  /** Cuanto más importante el premio, más grande la fiesta. */
  tier?: Tier;
  sound: boolean;
  reduce: boolean;
  children?: React.ReactNode;
}) {
  const tie = people.length > 1;
  const name = joinNames(people.map((p) => p.name));
  const main = tier === "main";
  const minor = tier === "minor";
  useCelebration(true, reduce, tier);
  useCue(
    () => {
      fanfare();
      if (main) impact(1);
      applause(main ? 12 : minor ? 4.5 : 7, minor ? 0.7 : 1);
    },
    0.05,
    sound,
  );
  return (
    <div className="stage-warm absolute inset-0 z-[25] overflow-hidden">
      <Backdrop src={background} reduce={reduce} />
      {!reduce && !minor && (
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className={`light-rays top-1/2 ${tie ? "left-1/2" : "left-1/2 lg:left-[26%]"}`} />
        </div>
      )}
      {tie ? (
        <div className="winner-tie">
          {people.slice(0, 4).map((p, i) => (
            <StageFigure key={p.id} src={p.image} name={p.name} side="center" at={0.05 + i * 0.12} />
          ))}
        </div>
      ) : (
        <StageFigure src={people[0].image} name={people[0].name} side="left" at={0.05} />
      )}
      {!minor && <Beams at={0.15} reduce={reduce} />}
      {!minor && <Embers count={32} reduce={reduce} />}
      {!reduce && main && (
        <>
          <SpeedLines strong delay={0.1} />
          <Shockwave delay={0.12} />
          <Shockwave delay={0.55} />
        </>
      )}
      {!reduce && <div aria-hidden className="winner-flash" />}
      <div className="absolute inset-0 overflow-x-hidden overflow-y-auto">
        <div
          className={`flex min-h-full flex-col justify-end p-[6vmin] pb-[max(13vmin,112px)] ${
            tie ? "items-center text-center" : "items-start lg:ml-[46%] lg:justify-center lg:pl-0"
          }`}
        >
          {/* Se clava a la vez que el fogonazo y la fanfarria. */}
          <div className={reduce ? "" : main ? "winner-quake" : "anime-shake"} style={{ animationDelay: "0.22s" }}>
            <h2
              className={`fighter-name ${reduce ? "" : "anime-slam"}`}
              style={bigText(name, tie ? 84 : 46, tie ? 8 : main ? 12 : 10.5, EPIC_WIDE)}
            >
              <EpicTitle text={name} shineAt={reduce ? undefined : 1} />
            </h2>
          </div>
          <div className="mt-[3vmin]">
            <Plate at={1.15}>{tie ? `Empate: ${award}` : award}</Plate>
          </div>
          {line && (
            <FadeIn delay={1.7} reduce={reduce}>
              <p className="mt-[3.4vmin] max-w-[36ch] text-[clamp(19px,2.1vw,36px)] leading-snug text-balance whitespace-pre-line text-fg">{line}</p>
            </FadeIn>
          )}
          {votes && (
            <FadeIn delay={2} reduce={reduce}>
              <p className="mt-[2.4vmin] text-[clamp(17px,1.7vw,28px)] text-fg-mute">
                <b className="font-serif text-[1.7em] leading-none font-normal text-primary">
                  <CountUp to={votes.won} delay={2.1} duration={1} reduce={reduce} />
                </b>{" "}
                {votes.won === 1 ? "voto" : "votos"} de {votes.total}
                {tie ? " cada uno" : ""}
              </p>
            </FadeIn>
          )}
          {quotes.length > 0 && (
            <ul className="mt-[3vmin] max-w-[42ch] space-y-[1.2vmin]">
              {quotes.map((q, i) => (
                <li key={i}>
                  <FadeIn delay={2.8 + i * 0.9} reduce={reduce}>
                    <p className="font-serif text-[clamp(18px,1.9vw,32px)] leading-snug text-fg">«{q}»</p>
                  </FadeIn>
                </li>
              ))}
            </ul>
          )}
          {children}
        </div>
      </div>
    </div>
  );
}

/* ───────────── Los votos ───────────── */

/** Columnas que crecen con la foto de cada nominado encima. */
export function VoteTowers({
  nominees,
  total,
  w,
  h,
  reduce,
}: {
  nominees: ShowNominee[];
  total: number;
  w: number;
  h: number;
  reduce: boolean;
}) {
  const n = nominees.length;
  const max = Math.max(1, ...nominees.map((x) => x.votes));
  const gap = Math.min(40, w * 0.02);
  const col = Math.min(230, (w - gap * (n - 1)) / n);
  const face = Math.min(col * 0.82, h * 0.25);
  const nameFont = Math.max(14, Math.min(24, col * 0.125));
  const number = Math.max(26, Math.min(64, col * 0.32));
  // Lo que queda para la columna más alta.
  const room = Math.max(40, h - face - number * 1.2 - nameFont * 2.6 - 20);
  return (
    <ol className="flex h-full items-end justify-center" style={{ gap }}>
      {nominees.map((x) => {
        const won = x.votes > 0 && x.votes === max;
        const height = Math.max(6, (x.votes / max) * room);
        // Todas arrancan a la vez y a la misma velocidad: la más alta es la última en parar.
        const time = 0.5 + 2.1 * (x.votes / max);
        const grow = { delay: 0.5, duration: time, ease: [0.3, 0.1, 0.3, 1] as const };
        return (
          <li key={x.id} style={{ width: col }}>
            <motion.div
              className="flex flex-col items-center"
              initial={reduce ? false : { y: height }}
              animate={{ y: 0 }}
              transition={grow}
            >
              <span className={`award-media block rounded-full ${won ? "tower-won" : ""}`} style={{ width: face, height: face }}>
                <AwardImage src={x.image} name={x.name} eager />
              </span>
              <span
                className={`font-serif leading-[1.2] tabular ${won ? "text-primary" : "text-fg"}`}
                style={{ fontSize: number }}
              >
                <CountUp to={x.votes} delay={0.5} duration={time} reduce={reduce} />
                {total > 0 && (
                  <span className="ml-[0.3em] font-sans text-[0.4em] font-bold text-fg-mute">{Math.round((x.votes / total) * 100)}%</span>
                )}
              </span>
            </motion.div>
            <motion.div
              className={`origin-bottom rounded-t-sm ${won ? "tower-gold" : "bg-teal/70"}`}
              style={{ height }}
              initial={reduce ? false : { scaleY: 0 }}
              animate={{ scaleY: 1 }}
              transition={grow}
            />
            <p
              className={`line-clamp-2 border-t-2 border-fg/25 pt-2 text-center leading-[1.15] font-extrabold ${won ? "text-primary" : "text-fg"}`}
              style={{ fontSize: nameFont, height: nameFont * 2.6 + 10 }}
            >
              {x.name}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
