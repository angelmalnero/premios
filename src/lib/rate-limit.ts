import "server-only";
import { and, eq, gt, lt, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { getDb, schema } from "./db";

// Límite de intentos al entrar: tras 5 fallos seguidos, 15 minutos de espera.
// Se guarda en la base porque en Vercel cada petición puede ir a un servidor
// distinto.

export const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;
const WINDOW = sql.raw(`interval '${LOCK_MINUTES} minutes'`);

const { loginAttempts } = schema;

/** Conexión desde la que se intenta (la pone Vercel). */
export async function clientIp() {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || h.get("x-real-ip")?.trim() || "local";
}

/** Minutos que faltan para poder volver a intentarlo (0 si ya se puede). */
export async function lockedMinutes(key: string) {
  const db = await getDb();
  const [row] = await db
    .select({ until: loginAttempts.lockedUntil })
    .from(loginAttempts)
    .where(and(eq(loginAttempts.key, key), gt(loginAttempts.lockedUntil, sql`now()`)))
    .limit(1);
  if (!row?.until) return 0;
  return Math.max(1, Math.ceil((row.until.getTime() - Date.now()) / 60_000));
}

/** Apunta un fallo. Devuelve cuántos intentos quedan (0 = bloqueado). */
export async function recordFailure(key: string) {
  const db = await getDb();
  // Si el primer fallo fue hace más de 15 minutos, se empieza de cero.
  const stale = sql`${loginAttempts.windowStart} < now() - ${WINDOW}`;
  const failures = sql`case when ${stale} then 1 else ${loginAttempts.failures} + 1 end`;
  const [row] = await db
    .insert(loginAttempts)
    .values({ key, failures: 1 })
    .onConflictDoUpdate({
      target: loginAttempts.key,
      set: {
        failures,
        windowStart: sql`case when ${stale} then now() else ${loginAttempts.windowStart} end`,
        lockedUntil: sql`case when ${failures} >= ${MAX_ATTEMPTS} then now() + ${WINDOW} else null end`,
      },
    })
    .returning({ failures: loginAttempts.failures });

  // De vez en cuando se limpian los intentos viejos.
  if (Math.random() < 0.05) {
    await db
      .delete(loginAttempts)
      .where(
        and(
          lt(loginAttempts.windowStart, sql`now() - interval '1 day'`),
          sql`(${loginAttempts.lockedUntil} is null or ${loginAttempts.lockedUntil} < now())`,
        ),
      );
  }

  return Math.max(0, MAX_ATTEMPTS - (row?.failures ?? MAX_ATTEMPTS));
}

/** Tras entrar bien, se olvidan los fallos. */
export async function clearFailures(key: string) {
  const db = await getDb();
  await db.delete(loginAttempts).where(eq(loginAttempts.key, key));
}

export function lockMessage(minutes: number) {
  return `Demasiados intentos fallidos. Espera ${minutes} ${minutes === 1 ? "minuto" : "minutos"} y vuelve a probar.`;
}

export function attemptsLeftText(left: number) {
  return left === 1 ? "Te queda 1 intento." : `Te quedan ${left} intentos.`;
}
