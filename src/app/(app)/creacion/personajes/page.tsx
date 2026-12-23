import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { hasReveal } from "@/lib/characters";
import { getPresentationData } from "@/lib/data";
import { aiReady } from "@/lib/piece-ai";
import { buildSlides, slideLabel } from "@/lib/gala";
import { SectionHead } from "../tabs";
import { Script, type ScriptSlide } from "./script";
import { Workshop } from "./workshop";

export const metadata: Metadata = { title: "Personajes · Creación" };

// Dibujar un complemento con IA puede tardar un par de minutos.
export const maxDuration = 300;

export default async function CharactersPage() {
  await requireAdmin();
  const data = await getPresentationData({ withResults: true, lite: true });
  const cast = data.cast ?? { characters: [], lines: [], mascots: {} };
  const slides: ScriptSlide[] = buildSlides(data, { lobby: true }).map((s) => ({
    key: s.key,
    label: slideLabel(s),
    reveal: hasReveal(s),
    quiz: s.kind === "custom" && s.slide.kind === "quiz",
    award: s.kind === "category" || (s.kind === "custom" && s.slide.kind === "award"),
  }));
  return (
    <div className="mx-auto max-w-[1440px] px-4 pb-16 sm:px-6 md:px-[72px]">
      <SectionHead
        title="Personajes"
        intro="Crea a tus presentadores, escribe lo que tienen que decir y lo dirán en voz alta en la gala."
      />
      <Workshop characters={cast.characters} ai={aiReady()} />
      <Script characters={cast.characters} lines={cast.lines} mascots={cast.mascots} slides={slides} />
    </div>
  );
}
