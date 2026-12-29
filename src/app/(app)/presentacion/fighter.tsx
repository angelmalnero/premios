"use client";

import { motion } from "motion/react";
import { AwardImage } from "@/components/award-image";
import { crack, impact, slash } from "@/lib/sound";
import { AnimeBanner, Aura, ImpactFlash, SpeedLines } from "./anime-fx";
import { bigText, useCue } from "./ceremony";
import { EPIC_WIDE, EpicTitle, SLAM } from "./epic-title";
import { EASE_OUT, rand } from "./stage";

/** Cómo entra: `dash` en el tráiler; las otras cuatro se alternan en los créditos. */
export type Entrance = "dash" | "slash" | "bolt" | "panel" | "zoom";
export const ENTRANCES: Entrance[] = ["slash", "bolt", "panel", "zoom"];

/** Segundo en que golpea cada entrada: ahí van el destello, los trazos y el sonido. */
const HIT: Record<Entrance, number> = { dash: 0, slash: 0.34, bolt: 0.12, panel: 0.26, zoom: 0.24 };

/** El rayo: una línea quebrada de arriba abajo, con dos ramas. */
const BOLT = (() => {
  const points = Array.from({ length: 9 }, (_, i) => [50 + (i === 0 || i === 8 ? 0 : (rand(i, 61) - 0.5) * 26), i * 12.5]);
  const line = (list: number[][]) => `M${list.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}`;
  const [a, b] = [points[3], points[5]];
  return [line(points), line([a, [a[0] + 12, a[1] + 9], [a[0] + 17, a[1] + 21]]), line([b, [b[0] - 11, b[1] + 7], [b[0] - 19, b[1] + 20]])];
})();

/**
 * Presentación de personaje de un anime de lucha: la foto entra cortada en
 * diagonal por un lado y el nombre se clava por el otro. La usan el tráiler
 * (los aspirantes) y los créditos (quienes han ganado).
 */
export function FighterCard({
  name,
  image,
  banner,
  side,
  entrance = "dash",
  sound = false,
  reduce,
  children,
}: {
  name: string;
  image: string | null;
  banner: string;
  side: "left" | "right";
  entrance?: Entrance;
  sound?: boolean;
  reduce: boolean;
  children?: React.ReactNode;
}) {
  const tone = side === "left" ? "gold" : "blue";
  const away = side === "left" ? -1 : 1;
  const hit = HIT[entrance];
  useCue(
    () => {
      if (entrance === "slash") slash();
      else if (entrance === "bolt") crack(3);
      else impact(0.6);
    },
    entrance === "slash" ? 0.04 : hit,
    sound && !reduce && entrance !== "dash",
  );
  useCue(() => impact(0.8), hit, sound && !reduce && (entrance === "slash" || entrance === "bolt"));

  const photo = (
    <>
      <div aria-hidden className="fighter-edge" />
      <div className="fighter-photo">
        <div className={reduce ? "fighter-push" : "fighter-push fighter-push-in"}>
          <AwardImage src={image} name={name} eager />
        </div>
        {!reduce && entrance === "panel" && <div aria-hidden className="fighter-tone" />}
      </div>
    </>
  );
  return (
    <div className="fighter" data-side={side} data-tone={tone}>
      <Aura tone={tone} still={reduce} />
      {reduce ? (
        <motion.div className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.34 }}>
          {photo}
        </motion.div>
      ) : entrance === "slash" ? (
        // La espada la parte en dos mitades, que llegan de lados opuestos y encajan.
        (["top", "bottom"] as const).map((half, i) => (
          <motion.div
            key={half}
            aria-hidden={i === 1}
            className="fighter-half"
            data-half={half}
            initial={{ x: i ? "70%" : "-70%", y: i ? "20%" : "-20%" }}
            animate={{ x: "0%", y: "0%" }}
            transition={{ duration: 0.3, delay: 0.1, ease: EASE_OUT }}
          >
            {photo}
          </motion.div>
        ))
      ) : (
        <motion.div
          className="absolute inset-0"
          initial={
            entrance === "bolt"
              ? { opacity: 0 }
              : entrance === "panel"
                ? { y: "-105%", rotate: -5 * away }
                : entrance === "zoom"
                  ? { opacity: 0, scale: 2.8 }
                  : { x: `${away * 60}%` }
          }
          animate={
            entrance === "bolt"
              ? { opacity: [0, 1, 0.15, 1, 0.5, 1] }
              : entrance === "panel"
                ? { y: "0%", rotate: 0 }
                : entrance === "zoom"
                  ? { opacity: 1, scale: 1 }
                  : { x: "0%" }
          }
          transition={
            entrance === "bolt"
              ? { duration: 0.42, delay: hit, ease: "linear" }
              : { duration: 0.34, ease: entrance === "dash" ? EASE_OUT : SLAM }
          }
        >
          {photo}
        </motion.div>
      )}
      {!reduce && (
        <>
          {entrance === "slash" && <div aria-hidden className="fighter-slash" />}
          {entrance === "bolt" && (
            <svg aria-hidden className="fighter-bolt" viewBox="0 0 100 100" preserveAspectRatio="none">
              {BOLT.map((d) => (
                <path key={d} d={d} />
              ))}
            </svg>
          )}
          <SpeedLines strong delay={hit} />
          <ImpactFlash delay={hit} />
        </>
      )}
      {/* En los créditos el texto se desliza al revés que la foto: está más cerca. */}
      <div
        className={`pointer-events-none absolute inset-0 ${reduce || entrance === "dash" ? "" : "fighter-drift"}`}
        style={{ "--drift": `${away * -1.6}vw` } as React.CSSProperties}
      >
        <div className={`fighter-text ${reduce ? "" : "anime-shake"}`} style={{ animationDelay: `${hit}s` }}>
          <motion.p
            className="text-[clamp(13px,1.5vw,26px)]"
            initial={reduce ? { opacity: 0 } : { opacity: 0, x: `${away * -20}vw` }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.32, delay: reduce ? 0 : hit + 0.08, ease: EASE_OUT }}
          >
            <AnimeBanner tone={tone}>{banner}</AnimeBanner>
          </motion.p>
          <motion.p
            className={`fighter-name ${side === "left" ? "origin-left" : "origin-center"}`}
            style={bigText(name, 40, 10, EPIC_WIDE)}
            initial={
              reduce
                ? { opacity: 0 }
                : entrance === "slash"
                  ? { opacity: 0, x: `${away * -45}vw` }
                  : entrance === "panel"
                    ? { opacity: 0, y: "40vh", rotate: 6 * away }
                    : entrance === "zoom"
                      ? { opacity: 0, scale: 0.2 }
                      : { opacity: 0, scale: 2.4 }
            }
            animate={{ opacity: 1, x: 0, y: 0, rotate: 0, scale: 1 }}
            transition={{ duration: reduce ? 0.3 : 0.36, delay: reduce ? 0 : hit, ease: SLAM }}
          >
            <EpicTitle text={name} tone={tone} />
          </motion.p>
          {children}
        </div>
      </div>
    </div>
  );
}
