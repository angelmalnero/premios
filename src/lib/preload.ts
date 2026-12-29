// Descarga imágenes antes de que hagan falta. Cada una se pide una sola vez.
import { imageRefUrl } from "./design";
import { designOf, type Slide } from "./gala";
import type { ShowData } from "./types";

const asked = new Set<string>();

export function preloadImages(srcs: (string | null | undefined)[]) {
  for (const src of srcs) {
    if (!src || asked.has(src)) continue;
    asked.add(src);
    const img = new Image();
    img.decoding = "async";
    // Si falla (se cortó la red), que se pueda volver a pedir.
    img.onerror = () => asked.delete(src);
    img.src = src;
  }
}

/** Todas las fotos y fondos que enseña una diapositiva al salir. */
export function imagesOfSlide(slide: Slide, data: ShowData): (string | null)[] {
  const design = designOf(slide);
  if (design) {
    const refs = [design.bg.image, ...design.els.map((el) => (el.t === "image" ? el.src : null))];
    // Las que cambian solas son la foto y el fondo de la categoría.
    const own = slide.kind === "category" ? [slide.category.image, slide.category.background] : [];
    return [...own, ...refs.map((ref) => (ref && ref.kind !== "live" ? imageRefUrl(ref) : null))];
  }
  switch (slide.kind) {
    case "category":
      return [slide.category.image, slide.category.background];
    case "vote":
    case "nominees":
    case "results":
      return [slide.category.background, ...slide.category.nominees.map((n) => n.image)];
    case "custom":
      // El tráiler y el año llevan decenas de fotos: aquí, solo las primeras.
      return [slide.slide.image, ...slide.slide.photos.slice(0, 8), ...(slide.slide.months[0]?.photos ?? []).slice(0, 6)];
    case "intro":
    case "outro":
      return data.photos;
    case "credits":
      return data.photos.slice(0, 28);
    case "final":
      return data.categories.flatMap((c) => c.nominees.filter((n) => n.votes > 0).map((n) => n.image));
    default:
      return [];
  }
}
