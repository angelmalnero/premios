"use client";

import {
  ArrowDown,
  ArrowUp,
  Copy,
  KeyRound,
  Pencil,
  RefreshCw,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  deleteCategory,
  deleteUser,
  moveCategory,
  regenerateInviteCode,
  resetUserPassword,
  setPresentationUnlocked,
  updateSettings,
} from "@/app/actions/admin";
import { Avatar } from "@/components/avatar";
import { fromMadridInput, toMadridInput } from "@/lib/format";
import { MAX_USERS } from "@/lib/types";

async function copy(text: string, message: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(message);
  } catch {
    toast.error("No se pudo copiar. Selecciónalo y cópialo a mano.");
  }
}

function Panel({
  title,
  children,
  dark = false,
}: {
  title: string;
  children: React.ReactNode;
  dark?: boolean;
}) {
  return (
    <section
      className={`rounded-lg p-5 sm:p-6 ${
        dark ? "bg-surface-dark text-on-dark" : "bg-surface-card"
      }`}
    >
      <h2 className={`text-heading-lg ${dark ? "text-on-dark" : ""}`}>{title}</h2>
      {children}
    </section>
  );
}

export function CategoryRowActions({
  id,
  title,
  isFirst,
  isLast,
  hasVotes,
}: {
  id: string;
  title: string;
  isFirst: boolean;
  isLast: boolean;
  hasVotes: boolean;
}) {
  const [pending, startTransition] = useTransition();

  function move(direction: -1 | 1) {
    startTransition(async () => {
      const result = await moveCategory(id, direction);
      if (!result.ok) toast.error(result.error);
    });
  }

  function remove() {
    const warning = hasVotes
      ? `¿Eliminar «${title}»? Ya tiene votos y se perderán.`
      : `¿Eliminar «${title}»?`;
    if (!window.confirm(warning)) return;
    startTransition(async () => {
      const result = await deleteCategory(id);
      if (result.ok) toast.success("Categoría eliminada");
      else toast.error(result.error);
    });
  }

  return (
    <div className="flex shrink-0 items-center gap-0.5">
      <button
        type="button"
        className="btn btn-ghost btn-icon hidden sm:inline-flex"
        onClick={() => move(-1)}
        disabled={pending || isFirst}
        aria-label={`Subir «${title}»`}
        title="Subir"
      >
        <ArrowUp size={18} aria-hidden />
      </button>
      <button
        type="button"
        className="btn btn-ghost btn-icon hidden sm:inline-flex"
        onClick={() => move(1)}
        disabled={pending || isLast}
        aria-label={`Bajar «${title}»`}
        title="Bajar"
      >
        <ArrowDown size={18} aria-hidden />
      </button>
      <Link
        href={`/creacion/categorias/${id}`}
        className="btn btn-ghost btn-icon"
        aria-label={`Editar «${title}»`}
        title="Editar"
      >
        <Pencil size={18} aria-hidden />
      </Link>
      <button
        type="button"
        className="btn btn-danger btn-icon"
        onClick={remove}
        disabled={pending}
        aria-label={`Eliminar «${title}»`}
        title="Eliminar"
      >
        <Trash2 size={18} aria-hidden />
      </button>
    </div>
  );
}

export function PresentationPanel({
  unlocked,
  votingClosed,
}: {
  unlocked: boolean;
  votingClosed: boolean;
}) {
  const [pending, startTransition] = useTransition();

  function toggle() {
    if (!unlocked) {
      const message = votingClosed
        ? "¿Desbloquear la presentación? Todo el mundo podrá ver a los ganadores."
        : "La votación sigue abierta: se verán resultados provisionales. ¿Desbloquear igualmente?";
      if (!window.confirm(message)) return;
    }
    startTransition(async () => {
      const result = await setPresentationUnlocked(!unlocked);
      if (result.ok) {
        toast.success(
          unlocked ? "Presentación bloqueada" : "Presentación desbloqueada",
        );
      } else {
        toast.error(result.error);
      }
    });
  }

  return (
    <Panel title="Presentación" dark>
      <p className="mt-2 text-[15px] leading-snug text-on-dark-mute">
        {unlocked
          ? "Desbloqueada: todo el mundo puede ver a los ganadores."
          : "Bloqueada: solo tú puedes abrirla, como vista previa. Ojo, la vista previa enseña los resultados."}
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={toggle}
          disabled={pending}
          className={`btn ${unlocked ? "btn-secondary" : "btn-primary"}`}
        >
          {unlocked ? "Volver a bloquear" : "Desbloquear para todos"}
        </button>
        <Link
          href="/presentacion"
          className="btn bg-canvas/10 text-on-dark hover:bg-canvas/20"
        >
          Abrir presentación
        </Link>
      </div>
      <p className="mt-4 text-[14px] text-on-dark-mute">
        ¿Quieres ver cómo queda sin destripar nada?{" "}
        <Link
          href="/presentacion/ejemplo"
          className="font-semibold text-on-dark underline underline-offset-4"
        >
          Ver ejemplo con datos inventados
        </Link>
      </p>
    </Panel>
  );
}

export function SettingsPanel({
  eventName,
  closesAt,
}: {
  eventName: string;
  closesAt: string | null;
}) {
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState(eventName);
  const [deadline, setDeadline] = useState(toMadridInput(closesAt));

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await updateSettings({
        eventName: name,
        closesAt: deadline ? fromMadridInput(deadline) : null,
      });
      if (result.ok) toast.success("Ajustes guardados");
      else toast.error(result.error);
    });
  }

  return (
    <Panel title="Votación">
      <form onSubmit={submit} className="mt-4 space-y-4">
        <div>
          <label htmlFor="event-name" className="label">
            Nombre de los premios
          </label>
          <input
            id="event-name"
            className="field"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            required
          />
        </div>
        <div>
          <label htmlFor="closes-at" className="label">
            Cierre de la votación
          </label>
          <input
            id="closes-at"
            type="datetime-local"
            className="field"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
            aria-describedby="closes-at-hint"
          />
          <p id="closes-at-hint" className="mt-1.5 text-[13px] text-mute">
            Hora de España. Vacío: la votación sigue abierta hasta que pongas
            una fecha.
          </p>
        </div>
        <div className="flex gap-2">
          <button type="submit" className="btn btn-dark" disabled={pending}>
            {pending ? "Guardando…" : "Guardar ajustes"}
          </button>
          {deadline && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setDeadline("")}
            >
              Quitar fecha
            </button>
          )}
        </div>
      </form>
    </Panel>
  );
}

export function InviteCodePanel({
  code,
  seatsLeft,
}: {
  code: string;
  seatsLeft: number;
}) {
  const [pending, startTransition] = useTransition();

  function regenerate() {
    if (
      !window.confirm(
        "¿Generar un código nuevo? El actual dejará de servir para registrarse.",
      )
    )
      return;
    startTransition(async () => {
      const result = await regenerateInviteCode();
      if (result.ok) toast.success("Código nuevo generado");
      else toast.error(result.error);
    });
  }

  function copyInvite() {
    const url = `${window.location.origin}/registro`;
    copy(
      `Crea tu cuenta para votar en los premios: ${url}\nCódigo de invitación: ${code}`,
      "Invitación copiada",
    );
  }

  return (
    <Panel title="Código de invitación">
      <p className="mt-2 text-[15px] leading-snug text-mute">
        Compártelo con quien vaya a votar.{" "}
        {seatsLeft > 0
          ? `Quedan ${seatsLeft} de ${MAX_USERS} plazas.`
          : "Las plazas están completas."}
      </p>
      <p className="mt-4 font-condensed text-[44px] leading-none font-extrabold tracking-[0.06em] text-ink select-all">
        {code}
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        <button type="button" className="btn btn-dark" onClick={copyInvite}>
          <Copy size={16} aria-hidden />
          Copiar invitación
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={regenerate}
          disabled={pending}
        >
          <RefreshCw size={16} aria-hidden />
          Generar otro
        </button>
      </div>
    </Panel>
  );
}

type Person = {
  id: string;
  username: string;
  displayName: string;
  votesCast: number;
};

export function PeoplePanel({
  people,
  categoryCount,
}: {
  people: Person[];
  categoryCount: number;
}) {
  return (
    <Panel title={`Personas (${people.length} de ${MAX_USERS})`}>
      {people.length === 0 ? (
        <p className="mt-2 text-[15px] text-mute">
          Nadie se ha registrado todavía. Comparte el código de invitación.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-hairline">
          {people.map((p) => (
            <PersonRow key={p.id} person={p} categoryCount={categoryCount} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

function PersonRow({
  person,
  categoryCount,
}: {
  person: Person;
  categoryCount: number;
}) {
  const [pending, startTransition] = useTransition();
  const [tempPassword, setTempPassword] = useState<string | null>(null);
  const done = categoryCount > 0 && person.votesCast >= categoryCount;

  function reset() {
    if (
      !window.confirm(
        `¿Crear una contraseña nueva para ${person.displayName}? La actual dejará de funcionar.`,
      )
    )
      return;
    startTransition(async () => {
      const result = await resetUserPassword(person.id);
      if (result.ok) setTempPassword(result.password);
      else toast.error(result.error);
    });
  }

  function remove() {
    if (
      !window.confirm(
        `¿Eliminar la cuenta de ${person.displayName}? Se borran también sus votos y queda una plaza libre.`,
      )
    )
      return;
    startTransition(async () => {
      const result = await deleteUser(person.id);
      if (result.ok) toast.success("Cuenta eliminada");
      else toast.error(result.error);
    });
  }

  return (
    <li className="py-3">
      <div className="flex items-center gap-3">
        <Avatar name={person.displayName} imageId={null} size={36} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold text-ink">
            {person.displayName}
          </p>
          <p className="truncate text-[13px] text-mute">
            @{person.username}.{" "}
            <span className={done ? "font-semibold text-success-deep" : ""}>
              Votó en {person.votesCast} de {categoryCount}
            </span>
          </p>
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-icon"
          onClick={reset}
          disabled={pending}
          aria-label={`Nueva contraseña para ${person.displayName}`}
          title="Nueva contraseña"
        >
          <KeyRound size={17} aria-hidden />
        </button>
        <button
          type="button"
          className="btn btn-danger btn-icon"
          onClick={remove}
          disabled={pending}
          aria-label={`Eliminar a ${person.displayName}`}
          title="Eliminar cuenta"
        >
          <Trash2 size={17} aria-hidden />
        </button>
      </div>
      {tempPassword && (
        <div className="mt-2 flex items-center justify-between gap-2 rounded-sm bg-canvas px-3 py-2">
          <p className="text-[13px] text-mute">
            Contraseña nueva:{" "}
            <b className="text-[15px] tracking-wide text-ink select-all">
              {tempPassword}
            </b>
          </p>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => copy(tempPassword, "Contraseña copiada")}
          >
            Copiar
          </button>
        </div>
      )}
    </li>
  );
}
