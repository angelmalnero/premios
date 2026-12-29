"use client";

import { motion } from "motion/react";
import { AwardImage } from "@/components/award-image";
import { AnimeBanner, Aura, ImpactFlash, SpeedLines } from "./anime-fx";
import { bigText } from "./ceremony";
import { EPIC_WIDE, EpicTitle } from "./epic-title";
import { EASE_OUT } from "./stage";

/** Entrada de golpe: se pasa un pelín y se clava. */
export const SLAM: [number, number, number, number] = [0.2, 0, 0, 1.25];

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
  reduce,
  children,
}: {
  name: string;
  image: string | null;
  banner: string;
  side: "left" | "right";
  reduce: boolean;
  children?: React.ReactNode;
}) {
  const tone = side === "left" ? "gold" : "blue";
  const from = side === "left" ? "-60%" : "60%";
  return (
    <div className="fighter" data-side={side} data-tone={tone}>
      {!reduce && <SpeedLines strong />}
      <Aura tone={tone} still={reduce} />
      <motion.div
        className="absolute inset-0"
        initial={reduce ? { opacity: 0 } : { x: from }}
        animate={reduce ? { opacity: 1 } : { x: "0%" }}
        transition={{ duration: 0.34, ease: EASE_OUT }}
      >
        <div aria-hidden className="fighter-edge" />
        <div className="fighter-photo">
          <div className={reduce ? "fighter-push" : "fighter-push fighter-push-in"}>
            <AwardImage src={image} name={name} eager />
          </div>
        </div>
      </motion.div>
      {!reduce && <ImpactFlash />}
      <div className={`fighter-text ${reduce ? "" : "anime-shake"}`}>
        <motion.p
          className="text-[clamp(13px,1.5vw,26px)]"
          initial={reduce ? { opacity: 0 } : { opacity: 0, x: side === "left" ? "20vw" : "-20vw" }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.32, delay: reduce ? 0 : 0.08, ease: EASE_OUT }}
        >
          <AnimeBanner tone={tone}>{banner}</AnimeBanner>
        </motion.p>
        <p className={`fighter-name ${reduce ? "" : "anime-slam"}`} style={bigText(name, 40, 10, EPIC_WIDE)}>
          <EpicTitle text={name} tone={tone} />
        </p>
        {children}
      </div>
    </div>
  );
}
