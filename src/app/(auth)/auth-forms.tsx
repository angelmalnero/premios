"use client";

import { CircleAlert, Eye, EyeOff, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import { type AuthState, login, register } from "@/app/actions/auth";

const initial: AuthState = { error: null };

function ErrorMessage({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="mt-5 flex gap-2 rounded-md border border-error/40 bg-bg/70 px-4 py-3 text-[15px] font-bold text-error"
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
  const secret = props.type === "password";
  // Las contraseñas se pueden ver para comprobar que están bien escritas.
  const [shown, setShown] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          className={`field ${secret ? "pr-12" : ""}`}
          aria-describedby={hint ? `${id}-hint` : undefined}
          {...props}
          type={secret && shown ? "text" : props.type}
        />
        {secret && (
          <button
            type="button"
            className="absolute top-1/2 right-1.5 grid size-9 -translate-y-1/2 place-items-center rounded-sm text-[#5f6b6d] transition-colors duration-150 hover:bg-black/5 hover:text-bg"
            onClick={() => setShown(!shown)}
            aria-label={shown ? "Ocultar la contraseña" : "Ver la contraseña"}
            aria-pressed={shown}
          >
            {shown ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
          </button>
        )}
      </div>
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 text-[14px] text-fg-mute">
          {hint}
        </p>
      )}
    </div>
  );
}

function FormCard({ children }: { children: React.ReactNode }) {
  return (
    <div className="auth-card rounded-md border border-white/[0.07] bg-elevated p-6 shadow-lift backdrop-blur-[30px] sm:p-8">
      {children}
    </div>
  );
}

export function LoginForm() {
  const [state, action, pending] = useActionState(login, initial);

  return (
    <FormCard>
      <form action={action}>
        <h2 className="text-[32px] leading-none font-extrabold text-fg uppercase">
          Entra para votar
        </h2>
        <p className="mt-3 text-fg-mute">
          ¿Aún no tienes cuenta?{" "}
          <Link
            href="/registro"
            className="font-bold text-primary underline underline-offset-4"
          >
            Créala con tu código
          </Link>
        </p>

        <div className="mt-8 space-y-5">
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
          className="btn btn-primary btn-lg mt-7 w-full"
          disabled={pending}
        >
          {pending && <LoaderCircle size={20} className="animate-spin" aria-hidden />}
          {pending ? "Entrando…" : "Entrar"}
        </button>
      </form>
    </FormCard>
  );
}

export function RegisterForm({ seatsLeft }: { seatsLeft: number }) {
  const [state, action, pending] = useActionState(register, initial);

  return (
    <FormCard>
      <form action={action}>
        <h2 className="text-[32px] leading-none font-extrabold text-fg uppercase">
          Crea tu cuenta
        </h2>
        <p className="mt-3 text-fg-mute">
          {seatsLeft > 0
            ? `Quedan ${seatsLeft} ${seatsLeft === 1 ? "plaza" : "plazas"}. `
            : "Las plazas están completas. "}
          ¿Ya tienes cuenta?{" "}
          <Link
            href="/entrar"
            className="font-bold text-primary underline underline-offset-4"
          >
            Entra
          </Link>
        </p>

        <div className="mt-8 space-y-5">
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
          className="btn btn-primary btn-lg mt-7 w-full"
          disabled={pending}
        >
          {pending && <LoaderCircle size={20} className="animate-spin" aria-hidden />}
          {pending ? "Creando cuenta…" : "Crear cuenta"}
        </button>
      </form>
    </FormCard>
  );
}
