// Guion de la gala: qué diapositivas hay, en qué orden y cómo se avanza.
// Lo usan la presentación, el mando y el servidor (para saber qué resultados
// se pueden enseñar ya), así que no depende de nada del navegador ni del servidor.
import { clickSteps, type DesignDoc } from "./design";
import type {
  GalaPoll,
  GalaReveal,
  PorraEntry,
  ShowCategory,
  ShowData,
  ShowDesigns,
  ShowNominee,
  ShowSlide,
} from "./types";

export type Slide =
  | { kind: "lobby"; key: "lobby" }
  | { kind: "intro"; key: "intro"; design: DesignDoc | null }
  | { kind: "capsule"; key: "capsule"; notes: ShowData["capsule"] }
  | { kind: "category"; key: string; category: ShowCategory; index: number; design: DesignDoc | null }
  | { kind: "vote"; key: string; category: ShowCategory; index: number }
  | { kind: "nominees"; key: string; category: ShowCategory; index: number }
  | { kind: "results"; key: string; category: ShowCategory; index: number }
  | { kind: "custom"; key: string; slide: ShowSlide }
  | { kind: "final"; key: "final" }
  | { kind: "porra"; key: "porra" }
  | { kind: "credits"; key: "credits" }
  | { kind: "outro"; key: "outro"; design: DesignDoc | null };

type Structure = Pick<ShowData, "categories" | "slides" | "order" | "porraPlayers" | "people"> & {
  designs?: ShowDesigns;
  capsule?: ShowData["capsule"];
};

/** Como mucho tantas predicciones se abren, una por clic. */
export const MAX_CAPSULE = 40;

/**
 * Guion de la gala. Con `lobby`, empieza en la sala de espera (en directo,
 * mientras la gente entra con el móvil).
 */
export function buildSlides(data: Structure, { lobby = false }: { lobby?: boolean } = {}): Slide[] {
  const d = data.designs;
  const intro: Slide = { kind: "intro", key: "intro", design: d?.intro ?? null };
  const slides: Slide[] = lobby ? [{ kind: "lobby", key: "lobby" }, intro] : [intro];
  // La cápsula del tiempo del año pasado se abre nada más empezar.
  if (data.capsule?.length) slides.push({ kind: "capsule", key: "capsule", notes: data.capsule.slice(0, MAX_CAPSULE) });
  const byCategory = new Map(data.categories.map((c) => [c.id, c]));
  const bySlide = new Map(data.slides.map((s) => [s.id, s]));
  let index = 0;

  for (const item of data.order) {
    if (item.type === "slide") {
      const slide = bySlide.get(item.id);
      if (slide) slides.push({ kind: "custom", key: `slide:${slide.id}`, slide });
      continue;
    }
    const category = byCategory.get(item.id);
    if (!category || category.nominees.length === 0) continue;
    const c = category.id;
    slides.push({ kind: "category", key: `cat:${c}`, category, index, design: d?.category ?? null });
    if (category.liveVote) slides.push({ kind: "vote", key: `vote:${c}`, category, index });
    slides.push({ kind: "nominees", key: `nom:${c}`, category, index });
    if (!category.hideVotes) slides.push({ kind: "results", key: `res:${c}`, category, index });
    index += 1;
  }

  if (index > 0) slides.push({ kind: "final", key: "final" });
  if (data.porraPlayers > 0) slides.push({ kind: "porra", key: "porra" });
  if (data.people.length > 0) slides.push({ kind: "credits", key: "credits" });
  slides.push({ kind: "outro", key: "outro", design: d?.outro ?? null });
  return slides;
}

/** Categorías que salen en la gala (las que tienen nominados). */
export function galaCategories(data: Pick<ShowData, "categories" | "order">) {
  const byId = new Map(data.categories.map((c) => [c.id, c]));
  return data.order
    .filter((item) => item.type === "category")
    .map((item) => byId.get(item.id))
    .filter((c): c is ShowCategory => Boolean(c && c.nominees.length > 0));
}

/** Diseño hecho a mano de una diapositiva (libre, portada, entrada de premio o despedida). */
export function designOf(slide: Slide): DesignDoc | null {
  if (slide.kind === "custom") return slide.slide.kind === "design" ? slide.slide.design : null;
  if (slide.kind === "intro" || slide.kind === "category" || slide.kind === "outro") return slide.design;
  return null;
}

/** Pasos dentro de una diapositiva: los nominados y los premios especiales se destapan. */
export function stepsOf(slide: Slide) {
  if (slide.kind === "nominees") return 2;
  if (slide.kind === "custom" && slide.slide.kind === "award") return 2;
  // Quiz: pregunta y respuesta.
  if (slide.kind === "custom" && slide.slide.kind === "quiz") return 2;
  if (slide.kind === "capsule") return 1 + slide.notes.length;
  // Diseñada a mano: un paso más por cada clic con animación.
  const design = designOf(slide);
  if (design) return 1 + clickSteps(design).length;
  return 1;
}

export function indexOfKey(slides: Slide[], key: string) {
  const i = slides.findIndex((s) => s.key === key);
  if (i !== -1) return i;
  // Sin sala de espera en este guion: la portada.
  const intro = slides.findIndex((s) => s.key === "intro");
  return intro === -1 ? 0 : intro;
}

/** Siguiente o anterior. Hacia atrás, la diapositiva se ve ya destapada. */
export function moveGala(
  slides: Slide[],
  at: { key: string; step: number },
  delta: 1 | -1,
): { key: string; step: number } {
  const i = indexOfKey(slides, at.key);
  const slide = slides[i];
  const step = Math.min(at.step, stepsOf(slide) - 1);
  if (delta === 1) {
    if (step < stepsOf(slide) - 1) return { key: slide.key, step: step + 1 };
    const next = slides[i + 1];
    return next ? { key: next.key, step: 0 } : { key: slide.key, step };
  }
  const prev = slides[i - 1];
  return prev ? { key: prev.key, step: stepsOf(prev) - 1 } : { key: slide.key, step: 0 };
}

/**
 * Categorías cuyos resultados ya se pueden ver estando en `at`: las que
 * ya se han destapado (o se están destapando ahora mismo).
 */
export function revealedCategoryIds(slides: Slide[], at: { key: string; step: number }) {
  const current = indexOfKey(slides, at.key);
  const ids: string[] = [];
  slides.forEach((slide, i) => {
    if (slide.kind !== "nominees") return;
    if (i < current || (i === current && at.step >= 1)) ids.push(slide.category.id);
  });
  return ids;
}

/** Premios especiales ya destapados estando en `at`. */
export function revealedAwardIds(slides: Slide[], at: { key: string; step: number }) {
  const current = indexOfKey(slides, at.key);
  const ids: string[] = [];
  slides.forEach((slide, i) => {
    if (slide.kind !== "custom" || slide.slide.kind !== "award") return;
    if (i < current || (i === current && at.step >= 1)) ids.push(slide.slide.id);
  });
  return ids;
}

/** Puntos de una respuesta: 1000 al instante, 500 en el último segundo, 0 si falla. */
export function quizPoints(right: boolean, elapsedMs: number, seconds: number) {
  if (!right) return 0;
  return Math.round(1000 - 500 * Math.min(1, Math.max(0, elapsedMs) / (seconds * 1000)));
}

/** Ids de las preguntas del quiz ya destapadas estando en `at`. */
export function revealedQuizIds(slides: Slide[], at: { key: string; step: number }) {
  const current = indexOfKey(slides, at.key);
  return slides.flatMap((slide, i) =>
    slide.kind === "custom" && slide.slide.kind === "quiz" && (i < current || (i === current && at.step >= 1))
      ? [slide.slide.id]
      : [],
  );
}

export function porraRevealed(slides: Slide[], at: { key: string }) {
  const porra = slides.findIndex((s) => s.kind === "porra");
  return porra !== -1 && indexOfKey(slides, at.key) >= porra;
}

export function winnersOf(c: { nominees: ShowNominee[] }) {
  const max = Math.max(0, ...c.nominees.map((n) => n.votes));
  return max > 0 ? c.nominees.filter((n) => n.votes === max) : [];
}

export function joinNames(names: string[]) {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} y ${names.at(-1)}`;
}

/** Título corto de una diapositiva, para el mando. */
export function slideLabel(slide: Slide) {
  switch (slide.kind) {
    case "lobby":
      return "Sala de espera";
    case "intro":
      return "Portada";
    case "capsule":
      return "La cápsula del tiempo";
    case "category":
      return `${slide.category.title}: presentación`;
    case "vote":
      return `${slide.category.title}: votación en directo`;
    case "nominees":
      return `${slide.category.title}: nominados y ganador`;
    case "results":
      return `${slide.category.title}: votos`;
    case "custom":
      return slide.slide.title;
    case "final":
      return "Palmarés";
    case "porra":
      return "La porra";
    case "credits":
      return "Créditos";
    case "outro":
      return "Despedida";
  }
}

/** Mete en los datos los resultados que ya se han destapado en directo. */
export function mergeReveal(
  data: ShowData,
  reveal: GalaReveal,
  porra: PorraEntry[] | null,
  awards: GalaPoll["awards"],
): ShowData {
  if (Object.keys(reveal).length === 0 && porra === null && Object.keys(awards).length === 0) {
    return data;
  }
  return {
    ...data,
    porra: porra ?? data.porra,
    slides: data.slides.map((x) => (awards[x.id] ? { ...x, ...awards[x.id] } : x)),
    categories: data.categories.map((c) => {
      const r = reveal[c.id];
      if (!r) return c;
      const nominees = c.nominees.map((n) => ({
        ...n,
        votes: r.votes[n.id] ?? 0,
        reasons: r.reasons[n.id] ?? [],
      }));
      return { ...c, nominees, totalVotes: nominees.reduce((sum, n) => sum + n.votes, 0) };
    }),
  };
}


/**
 * Canción que debe sonar en esta diapositiva y fase (0 presentar, 1
 * destapando, 2 destapado). Si es la misma que ya suena, sigue sonando.
 */
export function songFor(
  slide: Slide,
  phase: 0 | 1 | 2,
  music: ShowData["music"],
): { id: string; loop: boolean } | null {
  switch (slide.kind) {
    case "lobby":
    case "intro":
      return music.lobby ? { id: music.lobby, loop: true } : null;
    case "nominees":
      return phase === 2 && slide.category.song ? { id: slide.category.song, loop: false } : null;
    case "results":
      return slide.category.song ? { id: slide.category.song, loop: false } : null;
    case "custom":
      if (!slide.slide.song) return null;
      if (slide.slide.kind === "award" && phase !== 2) return null;
      return { id: slide.slide.song, loop: false };
    case "credits":
    case "outro":
      return music.credits ? { id: music.credits, loop: false } : null;
    default:
      return null;
  }
}
