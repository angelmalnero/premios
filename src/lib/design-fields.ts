// Portada, entrada de cada premio y despedida: diapositivas fijas de la gala
// que el admin puede diseñar. Llevan campos que se rellenan solos ({evento},
// {categoria}…), así que un solo diseño sirve para todos los premios.
import {
  type Animation,
  blankDesign,
  type DesignDoc,
  type DesignElement,
  type DesignFields,
  emojiDefaults,
  type LiveImage,
  newElementId,
  shapeDefaults,
  textDefaults,
} from "./design";

export const FIXED_KEYS = ["intro", "category", "outro"] as const;
export type FixedKey = (typeof FIXED_KEYS)[number];

export function isFixedKey(value: unknown): value is FixedKey {
  return typeof value === "string" && (FIXED_KEYS as readonly string[]).includes(value);
}

/** Para títulos y botones. */
export const FIXED_TITLE: Record<FixedKey, string> = {
  intro: "Portada",
  category: "Entrada de cada premio",
  outro: "Despedida",
};

/** Para frases («sale en la portada»). */
export const FIXED_NAME: Record<FixedKey, string> = {
  intro: "la portada",
  category: "la entrada de los premios",
  outro: "la despedida",
};

export const FIXED_HINT: Record<FixedKey, string> = {
  intro: "Lo primero que se ve al empezar la gala.",
  category: "Un solo diseño para todos los premios: el nombre, el número y quién lo entrega se cambian solos.",
  outro: "El cierre, después de los créditos.",
};

export type FieldInfo = { token: string; label: string };

export const FIELDS: Record<FixedKey, FieldInfo[]> = {
  intro: [
    { token: "evento", label: "Nombre de la gala" },
    { token: "premios", label: "Número de premios" },
    { token: "votantes", label: "Número de votantes" },
    { token: "votos", label: "Número de votos" },
  ],
  category: [
    { token: "categoria", label: "Nombre del premio" },
    { token: "descripcion", label: "Descripción" },
    { token: "numero", label: "Número del premio" },
    { token: "total", label: "Total de premios" },
    { token: "nominados", label: "Número de nominados" },
    { token: "presenta", label: "Quién lo entrega" },
    { token: "entrega", label: "«Entrega el premio…» (vacío si nadie)" },
    { token: "evento", label: "Nombre de la gala" },
  ],
  outro: [
    { token: "evento", label: "Nombre de la gala" },
    { token: "premios", label: "Número de premios" },
    { token: "votantes", label: "Número de votantes" },
  ],
};

export const LIVE_IMAGES: Record<FixedKey, { name: LiveImage; label: string }[]> = {
  intro: [],
  category: [
    { name: "image", label: "Foto del premio" },
    { name: "background", label: "Foto de fondo del premio" },
  ],
  outro: [],
};

type Totals = { eventName: string; categories: number; voters: number; votes: number };

export function introFields(t: Totals): DesignFields {
  return {
    text: {
      evento: t.eventName,
      premios: String(t.categories),
      votantes: String(t.voters),
      votos: String(t.votes),
    },
    images: {},
  };
}

export function outroFields(t: Totals): DesignFields {
  return introFields(t);
}

export function categoryFields(
  c: {
    title: string;
    description: string;
    nominees: number;
    presenter: string;
    image: string | null;
    background: string | null;
  },
  index: number,
  total: number,
  eventName: string,
): DesignFields {
  return {
    text: {
      categoria: c.title,
      descripcion: c.description,
      numero: String(index + 1),
      total: String(total),
      nominados: String(c.nominees),
      presenta: c.presenter,
      entrega: c.presenter ? `Entrega el premio ${c.presenter}` : "",
      evento: eventName,
    },
    images: { image: c.image, background: c.background },
  };
}

/* ───── Diseño de partida: parecido al automático, pero ya editable ───── */

type Draft = DesignElement extends infer T ? (T extends DesignElement ? Omit<T, "id"> : never) : never;

const anim = (fx: Animation["fx"], delay = 0, dur = 0.8, click = 0): Animation => ({ fx, click, delay, dur });

function text(kind: "title" | "body", patch: Partial<Extract<DesignElement, { t: "text" }>>): Draft {
  return { ...textDefaults(kind), ...patch } as Draft;
}

function doc(els: Draft[], extra: Partial<DesignDoc> = {}): DesignDoc {
  return { ...blankDesign(), ...extra, els: els.map((el) => ({ ...el, id: newElementId() }) as DesignElement) };
}

export function defaultFixedDesign(key: FixedKey): DesignDoc {
  const base = blankDesign().bg;
  if (key === "intro") {
    return doc(
      [
        text("body", { text: "Empieza la gala", x: 140, y: 300, w: 1000, h: 60, size: 40, weight: 800, color: "#f2a366", align: "left", upper: true, anim: anim("fade") }),
        text("title", { text: "{evento}", x: 130, y: 370, w: 1340, h: 200, size: 180, align: "left", lh: 0.98, anim: anim("rise", 0.2, 1) }),
        { ...shapeDefaults("line"), x: 140, y: 600, w: 220, h: 8, anim: anim("wipe", 0.9, 0.6) },
        text("body", { text: "{premios} premios · {votantes} votantes", x: 140, y: 650, w: 1200, h: 70, size: 52, color: "#ffffff", align: "left", anim: anim("fade", 1.2) }),
      ],
      { bg: { ...base, color: "#0a1011", color2: "#2a1a10", angle: 150 }, transition: "fade" },
    );
  }
  if (key === "category") {
    return doc(
      [
        text("title", { text: "{numero}", x: 1000, y: 330, w: 700, h: 640, size: 600, color: "#639da7", align: "right", upper: false, shadow: false, opacity: 0.18, anim: anim("left", 0, 1.6) }),
        text("body", { text: "Premio {numero} de {total}", x: 140, y: 210, w: 1000, h: 60, size: 40, weight: 800, color: "#f2a366", align: "left", upper: true, anim: anim("fade") }),
        text("title", { text: "{categoria}", x: 130, y: 280, w: 1200, h: 170, size: 150, align: "left", lh: 0.98, anim: anim("rise", 0.1, 0.9) }),
        { ...shapeDefaults("line"), x: 140, y: 490, w: 220, h: 8, anim: anim("wipe", 0.55, 0.6) },
        text("body", { text: "{descripcion}", x: 140, y: 540, w: 1000, h: 120, size: 40, weight: 400, align: "left", lh: 1.3, anim: anim("fade", 0.75) }),
        text("body", { text: "{entrega}", x: 140, y: 720, w: 1100, h: 60, size: 44, weight: 600, color: "#f2a366", align: "left", anim: anim("rise", 1.2) }),
      ],
      { bg: { ...base, image: { kind: "live", name: "background" }, dim: 0.7, blur: 4 } },
    );
  }
  return doc(
    [
      { ...emojiDefaults("🎉"), x: 700, y: 110, w: 200, h: 200, anim: anim("pop", 0, 0.7), loop: "swing" },
      text("body", { text: "Fin de la gala", x: 300, y: 340, w: 1000, h: 60, size: 40, weight: 800, color: "#f2a366", upper: true, anim: anim("fade", 0.2) }),
      text("title", { text: "Hasta el año que viene", x: 150, y: 410, w: 1300, h: 180, size: 150, anim: anim("zoom", 0.35, 1) }),
      text("body", { text: "Gracias por votar en {evento}.", x: 200, y: 650, w: 1200, h: 60, size: 48, weight: 400, anim: anim("fade", 1.2) }),
    ],
    { bg: { ...base, color: "#0a1011", color2: "#2a1a10", angle: 200 }, transition: "zoom" },
  );
}
