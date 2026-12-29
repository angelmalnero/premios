"use client";

// Los créditos, como el final de una serie de lucha: portada, cada ganador
// con su presentación a pantalla completa, los rótulos que suben, el
// «Gracias» sobre las fotos del año y, si la hay, la escena post-créditos.
import { animate, motion, useMotionValue } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { BrandMark } from "@/components/brand-mark";
import type { CreditStats, ShowData } from "@/lib/types";
import { AnimeBanner, Aura, ImpactFlash, Shockwave, SpeedLines } from "./anime-fx";
import { bigText } from "./ceremony";
import { type Block, creditBlocks, type CreditRanking, DEMO_STATS, type QuizBoard, toBlock } from "./credit-blocks";
import { EPIC_WIDE, EpicTitle, SLAM } from "./epic-title";
import { FighterCard } from "./fighter";
import { EASE_OUT, Embers, rand } from "./stage";

let creditsRequest: Promise<CreditStats | null> | null = null;

/** Pide las cifras de la noche una vez (se adelanta antes de llegar a los créditos). */
export function prefetchCredits() {
  creditsRequest ??= fetch("/api/gala/credits", { cache: "no-store" })
    .then((r) => (r.ok ? (r.json() as Promise<CreditStats>) : null))
    .catch(() => null);
  return creditsRequest;
}

type WinnerRow = Extract<Block, { kind: "winners" }>["rows"][number];
type Scene =
  | { kind: "opening" }
  | { kind: "winner"; row: WinnerRow; n: number }
  | { kind: "roll"; blocks: Block[] }
  | { kind: "thanks" }
  | { kind: "after"; block: Block };

/** Los bloques, repartidos en escenas: los ganadores salen de uno en uno. */
function scenesOf(blocks: Block[], after: Block[]): Scene[] {
  const scenes: Scene[] = [{ kind: "opening" }];
  let roll: Block[] = [];
  const flush = () => {
    if (roll.length) scenes.push({ kind: "roll", blocks: roll });
    roll = [];
  };
  for (const b of blocks) {
    if (b.kind !== "winners") {
      roll.push(b);
      continue;
    }
    flush();
    b.rows.forEach((row, n) => scenes.push({ kind: "winner", row, n }));
  }
  flush();
  scenes.push({ kind: "thanks" });
  for (const block of after) scenes.push({ kind: "after", block });
  return scenes;
}

/** Lo que dura cada escena (ms). Los rótulos avisan ellos al terminar; la última se queda. */
function sceneMs(scene: Scene, winners: number) {
  if (scene.kind === "opening") return 3600;
  // Con muchos premios van más deprisa, para no pasar de unos 45 segundos.
  if (scene.kind === "winner") return Math.max(2100, Math.min(3600, 45000 / Math.max(1, winners)));
  if (scene.kind === "thanks") return 7500;
  if (scene.kind === "after") return 6500;
  return null;
}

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

  const scenes = useMemo(() => {
    const after = data.credits.blocks.filter((b) => b.place === "after").map(toBlock);
    const blocks = stats === undefined ? [] : creditBlocks(data, stats, labels, ranking, quizBoard);
    return scenesOf(blocks, after);
  }, [data, stats, labels, ranking, quizBoard]);
  const ready = stats !== undefined;
  const winners = scenes.filter((s) => s.kind === "winner").length;

  const [index, setIndex] = useState(0);
  const at = Math.min(index, scenes.length - 1);
  const scene = scenes[at];
  const isLast = at === scenes.length - 1;
  const ms = isLast || !ready || reduce ? null : sceneMs(scene, winners);
  useEffect(() => {
    if (ms === null) return;
    const id = window.setTimeout(() => setIndex(at + 1), ms);
    return () => window.clearTimeout(id);
  }, [at, ms]);

  // La foto de quien viene después, descargada antes de su corte.
  const next = scenes[at + 1];
  const nextImage = next?.kind === "winner" ? next.row.image : null;
  useEffect(() => {
    if (nextImage) new Image().src = nextImage;
  }, [nextImage]);

  // Con movimiento reducido, todo en una página que se baja con el dedo.
  if (reduce) {
    return (
      <div className="credits-stage relative h-full overflow-y-auto">
        <div className="mx-auto max-w-[min(70ch,88vw)] px-4 text-center">
          <div className="py-[12vh]">
            <Opening name={data.eventName} reduce />
          </div>
          {scenes.map((s, i) =>
            s.kind === "roll" ? (
              s.blocks.map((b, k) => <BlockView key={`${i}-${k}`} block={b} n={k} />)
            ) : s.kind === "winner" ? (
              <WinnerLine key={i} row={s.row} />
            ) : s.kind === "after" ? (
              <BlockView key={i} block={s.block} n={0} />
            ) : s.kind === "thanks" ? (
              <div key={i} className="py-[12vh]">
                <p className="text-[clamp(52px,9vw,170px)]">
                  <EpicTitle text={data.credits.thanks} />
                </p>
                <p className="mt-[2vmin] text-[clamp(18px,1.8vw,30px)] text-fg">{data.credits.thanksSub}</p>
              </div>
            ) : null,
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="credits-stage relative h-full overflow-hidden">
      <div key={at} className="absolute inset-0">
        {scene.kind === "opening" && (
          <div className="absolute inset-0 grid place-items-center p-[6vmin] text-center">
            <SpeedLines strong />
            <Aura tone="gold" />
            <Embers count={36} reduce={false} />
            <Shockwave delay={0.12} />
            <ImpactFlash />
            <div className="anime-shake relative">
              <Opening name={data.eventName} reduce={false} />
            </div>
          </div>
        )}
        {scene.kind === "winner" && (
          <FighterCard
            name={scene.row.name}
            image={scene.row.image}
            banner={scene.row.title}
            side={scene.n % 2 ? "right" : "left"}
            reduce={false}
          >
            {scene.row.quote && (
              <motion.p
                className="fighter-quote"
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.55, duration: 0.45, ease: EASE_OUT }}
              >
                «{scene.row.quote}»
              </motion.p>
            )}
          </FighterCard>
        )}
        {scene.kind === "roll" && (
          <Roll blocks={scene.blocks} photos={data.photos} onDone={() => setIndex(at + 1)} />
        )}
        {scene.kind === "thanks" && <Thanks data={data} more={!isLast} />}
        {scene.kind === "after" && (
          // Negro un momento: parecía que se había acabado.
          <motion.div
            className="absolute inset-0 grid place-items-center bg-black p-[8vmin] text-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3 }}
          >
            <motion.div
              className="w-full max-w-[min(70ch,88vw)]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 1.4, duration: 0.9 }}
            >
              <BlockView block={scene.block} n={1} />
            </motion.div>
          </motion.div>
        )}
      </div>
    </div>
  );
}

function Opening({ name, reduce }: { name: string; reduce: boolean }) {
  return (
    <>
      <span className="inline-block">
        <BrandMark size={72} tone="primary" />
      </span>
      <h2 className={`fighter-name mt-[2vmin] ${reduce ? "" : "anime-slam"}`} style={bigText(name, 84, 13, EPIC_WIDE)}>
        <EpicTitle text={name} />
      </h2>
      <motion.p
        className="mt-[4vmin] text-[clamp(16px,2vw,34px)]"
        initial={reduce ? false : { opacity: 0, x: "-40vw" }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: 0.7, duration: 0.4, ease: EASE_OUT }}
      >
        <AnimeBanner tone="blue">Fin de la saga</AnimeBanner>
      </motion.p>
    </>
  );
}

/** Los rótulos que suben, con las fotos del álbum a los lados. */
function Roll({ blocks, photos, onDone }: { blocks: Block[]; photos: string[]; onDone: () => void }) {
  const viewRef = useRef<HTMLDivElement>(null);
  const rollRef = useRef<HTMLDivElement>(null);
  const y = useMotionValue(9999);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    const view = viewRef.current?.clientHeight ?? 0;
    const roll = rollRef.current?.scrollHeight ?? 0;
    if (!view || !roll) return;
    // Una pantalla cada 7 segundos, de abajo del todo a fuera por arriba.
    y.set(view * 0.92);
    const run = animate(y, -roll, {
      duration: ((view * 0.92 + roll) / view) * 7,
      ease: "linear",
      onComplete: () => done.current(),
    });
    return () => run.stop();
  }, [y]);
  const left = photos.filter((_, i) => i % 2 === 0);
  const right = photos.filter((_, i) => i % 2 === 1);
  return (
    <div className="absolute inset-0">
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-30">
        <SpeedLines />
      </div>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-[45%] opacity-70">
        <Aura tone="gold" />
      </div>
      <Embers count={30} reduce={false} />
      {left.length > 0 && (
        <>
          <PhotoColumn photos={left} side="left" />
          <PhotoColumn photos={right.length ? right : left} side="right" />
        </>
      )}
      <div ref={viewRef} className="credits-fade absolute inset-0 overflow-hidden">
        <motion.div ref={rollRef} style={{ y }} className="mx-auto max-w-[min(70ch,88vw)] px-4 text-center lg:max-w-[min(70ch,56vw)]">
          {blocks.map((b, i) => (
            <BlockView key={i} block={b} n={i} />
          ))}
        </motion.div>
      </div>
    </div>
  );
}

/** El «Gracias», sobre un muro con las fotos del año que se van encendiendo. */
function Thanks({ data, more }: { data: ShowData; more: boolean }) {
  const photos = data.photos.slice(0, 28);
  return (
    <div className="absolute inset-0 overflow-hidden">
      {photos.length > 0 && (
        <div aria-hidden className="credits-wall">
          {Array.from({ length: 28 }, (_, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={i}
              src={photos[i % photos.length]}
              alt=""
              draggable={false}
              decoding="async"
              style={{ animationDelay: `${(0.2 + rand(i, 31) * 1.8).toFixed(2)}s` }}
            />
          ))}
        </div>
      )}
      <div aria-hidden className="credits-wall-shade absolute inset-0" />
      <Aura tone="gold" />
      <Embers count={40} reduce={false} />
      <Shockwave delay={0.9} />
      <div className="absolute inset-0 grid place-items-center p-[6vmin] text-center">
        <div>
          <motion.p
            className="fighter-name"
            style={bigText(data.credits.thanks, 84, 15, EPIC_WIDE)}
            initial={{ opacity: 0, scale: 2.4 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.75, duration: 0.38, ease: SLAM }}
          >
            <EpicTitle text={data.credits.thanks} />
          </motion.p>
          {data.credits.thanksSub && (
            <motion.p
              className="mt-[2.5vmin] text-[clamp(20px,2.4vw,42px)] font-bold text-fg"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 1.5, duration: 0.6 }}
            >
              {data.credits.thanksSub}
            </motion.p>
          )}
        </div>
      </div>
      {!more && (
        <motion.p
          className="absolute right-[6vmin] bottom-[13vmin] text-[clamp(16px,2vw,34px)]"
          initial={{ opacity: 0, x: "30vw" }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 3, duration: 0.5, ease: EASE_OUT }}
        >
          <AnimeBanner tone="blue">Continuará…</AnimeBanner>
        </motion.p>
      )}
    </div>
  );
}

function WinnerLine({ row }: { row: WinnerRow }) {
  return (
    <div className="flex items-center gap-[4vmin] py-[3vh] text-left">
      {row.image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={row.image} alt="" className="aspect-[4/5] w-[min(26vw,24vh)] shrink-0 rounded-md object-cover" />
      )}
      <div className="min-w-0">
        <p className="text-[clamp(15px,1.4vw,22px)] font-bold text-[#9fd3dc]">{row.title}</p>
        <p className="mt-[1vmin] text-[clamp(32px,4.8vw,80px)]">
          <EpicTitle text={row.name} />
        </p>
        {row.quote && <p className="mt-[1vmin] font-serif text-[clamp(17px,1.8vw,28px)] text-fg-mute italic">«{row.quote}»</p>}
      </div>
    </div>
  );
}

function BlockView({ block: b, n }: { block: Block; n: number }) {
  return (
    <section className="py-[5vh]">
      {b.role && (
        <p className="text-[clamp(14px,1.5vw,26px)]">
          <AnimeBanner tone={n % 2 ? "blue" : "gold"}>{b.role}</AnimeBanner>
        </p>
      )}
      {(b.kind === "sponsors" || b.kind === "joke" || (b.kind === "lines" && b.lines.some(isPair))) && <CustomBlock block={b} />}
      {b.kind === "lines" && !b.lines.some(isPair) && (
        <ul
          className={`mt-[3vmin] gap-x-[5vmin] font-serif text-[clamp(26px,3.2vw,58px)] leading-tight text-fg ${b.wide ? "columns-2" : ""}`}
        >
          {b.lines.map((line, i) => (
            <li key={i} className="break-inside-avoid py-[0.6vmin]">
              {line}
            </li>
          ))}
        </ul>
      )}
      {b.kind === "bloopers" && (
        <ul className="mt-[4vmin] grid grid-cols-2 gap-[3vmin]">
          {b.photos.map((p, i) => (
            <li key={i} className="blooper relative" style={{ rotate: `${((rand(i, 21) - 0.5) * 7).toFixed(1)}deg` }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.photo} alt="" decoding="async" className="aspect-square w-full object-cover" />
              <span className="absolute right-[1vmin] bottom-[1vmin] text-[clamp(20px,2.4vw,42px)] font-extrabold text-[#1b0d05]">
                😂 {p.n}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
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
