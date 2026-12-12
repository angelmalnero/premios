"use client";

import { CircleAlert } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";
import { type AuthState, login, register } from "@/app/actions/auth";

const initial: AuthState = { error: null };

function ErrorMessage({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="mt-5 flex gap-2 rounded-md bg-surface-card px-4 py-3 text-[14px] font-semibold text-error"
    >
      <CircleAlert size={18} className="mt-px shrink-0" aria-hidden />
      {message}
    </p>
  );
}

function Field({
  label,
  hint,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
  name: string;
}) {
  const id = `field-${props.name}`;
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <input
        id={id}
        className="field"
        aria-describedby={hint ? `${id}-hint` : undefined}
        {...props}
      />
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 text-[13px] text-mute">
          {hint}
        </p>
      )}
    </div>
  );
}

export function LoginForm() {
  const [state, action, pending] = useActionState(login, initial);

  return (
    <form action={action} className="w-full max-w-[400px]">
      <h2 className="font-condensed text-display-lg">Entra para votar</h2>
      <p className="mt-3 text-mute">
        ¿Aún no tienes cuenta?{" "}
        <Link
          href="/registro"
          className="font-semibold text-ink underline underline-offset-4"
        >
          Créala con tu código
        </Link>
      </p>

      <div className="mt-8 space-y-4">
        <Field
          label="Usuario"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          defaultValue={state.values?.username}
        />
        <Field
          label="Contraseña"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </div>

      <ErrorMessage message={state.error} />

      <button
        type="submit"
        className="btn btn-primary btn-lg mt-6 w-full"
        disabled={pending}
      >
        {pending ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}

export function RegisterForm({ seatsLeft }: { seatsLeft: number }) {
  const [state, action, pending] = useActionState(register, initial);

  return (
    <form action={action} className="w-full max-w-[400px]">
      <h2 className="font-condensed text-display-lg">Crea tu cuenta</h2>
      <p className="mt-3 text-mute">
        {seatsLeft > 0
          ? `Quedan ${seatsLeft} ${seatsLeft === 1 ? "plaza" : "plazas"}. `
          : "Las plazas están completas. "}
        ¿Ya tienes cuenta?{" "}
        <Link
          href="/entrar"
          className="font-semibold text-ink underline underline-offset-4"
        >
          Entra
        </Link>
      </p>

      <div className="mt-8 space-y-4">
        <Field
          label="Tu nombre"
          name="displayName"
          autoComplete="nickname"
          required
          maxLength={40}
          hint="Como te conoce el grupo."
          defaultValue={state.values?.displayName}
        />
        <Field
          label="Usuario"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          minLength={3}
          maxLength={24}
          hint="Para entrar. Sin espacios ni tildes."
          defaultValue={state.values?.username}
        />
        <Field
          label="Contraseña"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={6}
          hint="Mínimo 6 caracteres."
        />
        <Field
          label="Código de invitación"
          name="code"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          required
          hint="Te lo pasa quien organiza los premios."
          defaultValue={state.values?.code}
        />
      </div>

      <ErrorMessage message={state.error} />

      <button
        type="submit"
        className="btn btn-primary btn-lg mt-6 w-full"
        disabled={pending}
      >
        {pending ? "Creando cuenta…" : "Crear cuenta"}
      </button>
    </form>
  );
}
