"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import {
  getSettings,
  isUuid,
  isVotingClosed,
  isVotingNotOpen,
} from "@/lib/data";
import { formatDateTime } from "@/lib/format";
import { getDb, schema } from "@/lib/db";
import type { ActionResult } from "@/lib/types";

const { nominees, votes } = schema;

export async function castVote(
  categoryId: string,
  nomineeId: string,
): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) {
    return { ok: false, error: "Tu sesión ha caducado. Vuelve a entrar." };
  }
  if (user.role === "admin") {
    return { ok: false, error: "El admin no vota en esta edición." };
  }
  if (!isUuid(categoryId) || !isUuid(nomineeId)) {
    return { ok: false, error: "Ese nominado no existe." };
  }

  const settings = await getSettings();
  if (isVotingClosed(settings)) {
    return { ok: false, error: "La votación ya está cerrada." };
  }
  if (settings.opensAt && isVotingNotOpen(settings)) {
    return {
      ok: false,
      error: `La votación todavía no ha empezado. Abre el ${formatDateTime(settings.opensAt)}.`,
    };
  }

  const db = await getDb();
  const [nominee] = await db
    .select({ id: nominees.id })
    .from(nominees)
    .where(and(eq(nominees.id, nomineeId), eq(nominees.categoryId, categoryId)))
    .limit(1);
  if (!nominee) {
    return { ok: false, error: "Ese nominado ya no está en esta categoría." };
  }

  await db
    .insert(votes)
    .values({ userId: user.id, categoryId, nomineeId })
    .onConflictDoUpdate({
      target: [votes.userId, votes.categoryId],
      set: { nomineeId, updatedAt: sql`now()` },
    });

  revalidatePath("/votar", "layout");
  return { ok: true };
}
