"use server";

import { count, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { deleteUnusedImages } from "@/lib/admin-helpers";
import { getCurrentUser } from "@/lib/auth";
import {
  type CharacterLook,
  EXTRAS,
  LOOK_COLORS,
  lookImages,
  LOOK_OPTIONS,
  LOOK_SIZES,
  MAX_CHARACTERS,
  MAX_EXTRAS,
  MAX_LINE_LENGTH,
  MAX_LINES,
  MAX_PIECES,
  MAX_PRINT,
  PIECE_BOX,
  PIECE_LAYERS,
  PIECE_SHAPES,
  sampleLines,
  VOICE_SOUNDS,
} from "@/lib/characters";
import { drawPiece, strokesSchema } from "@/lib/piece-ai";
import { isUuid } from "@/lib/data";
import { getDb, schema } from "@/lib/db";
import type { ActionResult } from "@/lib/types";

const { galaCharacters, galaLines, galaMascots } = schema;

const NOT_ADMIN = { ok: false as const, error: "Solo el admin puede hacer esto." };

async function isAdmin() {
  return (await getCurrentUser())?.role === "admin";
}

const options = Object.fromEntries(
  Object.entries(LOOK_OPTIONS).map(([key, values]) => [key, z.enum(Object.keys(values) as [string, ...string[]])]),
);
const colors = Object.fromEntries(
  Object.keys(LOOK_COLORS).map((key) => [key, z.string().regex(/^#[0-9a-f]{6}$/i)]),
);
const sizes = Object.fromEntries(
  Object.entries(LOOK_SIZES).map(([key, { min, max }]) => [key, z.number().min(min).max(max)]),
);

const keysOf = <T extends object>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];
const within = ([min, max]: readonly [number, number]) => z.number().min(min).max(max);
const placed = {
  id: z.string().regex(/^[\w-]{1,40}$/),
  name: z.string().trim().max(60),
  x: within(PIECE_BOX.x),
  y: within(PIECE_BOX.y),
  size: within(PIECE_BOX.size),
  rotate: within(PIECE_BOX.rotate),
  flip: z.boolean(),
  layer: z.enum(keysOf(PIECE_LAYERS)),
};
const pieceSchema = z.discriminatedUnion("kind", [
  z.object({ ...placed, kind: z.literal("image"), image: z.uuid(), shape: z.enum(keysOf(PIECE_SHAPES)) }),
  z.object({ ...placed, kind: z.literal("drawing"), strokes: strokesSchema }),
]);

const characterSchema = z.object({
  name: z.string().trim().min(1, "Ponle un nombre.").max(30, "El nombre puede tener hasta 30 letras."),
  look: z.object({
    ...options,
    ...colors,
    ...sizes,
    extras: z
      .array(z.enum(Object.keys(EXTRAS) as [string, ...string[]]))
      .max(MAX_EXTRAS, `Puede llevar hasta ${MAX_EXTRAS} complementos.`)
      .transform((list) => [...new Set(list)]),
    printText: z.string().trim().max(MAX_PRINT * 4),
    printImage: z.uuid().nullable(),
    pieces: z.array(pieceSchema).max(MAX_PIECES, `Puede llevar hasta ${MAX_PIECES} piezas propias.`),
  }),
  voice: z.object({
    name: z.string().max(200),
    pitch: z.number().min(0.5).max(2),
    rate: z.number().min(0.5).max(2),
    sound: z.enum(keysOf(VOICE_SOUNDS)),
    clone: z.uuid().nullish(),
  }),
});

/** Crea un personaje o guarda los cambios de uno (con `id`). */
export async function saveCharacter(id: string | null, input: unknown): Promise<ActionResult<{ id: string }>> {
  if (!(await isAdmin())) return NOT_ADMIN;
  if (id !== null && !isUuid(id)) return { ok: false, error: "Ese personaje no existe." };
  const parsed = characterSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa los datos." };
  const values = { ...parsed.data, look: parsed.data.look as unknown as CharacterLook };

  const db = await getDb();
  if (id) {
    const [old] = await db.select({ look: galaCharacters.look }).from(galaCharacters).where(eq(galaCharacters.id, id));
    const [row] = await db
      .update(galaCharacters)
      .set(values)
      .where(eq(galaCharacters.id, id))
      .returning({ id: galaCharacters.id });
    if (!row) return { ok: false, error: "Ese personaje ya no existe." };
    const now = lookImages(values.look);
    const gone = lookImages(old?.look).filter((image) => !now.includes(image));
    if (gone.length) await deleteUnusedImages(db, gone);
    revalidatePath("/", "layout");
    return { ok: true, id: row.id };
  }
  const [total] = await db.select({ n: count() }).from(galaCharacters);
  if ((total?.n ?? 0) >= MAX_CHARACTERS) {
    return { ok: false, error: `Puede haber hasta ${MAX_CHARACTERS} personajes. Borra alguno antes.` };
  }
  const [row] = await db.insert(galaCharacters).values(values).returning({ id: galaCharacters.id });
  revalidatePath("/", "layout");
  return { ok: true, id: row.id };
}

/** Borra un personaje y todo lo que decía. */
export async function deleteCharacter(id: string): Promise<ActionResult> {
  if (!(await isAdmin())) return NOT_ADMIN;
  if (!isUuid(id)) return { ok: false, error: "Ese personaje no existe." };
  const db = await getDb();
  const [old] = await db
    .delete(galaCharacters)
    .where(eq(galaCharacters.id, id))
    .returning({ look: galaCharacters.look });
  const images = lookImages(old?.look);
  if (images.length) await deleteUnusedImages(db, images);
  revalidatePath("/", "layout");
  return { ok: true };
}

const keySchema = z
  .string()
  .regex(/^(lobby|intro|capsule|final|porra|credits|outro|(cat|vote|nom|res|slide):[0-9a-f-]{36})$/i);

const linesSchema = z
  .array(
    z.object({
      characterId: z.uuid(),
      moment: z.union([z.literal(0), z.literal(1)]),
      text: z
        .string()
        .trim()
        .min(1, "Hay una frase vacía.")
        .max(MAX_LINE_LENGTH, `Cada frase puede tener hasta ${MAX_LINE_LENGTH} letras.`),
      size: z.enum(["corner", "big"]),
    }),
  )
  .max(MAX_LINES, `Puede haber hasta ${MAX_LINES} frases por diapositiva.`);

/** Guarda todo lo que se dice en una diapositiva (sustituye lo que hubiera). */
export async function saveLines(galaKey: string, input: unknown): Promise<ActionResult> {
  if (!(await isAdmin())) return NOT_ADMIN;
  if (!keySchema.safeParse(galaKey).success) return { ok: false, error: "Esa diapositiva no existe." };
  const parsed = linesSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa las frases." };

  const db = await getDb();
  const known = new Set((await db.select({ id: galaCharacters.id }).from(galaCharacters)).map((c) => c.id));
  if (parsed.data.some((l) => !known.has(l.characterId))) {
    return { ok: false, error: "Uno de los personajes ya no existe. Recarga la página." };
  }
  await db.transaction(async (tx) => {
    await tx.delete(galaLines).where(eq(galaLines.galaKey, galaKey));
    if (parsed.data.length) {
      await tx.insert(galaLines).values(parsed.data.map((l, position) => ({ ...l, galaKey, position })));
    }
  });
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Une un personaje a un premio (o lo quita, con null). */
export async function setMascot(galaKey: string, characterId: string | null): Promise<ActionResult> {
  if (!(await isAdmin())) return NOT_ADMIN;
  if (!keySchema.safeParse(galaKey).success || !/^(cat|slide):/.test(galaKey)) {
    return { ok: false, error: "Ese premio no existe." };
  }
  const db = await getDb();
  if (characterId === null) {
    await db.delete(galaMascots).where(eq(galaMascots.galaKey, galaKey));
  } else {
    const [found] = isUuid(characterId)
      ? await db.select({ id: galaCharacters.id }).from(galaCharacters).where(eq(galaCharacters.id, characterId))
      : [];
    if (!found) return { ok: false, error: "Ese personaje ya no existe. Recarga la página." };
    await db
      .insert(galaMascots)
      .values({ galaKey, characterId })
      .onConflictDoUpdate({ target: galaMascots.galaKey, set: { characterId } });
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * Pone frases de ejemplo en las diapositivas que no tienen ninguna y reparte
 * personajes entre los premios que aún no tienen.
 */
export async function fillScript(characterIds: string[], keys: string[]): Promise<ActionResult<{ added: number }>> {
  if (!(await isAdmin())) return NOT_ADMIN;
  const ids = z.array(z.uuid()).min(1).max(MAX_CHARACTERS).safeParse(characterIds);
  const wanted = z.array(keySchema).max(2000).safeParse(keys);
  if (!ids.success || !wanted.success) return { ok: false, error: "Crea primero un personaje." };

  const db = await getDb();
  const known = new Set((await db.select({ id: galaCharacters.id }).from(galaCharacters)).map((c) => c.id));
  const cast = ids.data.filter((id) => known.has(id));
  if (!cast.length) return { ok: false, error: "Crea primero un personaje." };

  const added = await db.transaction(async (tx) => {
    const used = new Set((await tx.select({ key: galaLines.galaKey }).from(galaLines)).map((r) => r.key));
    const mascots = new Map(
      (await tx.select({ key: galaMascots.galaKey, id: galaMascots.characterId }).from(galaMascots)).map((m) => [m.key, m.id]),
    );
    // Cada premio lo lleva su personaje; si no tiene, por turnos.
    let award = -1;
    const fresh: { galaKey: string; characterId: string }[] = [];
    const rows = [...new Set(wanted.data)].flatMap((galaKey) => {
      const cat = /^(?:cat|vote|nom|res):(.+)$/.exec(galaKey)?.[1];
      if (galaKey.startsWith("cat:")) {
        award += 1;
        if (!mascots.has(galaKey)) {
          mascots.set(galaKey, cast[award % cast.length]);
          fresh.push({ galaKey, characterId: cast[award % cast.length] });
        }
      }
      if (used.has(galaKey)) return [];
      const n = Math.max(0, award);
      return sampleLines(galaKey, n).map((l, position) => ({
        ...l,
        galaKey,
        position,
        characterId: (cat && mascots.get(`cat:${cat}`)) || cast[n % cast.length],
      }));
    });
    if (rows.length) await tx.insert(galaLines).values(rows);
    if (fresh.length) await tx.insert(galaMascots).values(fresh).onConflictDoNothing();
    return new Set(rows.map((r) => r.galaKey)).size;
  });
  revalidatePath("/", "layout");
  return { ok: true, added };
}

/** Saca a todos los personajes de la gala: sus frases y los premios que llevan. */
export async function clearScript(): Promise<ActionResult> {
  if (!(await isAdmin())) return NOT_ADMIN;
  const db = await getDb();
  await db.transaction(async (tx) => {
    await tx.delete(galaLines);
    await tx.delete(galaMascots);
  });
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Dibuja con IA un complemento a partir de una idea y, si se quiere, una foto. */
export async function createPiece(
  idea: string,
  image: string | null,
): Promise<ActionResult<Awaited<ReturnType<typeof drawPiece>>>> {
  if (!(await isAdmin())) return NOT_ADMIN;
  const text = typeof idea === "string" ? idea.trim().slice(0, 300) : "";
  if (!text && !image) return { ok: false, error: "Escribe qué quieres o sube una foto." };
  if (image !== null && !isUuid(image)) return { ok: false, error: "Esa foto no existe." };
  try {
    return { ok: true, ...(await drawPiece(text, image)) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "No se pudo crear. Prueba otra vez." };
  }
}
