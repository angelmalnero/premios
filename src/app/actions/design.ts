"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { nextGalaPosition } from "@/lib/admin-helpers";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/data";
import { getDb, schema } from "@/lib/db";
import { blankDesign, designRefs } from "@/lib/design";
import { parseDesign } from "@/lib/design-schema";
import type { ActionResult } from "@/lib/types";

const { categories, galaSlides } = schema;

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

/** Crea una diapositiva libre al final de la gala. Devuelve su id. */
export async function createDesignSlide(title: string): Promise<ActionResult<{ id: string }>> {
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
        design: blankDesign(parsed.data),
        galaPosition: await nextGalaPosition(tx),
      })
      .returning({ id: galaSlides.id });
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

  const { imageIds, photoIds } = designRefs(parsed.doc);
  const db = await getDb();
  const saved = await db
    .update(galaSlides)
    .set({ title: name.data, design: parsed.doc, imageIds, photoIds })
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
        songId: old.songId,
        galaPosition: await nextGalaPosition(tx),
      })
      .returning({ id: galaSlides.id });
    return row.id;
  });
  if (!newId) return NO_SLIDE;
  revalidatePath("/", "layout");
  return { ok: true, id: newId };
}
