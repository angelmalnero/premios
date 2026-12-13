"use server";

import { count, eq, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import {
  createSession,
  destroySession,
  hashPassword,
  verifyPassword,
} from "@/lib/auth";
import { getSettings } from "@/lib/data";
import { getDb, schema } from "@/lib/db";
import { safeEqual } from "@/lib/random";
import {
  attemptsLeftText,
  clearFailures,
  clientIp,
  lockedMinutes,
  lockMessage,
  recordFailure,
} from "@/lib/rate-limit";
import { MAX_USERS } from "@/lib/types";

const { users } = schema;

export type AuthState = {
  error: string | null;
  values?: Record<string, string>;
};

const USERNAME_RE = /^[a-z0-9._-]{3,24}$/;

export async function register(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const displayName = String(formData.get("displayName") ?? "").trim();
  const username = String(formData.get("username") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "");
  const code = String(formData.get("code") ?? "").trim();
  const values = { displayName, username, code };

  // Probar códigos sin límite permitiría adivinarlo: 5 fallos y a esperar.
  const attemptKey = `codigo:${await clientIp()}`;
  const wait = await lockedMinutes(attemptKey);
  if (wait > 0) return { error: lockMessage(wait), values };

  if (displayName.length < 2 || displayName.length > 40) {
    return { error: "Escribe tu nombre (entre 2 y 40 caracteres).", values };
  }
  if (!USERNAME_RE.test(username)) {
    return {
      error:
        "El usuario necesita de 3 a 24 caracteres: letras sin tilde, números, puntos o guiones.",
      values,
    };
  }
  if (password.length < 6) {
    return {
      error: "La contraseña necesita al menos 6 caracteres.",
      values,
    };
  }

  const settings = await getSettings();
  const adminCode = process.env.ADMIN_CODE?.trim();
  const isAdminCode = Boolean(adminCode) && safeEqual(code, adminCode!);
  const isInviteCode = safeEqual(
    code.toUpperCase(),
    settings.inviteCode.toUpperCase(),
  );

  if (!isAdminCode && !isInviteCode) {
    const left = await recordFailure(attemptKey);
    return {
      error:
        left > 0
          ? `Ese código no es válido. Pídeselo a quien organiza los premios. ${attemptsLeftText(left)}`
          : lockMessage(15),
      values,
    };
  }
  await clearFailures(attemptKey);

  const passwordHash = await hashPassword(password);
  const db = await getDb();

  let outcome: { id: string; role: "admin" | "user" } | { error: string };
  try {
    outcome = await db.transaction(async (tx) => {
      // Serializa los registros para no pasar nunca de 17 plazas.
      await tx.execute(sql`select pg_advisory_xact_lock(171717)`);

      const [taken] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.username, username))
        .limit(1);
      if (taken) return { error: "Ese usuario ya existe. Elige otro." };

      if (isAdminCode) {
        const [admin] = await tx
          .select({ id: users.id })
          .from(users)
          .where(eq(users.role, "admin"))
          .limit(1);
        if (admin) return { error: "Ya existe una cuenta de administrador." };
      } else {
        const [row] = await tx
          .select({ n: count() })
          .from(users)
          .where(eq(users.role, "user"));
        if ((row?.n ?? 0) >= MAX_USERS) {
          return {
            error: `Las ${MAX_USERS} plazas ya están ocupadas. Habla con quien organiza.`,
          };
        }
      }

      const [created] = await tx
        .insert(users)
        .values({
          username,
          displayName,
          passwordHash,
          role: isAdminCode ? "admin" : "user",
        })
        .returning({ id: users.id, role: users.role });
      return created;
    });
  } catch (error) {
    console.error(error);
    return { error: "No se pudo crear la cuenta. Inténtalo de nuevo.", values };
  }

  if ("error" in outcome) return { error: outcome.error, values };

  await createSession(outcome.id);
  redirect(outcome.role === "admin" ? "/creacion" : "/votar");
}

export async function login(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const username = String(formData.get("username") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "");

  // 5 fallos seguidos con este usuario desde esta conexión: 15 minutos de espera.
  const attemptKey = `entrar:${await clientIp()}:${username}`;
  const wait = await lockedMinutes(attemptKey);
  if (wait > 0) return { error: lockMessage(wait), values: { username } };

  const db = await getDb();
  const [user] = await db
    .select({
      id: users.id,
      role: users.role,
      passwordHash: users.passwordHash,
    })
    .from(users)
    .where(eq(users.username, username))
    .limit(1);

  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    const left = await recordFailure(attemptKey);
    return {
      error:
        left > 0
          ? `Usuario o contraseña incorrectos. ${attemptsLeftText(left)}`
          : lockMessage(15),
      values: { username },
    };
  }

  await clearFailures(attemptKey);
  await createSession(user.id);
  redirect(user.role === "admin" ? "/creacion" : "/votar");
}

export async function logout() {
  await destroySession();
  redirect("/entrar");
}
