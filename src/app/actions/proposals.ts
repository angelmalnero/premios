"use server";

import { and, count, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { nextGalaPosition } from "@/lib/admin-helpers";
import { getCurrentUser } from "@/lib/auth";
import { getSettings, isUuid } from "@/lib/data";
import { getDb, schema } from "@/lib/db";
import type { ActionResult } from "@/lib/types";

const { categories, nominees, proposals, settings } = schema;

const EXPIRED = { ok: false as const, error: "Tu sesión ha caducado. Vuelve a entrar." };
const NOT_ADMIN = { ok: false as const, error: "Solo el admin puede hacer esto." };
/** Propuestas pendientes que puede tener cada persona a la vez. */
const MAX_PENDING = 10;

function refresh() {
  revalidatePath("/proponer");
  revalidatePath("/creacion", "layout");
}

const proposalSchema = z
  .object({
    kind: z.enum(["nominee", "category"]),
    categoryId: z.uuid().nullable(),
    title: z
      .string()
      .trim()
      .min(1, "Escribe a quién o qué propones.")
      .max(80, "Puede tener hasta 80 caracteres."),
    reason: z.string().trim().max(300, "El motivo puede tener hasta 300 caracteres."),
  })
  .refine((p) => p.kind === "category" || p.categoryId, {
    message: "Elige en qué categoría lo nominas.",
  });

export type ProposalInput = z.input<typeof proposalSchema>;

export async function createProposal(input: ProposalInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return EXPIRED;
  if (user.role === "admin") {
    return { ok: false, error: "Tú creas las categorías directamente en Creación." };
  }
  const s = await getSettings();
  if (!s.proposalsOpen) return { ok: false, error: "Las propuestas están cerradas." };

  const parsed = proposalSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa la propuesta." };
  }
  const data = parsed.data;
  const db = await getDb();

  if (data.kind === "nominee") {
    const [category] = await db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.id, data.categoryId!))
      .limit(1);
    if (!category) return { ok: false, error: "Esa categoría ya no existe." };
  }

  const [pending] = await db
    .select({ n: count() })
    .from(proposals)
    .where(and(eq(proposals.userId, user.id), eq(proposals.status, "pending")));
  if ((pending?.n ?? 0) >= MAX_PENDING) {
    return {
      ok: false,
      error: `Tienes ${MAX_PENDING} propuestas esperando. Espera a que el admin las revise.`,
    };
  }

  await db.insert(proposals).values({
    userId: user.id,
    kind: data.kind,
    categoryId: data.kind === "nominee" ? data.categoryId : null,
    title: data.title,
    reason: data.reason,
  });
  refresh();
  return { ok: true };
}

/** Retirar una propuesta propia que aún no se ha revisado. */
export async function deleteMyProposal(id: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return EXPIRED;
  if (!isUuid(id)) return { ok: false, error: "Esa propuesta no existe." };

  const db = await getDb();
  await db
    .delete(proposals)
    .where(
      and(eq(proposals.id, id), eq(proposals.userId, user.id), eq(proposals.status, "pending")),
    );
  refresh();
  return { ok: true };
}

/* ───────────── Admin ───────────── */

async function requireAdminUser() {
  const user = await getCurrentUser();
  return user?.role === "admin";
}

export async function setProposalsOpen(open: boolean): Promise<ActionResult> {
  if (!(await requireAdminUser())) return NOT_ADMIN;
  const db = await getDb();
  await db.update(settings).set({ proposalsOpen: open }).where(eq(settings.id, 1));
  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * Aceptar: una categoría propuesta se crea vacía (el admin le pone
 * nominados y fotos); un nominado se añade al final de su categoría.
 */
export async function acceptProposal(id: string): Promise<ActionResult> {
  if (!(await requireAdminUser())) return NOT_ADMIN;
  if (!isUuid(id)) return { ok: false, error: "Esa propuesta no existe." };

  const db = await getDb();
  const [proposal] = await db.select().from(proposals).where(eq(proposals.id, id)).limit(1);
  if (!proposal || proposal.status !== "pending") {
    return { ok: false, error: "Esa propuesta ya se revisó." };
  }

  const result = await db.transaction(async (tx) => {
    if (proposal.kind === "category") {
      const [row] = await tx
        .select({ max: sql<number>`coalesce(max(${categories.position}), -1)`.mapWith(Number) })
        .from(categories);
      await tx.insert(categories).values({
        title: proposal.title.slice(0, 100),
        description: proposal.reason.slice(0, 1000),
        position: (row?.max ?? -1) + 1,
        galaPosition: await nextGalaPosition(tx),
      });
    } else {
      if (!proposal.categoryId) return "La categoría de esta propuesta ya no existe.";
      const [row] = await tx
        .select({ max: sql<number>`coalesce(max(${nominees.position}), -1)`.mapWith(Number) })
        .from(nominees)
        .where(eq(nominees.categoryId, proposal.categoryId));
      await tx.insert(nominees).values({
        categoryId: proposal.categoryId,
        name: proposal.title,
        achievement: proposal.reason.slice(0, 500),
        position: (row?.max ?? -1) + 1,
      });
    }
    await tx.update(proposals).set({ status: "accepted" }).where(eq(proposals.id, id));
    return null;
  });
  if (result) return { ok: false, error: result };

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function rejectProposal(id: string): Promise<ActionResult> {
  if (!(await requireAdminUser())) return NOT_ADMIN;
  if (!isUuid(id)) return { ok: false, error: "Esa propuesta no existe." };

  const db = await getDb();
  await db
    .update(proposals)
    .set({ status: "rejected" })
    .where(and(eq(proposals.id, id), eq(proposals.status, "pending")));
  refresh();
  return { ok: true };
}
