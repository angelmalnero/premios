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
  highlight = false,
}: {
  title: string;
  children: React.ReactNode;
  highlight?: boolean;
}) {
  return (
    <section
      className={`rounded-md p-5 sm:p-6 ${
        highlight
          ? "border-2 border-primary bg-surface-deep shadow-glow-primary"
          : "bg-surface"
      }`}
    >
      <h2 className="text-[24px] leading-none font-extrabold text-fg uppercase">{title}</h2>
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
    <div className="flex shrink-0 items-center gap-1.5">
      <button
        type="button"
        className="btn btn-outline btn-icon hidden sm:inline-flex"
        onClick={() => move(-1)}
        disabled={pending || isFirst}
        aria-label={`Subir «${title}»`}
        title="Subir"
      >
        <ArrowUp size={18} aria-hidden />
      </button>
      <button
        type="button"
        className="btn btn-outline btn-icon hidden sm:inline-flex"
        onClick={() => move(1)}
        disabled={pending || isLast}
        aria-label={`Bajar «${title}»`}
        title="Bajar"
      >
        <ArrowDown size={18} aria-hidden />
      </button>
      <Link
        href={`/creacion/categorias/${id}`}
        className="btn btn-outline btn-icon"
        aria-label={`Editar «${title}»`}
        title="Editar"
      >
        <Pencil size={18} aria-hidden />
      </Link>
      <button
        type="button"
        className="btn btn-outline btn-icon text-error"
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
    <Panel title="Presentación" highlight>
      <p className="mt-3 text-[15px] leading-snug text-fg-mute">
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
        <Link href="/presentacion" className="btn btn-outline">
          Abrir presentación
        </Link>
      </div>
      <p className="mt-5 text-[14px] text-fg-mute">
        ¿Quieres ver cómo queda sin destripar nada?{" "}
        <Link
          href="/presentacion/ejemplo"
          className="font-bold text-primary underline underline-offset-4"
        >
          Ver ejemplo con datos inventados
        </Link>
      </p>
    </Panel>
  );
}

function DateField({
  id,
  label,
  hint,
  value,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          type="datetime-local"
          className="field min-w-0 flex-1"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-describedby={`${id}-hint`}
        />
        {value && (
          <button
            type="button"
            className="btn btn-ghost btn-sm shrink-0"
            onClick={() => onChange("")}
            aria-label={`Quitar ${label.toLowerCase()}`}
          >
            Quitar
          </button>
        )}
      </div>
      <p id={`${id}-hint`} className="mt-1.5 text-[14px] text-fg-mute">
        {hint}
      </p>
    </div>
  );
}

export function SettingsPanel({
  eventName,
  opensAt,
  closesAt,
}: {
  eventName: string;
  opensAt: string | null;
  closesAt: string | null;
}) {
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState(eventName);
  const [opening, setOpening] = useState(toMadridInput(opensAt));
  const [deadline, setDeadline] = useState(toMadridInput(closesAt));

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await updateSettings({
        eventName: name,
        opensAt: opening ? fromMadridInput(opening) : null,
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
        <DateField
          id="opens-at"
          label="Apertura de la votación"
          hint="Hora de España. Hasta entonces se ven las categorías pero no se puede votar. Vacío: ya está abierta."
          value={opening}
          onChange={setOpening}
        />
        <DateField
          id="closes-at"
          label="Cierre de la votación"
          hint="Hora de España. Vacío: sigue abierta hasta que pongas una fecha."
          value={deadline}
          onChange={setDeadline}
        />
        <button type="submit" className="btn btn-secondary" disabled={pending}>
          {pending ? "Guardando…" : "Guardar ajustes"}
        </button>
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
      <p className="mt-3 text-[15px] leading-snug text-fg-mute">
        Compártelo con quien vaya a votar.{" "}
        {seatsLeft > 0
          ? `Quedan ${seatsLeft} de ${MAX_USERS} plazas.`
          : "Las plazas están completas."}
      </p>
      <p className="mt-5 font-serif text-[48px] leading-none tracking-[0.08em] text-primary select-all">
        {code}
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" onClick={copyInvite}>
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
        <p className="mt-3 text-[15px] text-fg-mute">
          Nadie se ha registrado todavía. Comparte el código de invitación.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-slate">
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
        <Avatar name={person.displayName} size={36} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[16px] font-bold text-fg">
            {person.displayName}
          </p>
          <p className="truncate text-[14px] text-fg-mute">
            @{person.username}.{" "}
            <span className={done ? "font-bold text-primary" : ""}>
              Votó en {person.votesCast} de {categoryCount}
            </span>
          </p>
        </div>
        <button
          type="button"
          className="btn btn-outline btn-icon"
          onClick={reset}
          disabled={pending}
          aria-label={`Nueva contraseña para ${person.displayName}`}
          title="Nueva contraseña"
        >
          <KeyRound size={17} aria-hidden />
        </button>
        <button
          type="button"
          className="btn btn-outline btn-icon text-error"
          onClick={remove}
          disabled={pending}
          aria-label={`Eliminar a ${person.displayName}`}
          title="Eliminar cuenta"
        >
          <Trash2 size={17} aria-hidden />
        </button>
      </div>
      {tempPassword && (
        <div className="mt-2 flex items-center justify-between gap-2 rounded-sm bg-bg px-3 py-2">
          <p className="text-[14px] text-fg-mute">
            Contraseña nueva:{" "}
            <b className="text-[16px] tracking-wide text-primary select-all">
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
