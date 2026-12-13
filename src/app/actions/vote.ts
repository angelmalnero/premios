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

const { categories, nominees, predictions, votes } = schema;

const EXPIRED = { ok: false as const, error: "Tu sesión ha caducado. Vuelve a entrar." };
const REASON_MAX = 140;

type Window = { ok: true; live: boolean } | { ok: false; error: string };

/**
 * ¿Se puede votar ahora en esta categoría? Las normales, dentro de las
 * fechas de la votación. Las de directo, solo mientras la gala está en su
 * diapositiva de votación.
 */
async function votingWindow(categoryId: string): Promise<Window> {
  const db = await getDb();
  const [category] = await db
    .select({ liveVote: categories.liveVote })
    .from(categories)
    .where(eq(categories.id, categoryId))
    .limit(1);
  if (!category) return { ok: false, error: "Esa categoría ya no existe." };

  const settings = await getSettings();
  if (category.liveVote) {
    if (settings.galaLive && settings.galaKey === `vote:${categoryId}`) {
      return { ok: true, live: true };
    }
    return { ok: false, error: "Esta categoría se vota en directo durante la gala, y ahora no está abierta." };
  }
  if (isVotingClosed(settings)) {
    return {
      ok: false,
      error:
        settings.galaLive || settings.presentationUnlocked
          ? "La gala ya ha empezado: la votación está cerrada."
          : "La votación ya está cerrada.",
    };
  }
  if (settings.opensAt && isVotingNotOpen(settings)) {
    return {
      ok: false,
      error: `La votación todavía no ha empezado. Abre el ${formatDateTime(settings.opensAt)}.`,
    };
  }
  return { ok: true, live: false };
}

async function nomineeBelongs(categoryId: string, nomineeId: string) {
  const db = await getDb();
  const [nominee] = await db
    .select({ id: nominees.id })
    .from(nominees)
    .where(and(eq(nominees.id, nomineeId), eq(nominees.categoryId, categoryId)))
    .limit(1);
  return Boolean(nominee);
}

export async function castVote(
  categoryId: string,
  nomineeId: string,
): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return EXPIRED;
  if (user.role === "admin") {
    return { ok: false, error: "El admin no vota en esta edición." };
  }
  if (!isUuid(categoryId) || !isUuid(nomineeId)) {
    return { ok: false, error: "Ese nominado no existe." };
  }

  const slot = await votingWindow(categoryId);
  if (!slot.ok) return slot;
  if (!(await nomineeBelongs(categoryId, nomineeId))) {
    return { ok: false, error: "Ese nominado ya no está en esta categoría." };
  }

  const db = await getDb();
  await db
    .insert(votes)
    .values({ userId: user.id, categoryId, nomineeId })
    .onConflictDoUpdate({
      target: [votes.userId, votes.categoryId],
      set: { nomineeId, updatedAt: sql`now()` },
    });

  if (!slot.live) revalidatePath("/votar", "layout");
  return { ok: true };
}

/** El «por qué» del voto: opcional, anónimo, se lee en la gala. */
export async function saveVoteReason(
  categoryId: string,
  reason: string,
): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return EXPIRED;
  if (!isUuid(categoryId)) return { ok: false, error: "Esa categoría no existe." };

  const text = reason.replace(/\s+/g, " ").trim().slice(0, REASON_MAX);
  const slot = await votingWindow(categoryId);
  if (!slot.ok) return slot;

  const db = await getDb();
  const updated = await db
    .update(votes)
    .set({ reason: text || null })
    .where(and(eq(votes.userId, user.id), eq(votes.categoryId, categoryId)))
    .returning({ nomineeId: votes.nomineeId });
  if (!updated.length) return { ok: false, error: "Vota primero y luego cuenta por qué." };

  revalidatePath("/votar", "layout");
  return { ok: true };
}

/** La porra: quién crees que va a ganar (aparte de tu voto). */
export async function savePrediction(
  categoryId: string,
  nomineeId: string | null,
): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return EXPIRED;
  if (user.role === "admin") return { ok: false, error: "El admin no juega a la porra." };
  if (!isUuid(categoryId) || (nomineeId !== null && !isUuid(nomineeId))) {
    return { ok: false, error: "Ese nominado no existe." };
  }

  const slot = await votingWindow(categoryId);
  if (!slot.ok) return slot;
  if (slot.live) return { ok: false, error: "Las categorías en directo no entran en la porra." };

  const db = await getDb();
  if (nomineeId === null) {
    await db
      .delete(predictions)
      .where(and(eq(predictions.userId, user.id), eq(predictions.categoryId, categoryId)));
  } else {
    if (!(await nomineeBelongs(categoryId, nomineeId))) {
      return { ok: false, error: "Ese nominado ya no está en esta categoría." };
    }
    await db
      .insert(predictions)
      .values({ userId: user.id, categoryId, nomineeId })
      .onConflictDoUpdate({
        target: [predictions.userId, predictions.categoryId],
        set: { nomineeId, updatedAt: sql`now()` },
      });
  }

  revalidatePath("/votar", "layout");
  return { ok: true };
}
