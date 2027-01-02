"use server";

import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser, hashPassword } from "@/lib/auth";
import { buildEditionSnapshot, isUuid } from "@/lib/data";
import {
  deleteUnusedImages,
  type GalaKey,
  nextGalaPosition,
  placeGalaItem,
  readGalaOrder,
  writeGalaOrder,
} from "@/lib/admin-helpers";
import { getDb, schema } from "@/lib/db";
import { randomCode } from "@/lib/random";
import type { ActionResult } from "@/lib/types";

const {
  categories,
  editions,
  galaPresence,
  capsuleNotes,
  galaBets,
  galaLines,
  galaMascots,
  galaMessages,
  galaMoments,
  galaReactions,
  galaSlides,
  nominees,
  photos,
  predictions,
  proposals,
  quizAnswers,
  settings,
  songs,
  users,
  votes,
} = schema;

const NOT_ADMIN = {
  ok: false as const,
  error: "Solo el admin puede hacer esto.",
};

class UserError extends Error {}

async function isAdmin() {
  const user = await getCurrentUser();
  return user?.isAdmin ?? false;
}

function refreshAll() {
  revalidatePath("/", "layout");
}

const nomineeSchema = z.object({
  id: z.uuid().optional(),
  name: z
    .string()
    .trim()
    .min(1, "Cada nominado necesita un nombre.")
    .max(80, "Los nombres pueden tener hasta 80 caracteres."),
  achievement: z
    .string()
    .trim()
    .max(500, "«Qué hizo» puede tener hasta 500 caracteres."),
  imageId: z.uuid().nullable(),
  photoId: z.uuid().nullable().optional(),
  userId: z.uuid().nullable().optional(),
});

const categorySchema = z.object({
  id: z.uuid().optional(),
  title: z
    .string()
    .trim()
    .min(1, "Ponle un título a la categoría.")
    .max(100, "El título puede tener hasta 100 caracteres."),
  description: z
    .string()
    .trim()
    .max(1000, "La descripción puede tener hasta 1000 caracteres."),
  thumbnailId: z.uuid().nullable(),
  presenter: z.string().trim().max(80, "«Entrega el premio» puede tener hasta 80 caracteres."),
  revealStyle: z.enum(["eliminate", "direct", "podium"]),
  tier: z.enum(["main", "other", "minor"]).default("other"),
  hideVotes: z.boolean(),
  notes: z.string().trim().max(2000, "Las notas pueden tener hasta 2000 caracteres."),
  liveVote: z.boolean(),
  backgroundPhotoId: z.uuid().nullable(),
  nominees: z
    .array(nomineeSchema)
    .min(2, "Añade al menos 2 nominados.")
    .max(200),
});

export type CategoryInput = z.input<typeof categorySchema>;

export async function saveCategory(
  input: CategoryInput,
): Promise<ActionResult<{ id: string }>> {
  if (!(await isAdmin())) return NOT_ADMIN;

  const parsed = categorySchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Revisa los datos.",
    };
  }
  const data = parsed.data;
  const db = await getDb();

  const photoIds = [
    ...data.nominees.map((n) => n.photoId).filter((id): id is string => Boolean(id)),
    ...(data.backgroundPhotoId ? [data.backgroundPhotoId] : []),
  ];
  if (photoIds.length) {
    const found = await db
      .select({ id: photos.id })
      .from(photos)
      .where(inArray(photos.id, photoIds));
    if (new Set(found.map((p) => p.id)).size < new Set(photoIds).size) {
      return { ok: false, error: "Una de las fotos ya no está en el álbum. Quítala y vuelve a guardar." };
    }
  }
  const extra = {
    presenter: data.presenter,
    revealStyle: data.revealStyle,
    tier: data.tier,
    hideVotes: data.hideVotes,
    notes: data.notes,
    liveVote: data.liveVote,
    backgroundPhotoId: data.backgroundPhotoId,
  };

  try {
    const id = await db.transaction(async (tx) => {
      const replaced: string[] = [];
      let categoryId = data.id;

      if (categoryId) {
        const [existing] = await tx
          .select({ thumbnailId: categories.thumbnailId, liveVote: categories.liveVote })
          .from(categories)
          .where(eq(categories.id, categoryId))
          .limit(1);
        if (!existing) throw new UserError("Esta categoría ya no existe.");
        // Pasa a votarse en directo: los votos de antes no cuentan.
        if (data.liveVote && !existing.liveVote) {
          await tx.delete(votes).where(eq(votes.categoryId, categoryId));
        }
        if (existing.thumbnailId && existing.thumbnailId !== data.thumbnailId) {
          replaced.push(existing.thumbnailId);
        }
        await tx
          .update(categories)
          .set({
            title: data.title,
            description: data.description,
            thumbnailId: data.thumbnailId,
            ...extra,
          })
          .where(eq(categories.id, categoryId));
      } else {
        const [row] = await tx
          .select({
            max: sql<number>`coalesce(max(${categories.position}), -1)`.mapWith(
              Number,
            ),
          })
          .from(categories);
        const [created] = await tx
          .insert(categories)
          .values({
            title: data.title,
            description: data.description,
            thumbnailId: data.thumbnailId,
            position: (row?.max ?? -1) + 1,
            galaPosition: await nextGalaPosition(tx),
            ...extra,
          })
          .returning({ id: categories.id });
        categoryId = created.id;
      }

      const current = await tx
        .select({ id: nominees.id, imageId: nominees.imageId })
        .from(nominees)
        .where(eq(nominees.categoryId, categoryId));
      const currentById = new Map(current.map((n) => [n.id, n]));
      const kept = new Set<string>();

      for (const [position, n] of data.nominees.entries()) {
        const previous = n.id ? currentById.get(n.id) : undefined;
        if (previous) {
          kept.add(previous.id);
          if (previous.imageId && previous.imageId !== n.imageId) {
            replaced.push(previous.imageId);
          }
          await tx
            .update(nominees)
            .set({
              name: n.name,
              achievement: n.achievement,
              imageId: n.photoId ? null : n.imageId,
              photoId: n.photoId ?? null,
              userId: n.userId ?? null,
              position,
            })
            .where(eq(nominees.id, previous.id));
        } else {
          await tx.insert(nominees).values({
            categoryId,
            name: n.name,
            achievement: n.achievement,
            imageId: n.photoId ? null : n.imageId,
            photoId: n.photoId ?? null,
            userId: n.userId ?? null,
            position,
          });
        }
      }

      const removed = current.filter((n) => !kept.has(n.id));
      if (removed.length) {
        await tx.delete(nominees).where(
          inArray(
            nominees.id,
            removed.map((n) => n.id),
          ),
        );
        for (const n of removed) if (n.imageId) replaced.push(n.imageId);
      }

      // Las categorías en directo no entran en la porra.
      if (data.liveVote) {
        await tx.delete(predictions).where(eq(predictions.categoryId, categoryId));
      }

      await deleteUnusedImages(tx, replaced);
      return categoryId;
    });

    refreshAll();
    return { ok: true, id };
  } catch (error) {
    if (error instanceof UserError) return { ok: false, error: error.message };
    console.error(error);
    return {
      ok: false,
      error: "No se pudo guardar la categoría. Revisa las fotos y vuelve a intentarlo.",
    };
  }
}

export async function deleteCategory(categoryId: string): Promise<ActionResult> {
  if (!(await isAdmin())) return NOT_ADMIN;
  if (!isUuid(categoryId)) return { ok: false, error: "Esa categoría no existe." };

  const db = await getDb();
  await db.transaction(async (tx) => {
    const [cat] = await tx
      .select({ thumbnailId: categories.thumbnailId })
      .from(categories)
      .where(eq(categories.id, categoryId))
      .limit(1);
    const noms = await tx
      .select({ imageId: nominees.imageId })
      .from(nominees)
      .where(eq(nominees.categoryId, categoryId));

    await tx.delete(categories).where(eq(categories.id, categoryId));
    await tx
      .delete(galaLines)
      .where(inArray(galaLines.galaKey, ["cat", "vote", "nom", "res"].map((k) => `${k}:${categoryId}`)));
    await tx.delete(galaMascots).where(eq(galaMascots.galaKey, `cat:${categoryId}`));

    const images = [cat?.thumbnailId, ...noms.map((n) => n.imageId)].filter(
      (id): id is string => Boolean(id),
    );
    await deleteUnusedImages(tx, images);
  });

  refreshAll();
  return { ok: true };
}

/** Nuevo orden de todas las categorías (al arrastrar en Creación → Categorías). */
export async function reorderCategories(ids: string[]): Promise<ActionResult> {
  if (!(await isAdmin())) return NOT_ADMIN;
  const parsed = z.array(z.uuid()).max(400).safeParse(ids);
  if (!parsed.success) return { ok: false, error: "Ese orden no es válido." };
  const db = await getDb();
  const stale = await db.transaction(async (tx) => {
    const current = await tx.select({ id: categories.id }).from(categories);
    const wanted = new Set(parsed.data);
    // Si alguien ha creado o borrado una categoría mientras tanto, no se toca nada.
    if (wanted.size !== current.length || current.some((c) => !wanted.has(c.id))) return true;
    for (const [position, id] of parsed.data.entries()) {
      await tx.update(categories).set({ position }).where(eq(categories.id, id));
    }
    return false;
  });
  refreshAll();
  if (stale) return { ok: false, error: "Las categorías han cambiado mientras tanto. Vuelve a intentarlo." };
  return { ok: true };
}

const settingsSchema = z.object({
  eventName: z
    .string()
    .trim()
    .min(2, "Ponle nombre a los premios.")
    .max(60, "El nombre puede tener hasta 60 caracteres."),
  opensAt: z.iso.datetime({ offset: true }).nullable(),
  closesAt: z.iso.datetime({ offset: true }).nullable(),
});

export async function updateSettings(
  input: z.input<typeof settingsSchema>,
): Promise<ActionResult> {
  if (!(await isAdmin())) return NOT_ADMIN;

  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Revisa los ajustes.",
    };
  }

  const opensAt = parsed.data.opensAt ? new Date(parsed.data.opensAt) : null;
  const closesAt = parsed.data.closesAt ? new Date(parsed.data.closesAt) : null;
  if (opensAt && closesAt && opensAt >= closesAt) {
    return {
      ok: false,
      error: "La apertura tiene que ser antes del cierre de la votación.",
    };
  }

  const db = await getDb();
  await db
    .update(settings)
    .set({ eventName: parsed.data.eventName, opensAt, closesAt })
    .where(eq(settings.id, 1));

  refreshAll();
  return { ok: true };
}

/**
 * Cómo está la presentación: cerrada (solo el admin), en directo (todos
 * siguen el mando del admin) o abierta (cada uno a su ritmo, para después).
 */
export async function setGalaMode(
  mode: "closed" | "live" | "open",
): Promise<ActionResult> {
  if (!(await isAdmin())) return NOT_ADMIN;

  const db = await getDb();
  await db.transaction(async (tx) => {
    const [current] = await tx
      .select({ live: settings.galaLive, key: settings.galaKey })
      .from(settings)
      .where(eq(settings.id, 1))
      .limit(1);
    // Al empezar el directo desde el principio, se abre la sala de espera
    // y se apunta de nuevo quién va entrando.
    const fresh = mode === "live" && !current?.live && ["intro", "lobby"].includes(current?.key ?? "intro");
    if (fresh) await tx.delete(galaPresence);
    await tx
      .update(settings)
      .set({
        galaLive: mode === "live",
        presentationUnlocked: mode === "open",
        ...(fresh ? { galaKey: "lobby", galaStep: 0 } : {}),
        galaVersion: sql`${settings.galaVersion} + 1`,
      })
      .where(eq(settings.id, 1));
  });

  refreshAll();
  return { ok: true };
}

/** Hora prevista de la gala, para la cuenta atrás de la sala de espera. */
export async function setGalaStart(iso: string | null): Promise<ActionResult> {
  if (!(await isAdmin())) return NOT_ADMIN;
  const parsed = z.iso.datetime({ offset: true }).nullable().safeParse(iso);
  if (!parsed.success) return { ok: false, error: "Esa hora no es válida." };

  const db = await getDb();
  await db
    .update(settings)
    .set({ galaStartsAt: parsed.data ? new Date(parsed.data) : null })
    .where(eq(settings.id, 1));
  refreshAll();
  return { ok: true };
}

const creditsSchema = z.object({
  blocks: z
    .array(
      z.object({
        id: z.string().min(1).max(40),
        kind: z.enum(["lines", "sponsors", "joke"]),
        role: z.string().trim().max(60, "El título de cada bloque, como mucho 60 letras."),
        lines: z
          .array(z.string().trim().max(120, "Cada línea, como mucho 120 letras."))
          .transform((lines) => lines.filter(Boolean))
          .pipe(z.array(z.string()).min(1, "Cada bloque necesita al menos una línea.").max(40, "Como mucho 40 líneas por bloque.")),
        place: z.enum(["start", "middle", "end", "after"]),
        logos: z
          .array(
            z.object({
              name: z.string().trim().min(1, "Pon nombre a cada patrocinador.").max(60, "El nombre de cada patrocinador, como mucho 60 letras."),
              imageId: z.uuid().nullable(),
            }),
          )
          .max(24, "Como mucho 24 patrocinadores por bloque.")
          .optional(),
      }),
    )
    .max(20, "Como mucho 20 bloques."),
  hidden: z.array(z.enum(["people", "winners", "facts", "porra", "bloopers", "photo", "host"])),
  thanks: z.string().trim().min(1, "Escribe la despedida.").max(40, "La despedida, como mucho 40 letras."),
  thanksSub: z.string().trim().max(80, "La frase de debajo, como mucho 80 letras."),
});

/** Guarda los créditos finales editados a mano. */
export async function saveCredits(input: unknown): Promise<ActionResult> {
  if (!(await isAdmin())) return NOT_ADMIN;
  const parsed = creditsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa los créditos." };
  const db = await getDb();
  await db.update(settings).set({ credits: parsed.data }).where(eq(settings.id, 1));
  refreshAll();
  return { ok: true };
}

/** Qué canción suena en un momento de la gala (o ninguna). */
export async function setGalaSong(
  target: { type: "lobby" | "credits" } | { type: "category" | "slide"; id: string },
  songId: string | null,
): Promise<ActionResult> {
  if (!(await isAdmin())) return NOT_ADMIN;
  if (songId !== null && !isUuid(songId)) return { ok: false, error: "Esa canción no existe." };
  if ("id" in target && !isUuid(target.id)) return { ok: false, error: "Eso no está en la gala." };

  const db = await getDb();
  if (songId) {
    const [song] = await db
      .select({ ready: songs.ready })
      .from(songs)
      .where(and(eq(songs.id, songId), eq(songs.kind, "song")))
      .limit(1);
    if (!song?.ready) return { ok: false, error: "Esa canción no está subida entera." };
  }
  if (!("id" in target)) {
    await db
      .update(settings)
      .set(target.type === "lobby" ? { lobbySongId: songId } : { creditsSongId: songId })
      .where(eq(settings.id, 1));
  } else if (target.type === "category") {
    await db.update(categories).set({ songId }).where(eq(categories.id, target.id));
  } else {
    await db.update(galaSlides).set({ songId }).where(eq(galaSlides.id, target.id));
  }
  refreshAll();
  return { ok: true };
}

/** Vuelve a poner la gala en la portada. */
export async function restartGala(): Promise<ActionResult> {
  if (!(await isAdmin())) return NOT_ADMIN;

  const db = await getDb();
  await db
    .update(settings)
    .set({ galaKey: "intro", galaStep: 0, galaVersion: sql`${settings.galaVersion} + 1` })
    .where(eq(settings.id, 1));
  return { ok: true };
}

/* ───────────── Diapositivas propias y orden de la gala ───────────── */

const slideSchema = z
  .object({
    id: z.uuid().optional(),
    // Las diapositivas libres se crean y se guardan desde su editor.
    kind: z.enum(["text", "photos", "award", "year", "trailer", "quiz", "capsule"]),
    title: z
      .string()
      .trim()
      .min(1, "Ponle un título a la diapositiva.")
      .max(100, "El título puede tener hasta 100 caracteres."),
    body: z.string().trim().max(600, "El texto puede tener hasta 600 caracteres."),
    folderId: z.uuid().nullable(),
    imageId: z.uuid().nullable(),
    winnerName: z.string().trim().max(80, "El nombre puede tener hasta 80 caracteres."),
    winnerUserId: z.uuid().nullable().optional(),
    songId: z.uuid().nullable().optional(),
    quiz: z
      .object({
        answers: z
          .array(z.string().trim().min(1, "Rellena todas las respuestas.").max(60, "Cada respuesta, como mucho 60 letras."))
          .min(2, "Pon al menos 2 respuestas.")
          .max(4, "Como mucho 4 respuestas."),
        correct: z.number().int().min(0).max(3),
        seconds: z.number().int().min(5).max(120),
      })
      .nullable()
      .optional(),
  })
  .refine((s) => s.kind !== "award" || s.winnerName.length > 0, {
    message: "Escribe quién se lleva el premio especial.",
  })
  .refine((s) => s.kind !== "quiz" || (s.quiz && s.quiz.correct < s.quiz.answers.length), {
    message: "Marca cuál es la respuesta buena.",
  });

export type GalaSlideInput = z.input<typeof slideSchema>;

export async function saveGalaSlide(input: GalaSlideInput, at?: number | null): Promise<ActionResult> {
  if (!(await isAdmin())) return NOT_ADMIN;
  const parsed = slideSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa la diapositiva." };
  }
  const { id, ...data } = parsed.data;
  const values = {
    ...data,
    folderId: data.kind === "photos" || data.kind === "year" || data.kind === "trailer" ? data.folderId : null,
    winnerName: data.kind === "award" ? data.winnerName : "",
    winnerUserId: data.kind === "award" ? (data.winnerUserId ?? null) : null,
    quiz: data.kind === "quiz" ? (data.quiz ?? null) : null,
    // La canción se cambia desde su propio selector; aquí solo si viene.
    songId: data.songId,
  };

  const db = await getDb();
  await db.transaction(async (tx) => {
    if (id) {
      const [old] = await tx
        .select({ imageId: galaSlides.imageId })
        .from(galaSlides)
        .where(eq(galaSlides.id, id))
        .limit(1);
      await tx
        .update(galaSlides)
        .set(values)
        .where(and(eq(galaSlides.id, id), ne(galaSlides.kind, "design")));
      if (old?.imageId && old.imageId !== values.imageId) {
        await deleteUnusedImages(tx, [old.imageId]);
      }
    } else {
      const [row] = await tx
        .insert(galaSlides)
        .values({ ...values, galaPosition: await nextGalaPosition(tx) })
        .returning({ id: galaSlides.id });
      // «Dónde ponerla»: en ese puesto en vez de al final.
      if (Number.isInteger(at) && at! >= 0) await placeGalaItem(tx, { type: "slide", id: row.id }, at!);
    }
  });

  refreshAll();
  return { ok: true };
}

export async function deleteGalaSlide(id: string): Promise<ActionResult> {
  if (!(await isAdmin())) return NOT_ADMIN;
  if (!isUuid(id)) return { ok: false, error: "Esa diapositiva no existe." };

  const db = await getDb();
  await db.transaction(async (tx) => {
    const [old] = await tx
      .delete(galaSlides)
      .where(eq(galaSlides.id, id))
      .returning({ imageId: galaSlides.imageId, imageIds: galaSlides.imageIds });
    await tx.delete(galaLines).where(eq(galaLines.galaKey, `slide:${id}`));
    await tx.delete(galaMascots).where(eq(galaMascots.galaKey, `slide:${id}`));
    const unused = [old?.imageId, ...(old?.imageIds ?? [])].filter((x): x is string => Boolean(x));
    if (unused.length) await deleteUnusedImages(tx, unused);
  });

  refreshAll();
  return { ok: true };
}

/** Sube o baja una categoría o diapositiva en el orden de la gala. */
export async function moveGalaItem(item: GalaKey, direction: -1 | 1): Promise<ActionResult> {
  if (!(await isAdmin())) return NOT_ADMIN;
  const db = await getDb();
  await db.transaction(async (tx) => {
    const list = await readGalaOrder(tx);
    const from = list.findIndex((x) => x.type === item.type && x.id === item.id);
    const to = from + direction;
    if (from === -1 || to < 0 || to >= list.length) return;
    [list[from], list[to]] = [list[to], list[from]];
    await writeGalaOrder(tx, list);
  });
  refreshAll();
  return { ok: true };
}

const orderSchema = z
  .array(z.object({ type: z.enum(["category", "slide"]), id: z.uuid() }))
  .max(400);

/** Guarda el orden entero de la gala de una vez (al arrastrar). */
export async function reorderGala(order: GalaKey[]): Promise<ActionResult> {
  if (!(await isAdmin())) return NOT_ADMIN;
  const parsed = orderSchema.safeParse(order);
  if (!parsed.success) return { ok: false, error: "Ese orden no es válido." };
  const db = await getDb();
  const stale = await db.transaction(async (tx) => {
    const current = await readGalaOrder(tx);
    const key = (x: GalaKey) => `${x.type}:${x.id}`;
    const wanted = new Set(parsed.data.map(key));
    // Si alguien ha añadido o borrado algo mientras tanto, no se toca nada.
    if (wanted.size !== current.length || current.some((x) => !wanted.has(key(x)))) return true;
    await writeGalaOrder(tx, parsed.data);
    return false;
  });
  refreshAll();
  if (stale) return { ok: false, error: "La gala ha cambiado mientras tanto. Vuelve a intentarlo." };
  return { ok: true };
}

/* ───────────── Ediciones ───────────── */

const editionSchema = z.object({
  nextName: z
    .string()
    .trim()
    .min(1, "Ponle nombre a la próxima edición.")
    .max(60, "El nombre puede tener hasta 60 caracteres."),
  clearNominees: z.boolean(),
});

/**
 * Cierra el año: guarda el palmarés como edición pasada y deja la web lista
 * para la siguiente (sin votos, porra, propuestas ni reacciones). Las
 * cuentas, las categorías y el álbum se quedan.
 */
export async function closeEdition(input: z.input<typeof editionSchema>): Promise<ActionResult> {
  if (!(await isAdmin())) return NOT_ADMIN;
  const parsed = editionSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa los datos." };
  }
  const { nextName, clearNominees } = parsed.data;
  const { summary, imageIds } = await buildEditionSnapshot();
  const db = await getDb();

  await db.transaction(async (tx) => {
    await tx.insert(editions).values({ name: summary.eventName, data: summary, imageIds });
    await tx.delete(votes);
    await tx.delete(predictions);
    await tx.delete(proposals);
    await tx.delete(galaReactions);
    await tx.delete(galaMoments);
    await tx.delete(galaBets);
    await tx.delete(galaMessages);
    await tx.delete(quizAnswers);
    // Cápsula: la del año pasado ya se abrió; la de este año queda lista.
    await tx.delete(capsuleNotes).where(eq(capsuleNotes.state, "ready"));
    await tx.update(capsuleNotes).set({ state: "ready" }).where(eq(capsuleNotes.state, "sealed"));
    if (clearNominees) {
      const old = await tx.select({ imageId: nominees.imageId }).from(nominees);
      await tx.delete(nominees);
      await deleteUnusedImages(
        tx,
        old.map((n) => n.imageId).filter((id): id is string => Boolean(id)),
      );
    }
    await tx
      .update(settings)
      .set({
        eventName: nextName,
        opensAt: null,
        closesAt: null,
        presentationUnlocked: false,
        galaLive: false,
        galaKey: "intro",
        galaStep: 0,
        galaVersion: sql`${settings.galaVersion} + 1`,
        proposalsOpen: false,
      })
      .where(eq(settings.id, 1));
  });

  refreshAll();
  return { ok: true };
}

export async function regenerateInviteCode(): Promise<
  ActionResult<{ code: string }>
> {
  if (!(await isAdmin())) return NOT_ADMIN;

  const code = randomCode(6);
  const db = await getDb();
  await db.update(settings).set({ inviteCode: code }).where(eq(settings.id, 1));

  refreshAll();
  return { ok: true, code };
}

/** Da o quita permisos de admin a un participante. Solo la cuenta de admin. */
export async function setUserAdmin(userId: string, canManage: boolean): Promise<ActionResult> {
  const me = await getCurrentUser();
  if (me?.role !== "admin") return { ok: false, error: "Solo la cuenta de admin puede dar permisos." };
  if (!isUuid(userId) || typeof canManage !== "boolean") return { ok: false, error: "Esa persona no existe." };

  const db = await getDb();
  const updated = await db
    .update(users)
    .set({ canManage })
    .where(and(eq(users.id, userId), eq(users.role, "user")))
    .returning({ id: users.id });
  if (!updated.length) return { ok: false, error: "Esa persona no existe." };

  refreshAll();
  return { ok: true };
}

/** A quién puede tocar: la cuenta de admin, a todos; los demás, no a otros con permisos. */
function editableUser(userId: string, role: "admin" | "user") {
  return and(eq(users.id, userId), eq(users.role, "user"), role === "admin" ? undefined : eq(users.canManage, false));
}

const PROTECTED = "No se pudo: esa persona no existe o tiene permisos de admin.";

export async function deleteUser(userId: string): Promise<ActionResult> {
  const me = await getCurrentUser();
  if (!me?.isAdmin) return NOT_ADMIN;
  if (!isUuid(userId)) return { ok: false, error: "Esa persona no existe." };

  const db = await getDb();
  const deleted = await db.delete(users).where(editableUser(userId, me.role)).returning({ id: users.id });
  if (!deleted.length) return { ok: false, error: PROTECTED };

  refreshAll();
  return { ok: true };
}

export async function resetUserPassword(
  userId: string,
): Promise<ActionResult<{ password: string }>> {
  const me = await getCurrentUser();
  if (!me?.isAdmin) return NOT_ADMIN;
  if (!isUuid(userId)) return { ok: false, error: "Esa persona no existe." };

  const password = randomCode(8).toLowerCase();
  const db = await getDb();
  const updated = await db
    .update(users)
    .set({ passwordHash: await hashPassword(password) })
    .where(editableUser(userId, me.role))
    .returning({ id: users.id });

  if (!updated.length) return { ok: false, error: PROTECTED };
  return { ok: true, password };
}
