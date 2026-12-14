// Diapositivas libres: un lienzo de 1600×900 con elementos colocados a mano.
// Lo comparten el editor, la gala, las miniaturas y el servidor (que lo
// valida), así que no depende ni del navegador ni del servidor.

export const CANVAS_W = 1600;
export const CANVAS_H = 900;
export const MAX_ELEMENTS = 60;
/** Tamaño máximo del diseño guardado (en caracteres de JSON). */
export const MAX_DESIGN_CHARS = 200_000;

/** Foto subida a mano (tabla images) o foto del álbum. */
export type ImageRef =
  | { kind: "image"; id: string }
  | { kind: "photo"; id: string; thumb: string }
  /** Foto que cambia sola (la de cada categoría en su entrada). */
  | { kind: "live"; name: LiveImage };

export type LiveImage = "image" | "background";

/** Textos e imágenes que se rellenan solos en la gala. */
export type DesignFields = {
  text: Record<string, string>;
  images: Partial<Record<LiveImage, string | null>>;
};

/** Cambia {campo} por su valor. Lo que no es un campo conocido, se queda. */
export function fillFields(text: string, fields: DesignFields | null | undefined) {
  if (!fields) return text;
  return text.replace(/\{([a-z]+)\}/g, (match, key: string) => fields.text[key] ?? match);
}

/** Cómo entra un elemento en la gala. */
export const ENTRANCES = [
  "fade",
  "rise",
  "drop",
  "left",
  "right",
  "zoom",
  "pop",
  "blur",
  "spin",
  "wipe",
  "typewriter",
  "flip",
  "bounce",
  "stamp",
  "unfold",
  "swirl",
  "glitch",
] as const;
export type Entrance = (typeof ENTRANCES)[number];

/** Movimiento que no para mientras la diapositiva está en pantalla. */
export const LOOPS = ["float", "pulse", "swing", "spin", "glow", "shake", "bounce", "wobble", "heartbeat", "rainbow", "shimmer"] as const;
export type LoopEffect = (typeof LOOPS)[number];

export type Animation = {
  fx: Entrance;
  /** 0: sale con la diapositiva. 1, 2, 3…: sale en ese clic. */
  click: number;
  /** Espera antes de entrar, en segundos (desde la diapositiva o desde su clic). */
  delay: number;
  /** Lo que tarda en entrar, en segundos. */
  dur: number;
};

export const TRANSITIONS = [
  "slide",
  "fade",
  "zoom",
  "rise",
  "blur",
  "flip",
  "spin",
  "through",
  "curtain",
  "flash",
  "glitch",
  "none",
] as const;
export type Transition = (typeof TRANSITIONS)[number];

/** Vídeo o GIF subido a la gala (va a trozos, como las canciones). */
export type MediaRef = { id: string; mime: string; parts: number };

type Box = {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Giro en grados. */
  rot: number;
  /** 0 a 1. */
  opacity: number;
  locked: boolean;
  /** Entrada animada (sin ella, está desde el principio). */
  anim?: Animation | null;
  /** Sombra o neón alrededor del elemento. */
  fx?: ElementFx | null;
  /** Movimiento continuo. */
  loop?: LoopEffect | null;
};

export const ELEMENT_FX = ["soft", "hard", "neon", "lifted"] as const;
export type ElementFx = (typeof ELEMENT_FX)[number];

export const IMAGE_FILTERS = ["none", "bw", "sepia", "vivid", "warm", "cold", "dream", "noir"] as const;
export type ImageFilter = (typeof IMAGE_FILTERS)[number];

export const SHAPES = ["rect", "ellipse", "triangle", "diamond", "star", "burst", "heart", "arrow", "hexagon"] as const;
export type ShapeKind = (typeof SHAPES)[number];

export const BG_FX = ["none", "stars", "aurora", "spotlights", "confetti", "bokeh", "rays"] as const;
export type BackgroundFx = (typeof BG_FX)[number];

export type TextElement = Box & {
  t: "text";
  text: string;
  font: "serif" | "sans";
  size: number;
  weight: 400 | 600 | 800;
  color: string;
  align: "left" | "center" | "right";
  /** Interlineado. */
  lh: number;
  upper: boolean;
  shadow: boolean;
  glow: boolean;
  /** Segundo color: el texto lleva un degradado. */
  color2?: string | null;
  /** Contorno de las letras, en px (0: sin contorno). */
  outline?: number;
  outlineColor?: string;
  /** Espacio entre letras, en em. */
  tracking?: number;
  /** Fondo tipo etiqueta detrás del texto. */
  label?: string | null;
};

export type ImageElement = Box & {
  t: "image";
  src: ImageRef;
  fit: "cover" | "contain";
  radius: number;
  frame: "none" | "polaroid" | "border";
  /** Filtro de color de la foto. */
  filter?: ImageFilter;
};

export type ShapeElement = Box & {
  t: "shape";
  shape: ShapeKind;
  /** null: sin relleno. */
  fill: string | null;
  /** Segundo color: degradado de arriba abajo. */
  fill2: string | null;
  stroke: string;
  strokeW: number;
  radius: number;
};

export type EmojiElement = Box & { t: "emoji"; emoji: string };

export type VideoElement = Box & {
  t: "video";
  media: MediaRef;
  fit: "cover" | "contain";
  radius: number;
  /** Repetir el vídeo al acabar. */
  repeat: boolean;
  /** Con sonido (solo en la pantalla grande). */
  sound: boolean;
};

export type CountdownElement = Box & {
  t: "countdown";
  /** Segundos que cuenta desde que sale la diapositiva. */
  seconds: number;
  font: "serif" | "sans";
  color: string;
};

export type DesignElement =
  | TextElement
  | ImageElement
  | ShapeElement
  | EmojiElement
  | CountdownElement
  | VideoElement;

export type DesignBackground = {
  color: string;
  /** Segundo color: degradado. */
  color2: string | null;
  angle: number;
  image: ImageRef | null;
  /** Oscurecer la foto de fondo, 0 a 1. */
  dim: number;
  /** Desenfoque de la foto de fondo, en píxeles del lienzo. */
  blur: number;
  /** Brasas de la gala subiendo. */
  embers: boolean;
  /** Fondo animado encima del color. */
  fx?: BackgroundFx;
};

export type DesignDoc = {
  v: 1;
  bg: DesignBackground;
  els: DesignElement[];
  /** Notas para quien presenta (salen en el mando). */
  notes: string;
  /** Cómo entra la diapositiva (por defecto, deslizando). */
  transition?: Transition;
};

/** Colores de la gala, para elegir rápido. */
export const SWATCHES = [
  "#ffffff",
  "#f2a366",
  "#ff9f59",
  "#639da7",
  "#283f43",
  "#141f21",
  "#072533",
  "#0a1011",
  "#fbf4e6",
  "#e3ad62",
  "#ff8a7a",
  "#000000",
];

export const EMOJIS = [
  "🏆", "🥇", "🎉", "🥂", "🍾", "✨", "🔥", "❤️",
  "😂", "😮", "👏", "🎤", "📸", "🎬", "⭐", "👑",
  "🍻", "🎂", "🎁", "💃", "🕺", "🙌", "😎", "🤫",
];

export function imageRefUrl(ref: ImageRef, fields?: DesignFields | null): string | null {
  if (ref.kind === "live") return fields?.images[ref.name] ?? null;
  return ref.kind === "image" ? `/api/images/${ref.id}` : `/api/album/${ref.id}`;
}

/** Miniatura que hace de fondo mientras carga la grande. */
export function imageRefThumb(ref: ImageRef) {
  return ref.kind === "photo" ? `/api/images/${ref.thumb}` : null;
}

export function newElementId() {
  return Math.random().toString(36).slice(2, 10);
}

export function blankDesign(title = ""): DesignDoc {
  return {
    v: 1,
    bg: { color: "#0a1011", color2: "#072533", angle: 160, image: null, dim: 0.5, blur: 0, embers: true },
    els: title
      ? [
          {
            ...textDefaults("title"),
            id: newElementId(),
            text: title,
            x: 160,
            y: 330,
            w: 1280,
            h: 200,
          },
        ]
      : [],
    notes: "",
  };
}

const BOX = { rot: 0, opacity: 1, locked: false };

/** Texto nuevo: título grande o texto normal. */
export function textDefaults(kind: "title" | "body"): Omit<TextElement, "id"> {
  return kind === "title"
    ? {
        ...BOX,
        t: "text",
        x: 200,
        y: 340,
        w: 1200,
        h: 180,
        text: "Título",
        font: "serif",
        size: 140,
        weight: 400,
        color: "#ffffff",
        align: "center",
        lh: 1,
        upper: true,
        shadow: true,
        glow: false,
      }
    : {
        ...BOX,
        t: "text",
        x: 400,
        y: 400,
        w: 800,
        h: 100,
        text: "Escribe aquí",
        font: "sans",
        size: 48,
        weight: 600,
        color: "#ffffff",
        align: "center",
        lh: 1.25,
        upper: false,
        shadow: false,
        glow: false,
      };
}

export function shapeDefaults(kind: ShapeKind | "line"): Omit<ShapeElement, "id"> {
  if (kind === "line") {
    return {
      ...BOX,
      t: "shape",
      shape: "rect",
      x: 500,
      y: 447,
      w: 600,
      h: 6,
      fill: "#f2a366",
      fill2: null,
      stroke: "#ffffff",
      strokeW: 0,
      radius: 3,
    };
  }
  return {
    ...BOX,
    t: "shape",
    shape: kind,
    x: kind === "arrow" ? 500 : 600,
    y: kind === "arrow" ? 300 : 250,
    w: kind === "arrow" ? 600 : 400,
    h: kind === "arrow" ? 300 : 400,
    fill: "#f2a366",
    fill2: null,
    stroke: "#ffffff",
    strokeW: 0,
    radius: kind === "rect" ? 16 : 0,
  };
}

export function emojiDefaults(emoji: string): Omit<EmojiElement, "id"> {
  return { ...BOX, t: "emoji", emoji, x: 700, y: 350, w: 200, h: 200 };
}

export function countdownDefaults(): Omit<CountdownElement, "id"> {
  return {
    ...BOX,
    t: "countdown",
    seconds: 300,
    font: "serif",
    color: "#f2a366",
    x: 500,
    y: 300,
    w: 600,
    h: 300,
  };
}

/** Foto nueva, encajada en el lienzo con su forma. */
export function imageDefaults(src: ImageRef, ratio: number): Omit<ImageElement, "id"> {
  const safe = Number.isFinite(ratio) && ratio > 0 ? ratio : 4 / 3;
  let w = 720;
  let h = w / safe;
  if (h > 600) {
    h = 600;
    w = h * safe;
  }
  return {
    ...BOX,
    t: "image",
    src,
    fit: "cover",
    radius: 8,
    frame: "none",
    x: Math.round((CANVAS_W - w) / 2),
    y: Math.round((CANVAS_H - h) / 2),
    w: Math.round(w),
    h: Math.round(h),
  };
}

export function isGif(media: MediaRef) {
  return media.mime === "image/gif";
}

export function videoDefaults(media: MediaRef, ratio: number): Omit<VideoElement, "id"> {
  const box = imageDefaults({ kind: "image", id: "" }, ratio);
  return {
    ...BOX,
    t: "video",
    media,
    fit: "cover",
    radius: 8,
    repeat: true,
    sound: false,
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
  };
}

/**
 * Clics que tiene una diapositiva: cada número de clic distinto es un paso,
 * aunque haya huecos (1, 3, 7 son tres clics).
 */
export function clickSteps(doc: DesignDoc) {
  return [...new Set(doc.els.map((el) => el.anim?.click ?? 0).filter((c) => c > 0))].sort((a, b) => a - b);
}

/** En qué paso sale cada elemento (0: con la diapositiva). */
export function stepOfElement(el: DesignElement, steps: number[]) {
  const click = el.anim?.click ?? 0;
  return click > 0 ? steps.indexOf(click) + 1 : 0;
}

/** Fotos que usa un diseño (para no borrarlas mientras sigan ahí). */
export function designRefs(doc: DesignDoc) {
  const imageIds = new Set<string>();
  const photoIds = new Set<string>();
  const mediaIds = new Set<string>();
  const add = (ref: ImageRef | null) => {
    if (!ref) return;
    if (ref.kind === "live") return;
    if (ref.kind === "image") imageIds.add(ref.id);
    else {
      photoIds.add(ref.id);
      imageIds.add(ref.thumb);
    }
  };
  add(doc.bg.image);
  for (const el of doc.els) {
    if (el.t === "image") add(el.src);
    if (el.t === "video") mediaIds.add(el.media.id);
  }
  return { imageIds: [...imageIds], photoIds: [...photoIds], mediaIds: [...mediaIds] };
}

/** "5:00" a partir de segundos. */
export function clock(seconds: number) {
  const s = Math.max(0, Math.ceil(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}
