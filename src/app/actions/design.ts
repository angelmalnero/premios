"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { deleteUnusedImages, nextGalaPosition, placeGalaItem, readGalaOrder } from "@/lib/admin-helpers";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/data";
import { getDb, schema } from "@/lib/db";
import { type DesignDoc, designRefs } from "@/lib/design";
import { isFixedKey } from "@/lib/design-fields";
import { buildTemplate } from "@/lib/design-templates";
import { parseDesign } from "@/lib/design-schema";
import type { ActionResult } from "@/lib/types";

const { categories, galaDesigns, galaSlides, songs } = schema;

const NOT_ADMIN = { ok: false as const, error: "Solo el admin puede hacer esto." };
const NO_SLIDE = { ok: false as const, error: "Esa diapositiva ya no existe." };

async function isAdmin() {
  return (await getCurrentUser())?.role === "admin";
}

const titleSchema = z
  .string()
  .trim()
  .min(1, "Ponle nombre a la diapositiva.")
  .max(100, "El nombre puede tener hasta 100 caracteres.");

const MEDIA_GONE = {
  ok: false as const,
  error: "Un vídeo de la diapositiva ya no está. Quítalo y vuelve a ponerlo.",
};

/** Cada vídeo tiene que existir, estar subido entero y coincidir con lo guardado. */
async function mediaIsReady(doc: DesignDoc, mediaIds: string[]) {
  if (!mediaIds.length) return true;
  const db = await getDb();
  const rows = await db
    .select({ id: songs.id, mime: songs.mime, parts: songs.partCount })
    .from(songs)
    .where(and(inArray(songs.id, mediaIds), eq(songs.kind, "clip"), eq(songs.ready, true)));
  const byId = new Map(rows.map((r) => [r.id, r]));
  return doc.els.every((el) => {
    if (el.t !== "video") return true;
    const row = byId.get(el.media.id);
    return Boolean(row && row.mime === el.media.mime && row.parts === el.media.parts);
  });
}

/** Crea una diapositiva libre al final de la gala. Devuelve su id. */
export async function createDesignSlide(
  title: string,
  template = "blank",
  at: number | null = null,
): Promise<ActionResult<{ id: string }>> {
  if (!(await isAdmin())) return NOT_ADMIN;
  const parsed = titleSchema.safeParse(title);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const db = await getDb();
  const id = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(galaSlides)
      .values({
        kind: "design",
        title: parsed.data,
        design: buildTemplate(typeof template === "string" ? template : "blank", parsed.data),
        galaPosition: await nextGalaPosition(tx),
      })
      .returning({ id: galaSlides.id });
    if (Number.isInteger(at) && at! >= 0) await placeGalaItem(tx, { type: "slide", id: row.id }, at!);
    return row.id;
  });
  revalidatePath("/", "layout");
  return { ok: true, id };
}

/**
 * Guarda el diseño (lo llama el editor solo, un momento después de cada
 * cambio). No refresca páginas: la gala y el panel leen siempre de la base.
 */
export async function saveSlideDesign(
  id: string,
  title: string,
  design: unknown,
): Promise<ActionResult> {
  if (!(await isAdmin())) return NOT_ADMIN;
  if (!isUuid(id)) return NO_SLIDE;
  const name = titleSchema.safeParse(title);
  if (!name.success) return { ok: false, error: name.error.issues[0].message };
  const parsed = parseDesign(design);
  if (!parsed.ok) return parsed;

  const { imageIds, photoIds, mediaIds } = designRefs(parsed.doc);
  const db = await getDb();
  if (!(await mediaIsReady(parsed.doc, mediaIds))) return MEDIA_GONE;
  const saved = await db
    .update(galaSlides)
    .set({ title: name.data, design: parsed.doc, imageIds, photoIds, mediaIds })
    .where(and(eq(galaSlides.id, id), eq(galaSlides.kind, "design")))
    .returning({ id: galaSlides.id });
  if (saved.length === 0) return NO_SLIDE;
  return { ok: true };
}

const orderSchema = z
  .array(z.object({ type: z.enum(["category", "slide"]), id: z.uuid() }))
  .max(500);

/** Nuevo orden completo de la gala (al arrastrar en el editor). */
export async function setGalaOrder(
  items: { type: "category" | "slide"; id: string }[],
): Promise<ActionResult> {
  if (!(await isAdmin())) return NOT_ADMIN;
  const parsed = orderSchema.safeParse(items);
  if (!parsed.success) return { ok: false, error: "Ese orden no es válido." };

  const db = await getDb();
  const result = await db.transaction(async (tx) => {
    const [cats, slides] = await Promise.all([
      tx.select({ id: categories.id }).from(categories),
      tx.select({ id: galaSlides.id }).from(galaSlides),
    ]);
    const known = new Set([
      ...cats.map((c) => `category:${c.id}`),
      ...slides.map((s) => `slide:${s.id}`),
    ]);
    const given = new Set(parsed.data.map((x) => `${x.type}:${x.id}`));
    // Tiene que ser exactamente lo que hay (si otro cambio llegó antes, se recarga).
    if (given.size !== parsed.data.length || given.size !== known.size || [...given].some((k) => !known.has(k))) {
      return false;
    }
    for (const [position, x] of parsed.data.entries()) {
      if (x.type === "category") {
        await tx.update(categories).set({ galaPosition: position }).where(eq(categories.id, x.id));
      } else {
        await tx.update(galaSlides).set({ galaPosition: position }).where(eq(galaSlides.id, x.id));
      }
    }
    return true;
  });
  if (!result) return { ok: false, error: "La gala ha cambiado mientras tanto. Recarga la página." };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Duplica una diapositiva libre justo al final. */
export async function duplicateDesignSlide(id: string): Promise<ActionResult<{ id: string }>> {
  if (!(await isAdmin())) return NOT_ADMIN;
  if (!isUuid(id)) return NO_SLIDE;
  const db = await getDb();
  const newId = await db.transaction(async (tx) => {
    const [old] = await tx
      .select()
      .from(galaSlides)
      .where(and(eq(galaSlides.id, id), eq(galaSlides.kind, "design")))
      .limit(1);
    if (!old?.design) return null;
    const [row] = await tx
      .insert(galaSlides)
      .values({
        kind: "design",
        title: `${old.title} (copia)`.slice(0, 100),
        design: old.design,
        imageIds: old.imageIds,
        photoIds: old.photoIds,
        mediaIds: old.mediaIds,
        songId: old.songId,
        galaPosition: await nextGalaPosition(tx),
      })
      .returning({ id: galaSlides.id });
    // La copia, justo después de la original.
    const order = await readGalaOrder(tx);
    const from = order.findIndex((x) => x.type === "slide" && x.id === id);
    await placeGalaItem(tx, { type: "slide", id: row.id }, from + 1);
    return row.id;
  });
  if (!newId) return NO_SLIDE;
  revalidatePath("/", "layout");
  return { ok: true, id: newId };
}

/** Guarda la portada, la entrada de premio o la despedida (la primera vez, la crea). */
export async function saveFixedDesign(key: string, design: unknown): Promise<ActionResult> {
  if (!(await isAdmin())) return NOT_ADMIN;
  if (!isFixedKey(key)) return { ok: false, error: "Esa diapositiva no existe." };
  const parsed = parseDesign(design);
  if (!parsed.ok) return parsed;
  const { imageIds, photoIds, mediaIds } = designRefs(parsed.doc);
  if (!(await mediaIsReady(parsed.doc, mediaIds))) return MEDIA_GONE;
  const db = await getDb();
  const values = { design: parsed.doc, imageIds, photoIds, mediaIds, updatedAt: new Date() };
  await db
    .insert(galaDesigns)
    .values({ key, ...values })
    .onConflictDoUpdate({ target: galaDesigns.key, set: values });
  return { ok: true };
}

/** Vuelve a la versión automática: borra el diseño (y las fotos subidas solo para él). */
export async function resetFixedDesign(key: string): Promise<ActionResult> {
  if (!(await isAdmin())) return NOT_ADMIN;
  if (!isFixedKey(key)) return { ok: false, error: "Esa diapositiva no existe." };
  const db = await getDb();
  await db.transaction(async (tx) => {
    const [old] = await tx
      .delete(galaDesigns)
      .where(eq(galaDesigns.key, key))
      .returning({ imageIds: galaDesigns.imageIds });
    if (old?.imageIds.length) await deleteUnusedImages(tx, old.imageIds);
  });
  revalidatePath("/", "layout");
  return { ok: true };
}
