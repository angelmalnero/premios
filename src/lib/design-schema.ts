import { z } from "zod";
import {
  BG_FX,
  CANVAS_H,
  CANVAS_W,
  type DesignDoc,
  ELEMENT_FX,
  ENTRANCES,
  IMAGE_FILTERS,
  LOOPS,
  MAX_DESIGN_CHARS,
  MAX_ELEMENTS,
  SHAPES,
  TRANSITIONS,
} from "./design";
import { CLIP_TYPES, MAX_CLIP_PARTS } from "./types";

// Validación de lo que llega del editor: nada se guarda sin pasar por aquí.

const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const num = (min: number, max: number) => z.number().finite().min(min).max(max);

const imageRef = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("image"), id: z.uuid() }),
  z.object({ kind: z.literal("photo"), id: z.uuid(), thumb: z.uuid() }),
  z.object({ kind: z.literal("live"), name: z.enum(["image", "background"]) }),
]);

const box = {
  id: z.string().regex(/^[a-z0-9]{1,16}$/),
  x: num(-CANVAS_W * 2, CANVAS_W * 3),
  y: num(-CANVAS_H * 2, CANVAS_H * 3),
  w: num(1, CANVAS_W * 4),
  h: num(1, CANVAS_H * 4),
  rot: num(-360, 360),
  opacity: num(0, 1),
  locked: z.boolean(),
  anim: z
    .object({
      fx: z.enum(ENTRANCES),
      click: z.number().int().min(0).max(40),
      delay: num(0, 30),
      dur: num(0.1, 10),
    })
    .nullable()
    .optional(),
  loop: z.enum(LOOPS).nullable().optional(),
  fx: z.enum(ELEMENT_FX).nullable().optional(),
};

const element = z.discriminatedUnion("t", [
  z.object({
    ...box,
    t: z.literal("text"),
    text: z.string().max(2000),
    font: z.enum(["serif", "sans"]),
    size: num(8, 600),
    weight: z.union([z.literal(400), z.literal(600), z.literal(800)]),
    color,
    align: z.enum(["left", "center", "right"]),
    lh: num(0.7, 3),
    upper: z.boolean(),
    shadow: z.boolean(),
    glow: z.boolean(),
    color2: color.nullable().optional(),
    outline: num(0, 40).optional(),
    outlineColor: color.optional(),
    tracking: num(-0.2, 1).optional(),
    label: color.nullable().optional(),
  }),
  z.object({
    ...box,
    t: z.literal("image"),
    src: imageRef,
    fit: z.enum(["cover", "contain"]),
    radius: num(0, 1000),
    frame: z.enum(["none", "polaroid", "border"]),
    filter: z.enum(IMAGE_FILTERS).optional(),
  }),
  z.object({
    ...box,
    t: z.literal("shape"),
    shape: z.enum(SHAPES),
    fill: color.nullable(),
    fill2: color.nullable(),
    stroke: color,
    strokeW: num(0, 100),
    radius: num(0, 1000),
  }),
  z.object({ ...box, t: z.literal("emoji"), emoji: z.string().min(1).max(16) }),
  z.object({
    ...box,
    t: z.literal("video"),
    media: z.object({
      id: z.uuid(),
      mime: z.enum(CLIP_TYPES),
      parts: z.number().int().min(1).max(MAX_CLIP_PARTS),
    }),
    fit: z.enum(["cover", "contain"]),
    radius: num(0, 1000),
    repeat: z.boolean(),
    sound: z.boolean(),
  }),
  z.object({
    ...box,
    t: z.literal("countdown"),
    seconds: z.number().int().min(1).max(24 * 3600),
    font: z.enum(["serif", "sans"]),
    color,
  }),
]);

const designSchema = z.object({
  v: z.literal(1),
  bg: z.object({
    color,
    color2: color.nullable(),
    angle: num(0, 360),
    image: imageRef.nullable(),
    dim: num(0, 1),
    blur: num(0, 60),
    embers: z.boolean(),
    fx: z.enum(BG_FX).optional(),
  }),
  els: z.array(element).max(MAX_ELEMENTS),
  notes: z.string().max(2000),
  transition: z.enum(TRANSITIONS).optional(),
});

/** Comprueba un diseño. Devuelve el diseño limpio o un mensaje de error. */
export function parseDesign(input: unknown): { ok: true; doc: DesignDoc } | { ok: false; error: string } {
  let size = 0;
  try {
    size = JSON.stringify(input).length;
  } catch {
    return { ok: false, error: "El diseño no es válido." };
  }
  if (size > MAX_DESIGN_CHARS) {
    return { ok: false, error: "La diapositiva tiene demasiadas cosas. Quita alguna." };
  }
  const parsed = designSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.path.length === 1 &&
        parsed.error.issues[0]?.path[0] === "els" &&
        parsed.error.issues[0]?.code === "too_big"
          ? `Caben ${MAX_ELEMENTS} elementos por diapositiva.`
          : "El diseño no es válido. Recarga la página y vuelve a probar.",
    };
  }
  const ids = new Set(parsed.data.els.map((el) => el.id));
  if (ids.size !== parsed.data.els.length) return { ok: false, error: "El diseño no es válido." };
  return { ok: true, doc: parsed.data as DesignDoc };
}
