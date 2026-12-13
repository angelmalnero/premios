"use server";

import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser, hashPassword } from "@/lib/auth";
import { isUuid } from "@/lib/data";
import { getDb, schema, type Database } from "@/lib/db";
import { randomCode } from "@/lib/random";
import type { ActionResult } from "@/lib/types";

const { categories, nominees, settings, users } = schema;

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

const NOT_ADMIN = {
  ok: false as const,
  error: "Solo el admin puede hacer esto.",
};

class UserError extends Error {}

async function isAdmin() {
  const user = await getCurrentUser();
  return user?.role === "admin";
}

function refreshAll() {
  revalidatePath("/", "layout");
}

/** Borra las imágenes indicadas (y subidas abandonadas de hace más de un día) si nadie las usa. */
async function deleteUnusedImages(tx: Tx | Database, candidates: string[]) {
  const explicit = candidates.length
    ? sql`i.id in (${sql.join(
        candidates.map((id) => sql`${id}::uuid`),
        sql`, `,
      )})`
    : sql`false`;

  await tx.execute(sql`
    delete from images i
    where (${explicit} or i.created_at < now() - interval '1 day')
      and not exists (select 1 from categories c where c.thumbnail_id = i.id)
      and not exists (select 1 from nominees n where n.image_id = i.id)
      and not exists (
        select 1 from photos p where p.image_id = i.id or p.thumb_id = i.id
      )
  `);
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

  try {
    const id = await db.transaction(async (tx) => {
      const replaced: string[] = [];
      let categoryId = data.id;

      if (categoryId) {
        const [existing] = await tx
          .select({ thumbnailId: categories.thumbnailId })
          .from(categories)
          .where(eq(categories.id, categoryId))
          .limit(1);
        if (!existing) throw new UserError("Esta categoría ya no existe.");
        if (existing.thumbnailId && existing.thumbnailId !== data.thumbnailId) {
          replaced.push(existing.thumbnailId);
        }
        await tx
          .update(categories)
          .set({
            title: data.title,
            description: data.description,
            thumbnailId: data.thumbnailId,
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
              imageId: n.imageId,
              position,
            })
            .where(eq(nominees.id, previous.id));
        } else {
          await tx.insert(nominees).values({
            categoryId,
            name: n.name,
            achievement: n.achievement,
            imageId: n.imageId,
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

    const images = [cat?.thumbnailId, ...noms.map((n) => n.imageId)].filter(
      (id): id is string => Boolean(id),
    );
    await deleteUnusedImages(tx, images);
  });

  refreshAll();
  return { ok: true };
}

export async function moveCategory(
  categoryId: string,
  direction: -1 | 1,
): Promise<ActionResult> {
  if (!(await isAdmin())) return NOT_ADMIN;

  const db = await getDb();
  await db.transaction(async (tx) => {
    const ordered = await tx
      .select({ id: categories.id })
      .from(categories)
      .orderBy(asc(categories.position), asc(categories.createdAt));
    const ids = ordered.map((c) => c.id);
    const from = ids.indexOf(categoryId);
    const to = from + direction;
    if (from === -1 || to < 0 || to >= ids.length) return;
    [ids[from], ids[to]] = [ids[to], ids[from]];
    for (const [position, id] of ids.entries()) {
      await tx.update(categories).set({ position }).where(eq(categories.id, id));
    }
  });

  refreshAll();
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

export async function setPresentationUnlocked(
  unlocked: boolean,
): Promise<ActionResult> {
  if (!(await isAdmin())) return NOT_ADMIN;

  const db = await getDb();
  await db
    .update(settings)
    .set({ presentationUnlocked: unlocked })
    .where(eq(settings.id, 1));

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

export async function deleteUser(userId: string): Promise<ActionResult> {
  if (!(await isAdmin())) return NOT_ADMIN;
  if (!isUuid(userId)) return { ok: false, error: "Esa persona no existe." };

  const db = await getDb();
  await db
    .delete(users)
    .where(and(eq(users.id, userId), eq(users.role, "user")));

  refreshAll();
  return { ok: true };
}

export async function resetUserPassword(
  userId: string,
): Promise<ActionResult<{ password: string }>> {
  if (!(await isAdmin())) return NOT_ADMIN;
  if (!isUuid(userId)) return { ok: false, error: "Esa persona no existe." };

  const password = randomCode(8).toLowerCase();
  const db = await getDb();
  const updated = await db
    .update(users)
    .set({ passwordHash: await hashPassword(password) })
    .where(and(eq(users.id, userId), eq(users.role, "user")))
    .returning({ id: users.id });

  if (!updated.length) return { ok: false, error: "Esa persona no existe." };
  return { ok: true, password };
}
