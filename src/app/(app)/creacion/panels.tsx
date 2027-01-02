"use client";

import {
  BellRing,
  Check,
  Copy,
  Gamepad2,
  KeyRound,
  Pencil,
  Radio,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  closeEdition,
  deleteCategory,
  deleteUser,
  regenerateInviteCode,
  resetUserPassword,
  setUserAdmin,
  setGalaMode,
  setGalaStart,
  updateSettings,
} from "@/app/actions/admin";
import {
  acceptProposal,
  rejectProposal,
  setProposalsOpen,
} from "@/app/actions/proposals";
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
  hasVotes,
}: {
  id: string;
  title: string;
  hasVotes: boolean;
}) {
  const [pending, startTransition] = useTransition();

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

type GalaMode = "closed" | "live" | "open";

export function GalaPanel({
  mode,
  votingClosed,
  startsAt,
}: {
  mode: GalaMode;
  votingClosed: boolean;
  startsAt: string | null;
}) {
  const [pending, startTransition] = useTransition();
  const [start, setStart] = useState(toMadridInput(startsAt));
  const startChanged = start !== toMadridInput(startsAt);

  function saveStart() {
    startTransition(async () => {
      const result = await setGalaStart(start ? fromMadridInput(start) : null);
      if (result.ok) toast.success(start ? "Hora de la gala guardada" : "Hora de la gala quitada");
      else toast.error(result.error);
    });
  }

  function change(target: GalaMode, message: string, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    startTransition(async () => {
      const result = await setGalaMode(target);
      if (result.ok) toast.success(message);
      else toast.error(result.error);
    });
  }

  const closeVoting = votingClosed
    ? ""
    : " La votación normal se cierra en ese momento, aunque no haya llegado la fecha de cierre.";

  return (
    <Panel title="En directo" highlight>
      <p className="mt-3 text-[15px] leading-snug text-fg-mute" role="status">
        {mode === "live" &&
          "En directo: los móviles de todos siguen lo que hagas en la pantalla grande o en el mando. Nadie puede adelantarse."}
        {mode === "open" &&
          "Abierta: cada uno la ve a su ritmo, con todos los resultados."}
        {mode === "closed" &&
          "Cerrada: solo tú la ves, como vista previa. Ojo, la vista previa enseña los resultados."}
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        {mode !== "live" && (
          <button
            type="button"
            className="btn btn-primary"
            disabled={pending}
            onClick={() =>
              change(
                "live",
                "Gala en directo",
                `¿Empezar la gala en directo? Los móviles verán lo mismo que la pantalla grande.${closeVoting}`,
              )
            }
          >
            <Radio size={16} aria-hidden />
            Empezar en directo
          </button>
        )}
        <Link href="/presentacion/mando" className="btn btn-outline">
          <Gamepad2 size={16} aria-hidden />
          Mando
        </Link>
        <Link href="/presentacion?pantalla=1" className="btn btn-outline">
          {mode === "live" ? "Pantalla grande" : "Abrir presentación"}
        </Link>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {mode !== "open" && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={pending}
            onClick={() =>
              change(
                "open",
                "Gala abierta a todos",
                `¿Abrir la gala a todos? Cada uno podrá verla a su ritmo, con los ganadores.${closeVoting}`,
              )
            }
          >
            Abrir a todos sin directo
          </button>
        )}
        {mode !== "closed" && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={pending}
            onClick={() => change("closed", "Gala cerrada: solo la ves tú")}
          >
            Volver a cerrar
          </button>
        )}
      </div>
      <div className="mt-5 border-t border-slate pt-4">
        <DateField
          id="gala-start"
          label="Hora de la gala"
          hint="Para la cuenta atrás de la sala de espera. Al empezar el directo, la pantalla grande enseña quién va entrando; puedes empezar aunque no haya entrado nadie."
          value={start}
          onChange={setStart}
        />
        {startChanged && (
          <button type="button" className="btn btn-outline btn-sm mt-2" disabled={pending} onClick={saveStart}>
            Guardar hora
          </button>
        )}
      </div>
      <ul className="mt-5 space-y-2 text-[15px]">
        <li>
          <Link
            href="/presentacion/ejemplo"
            className="font-bold text-primary underline underline-offset-4"
          >
            Ver ejemplo con datos inventados
          </Link>
        </li>
      </ul>
    </Panel>
  );
}

type PendingProposal = {
  id: string;
  kind: "nominee" | "category";
  title: string;
  reason: string;
  categoryTitle: string | null;
  author: string;
};

export function ProposalsPanel({
  open,
  pending: list,
}: {
  open: boolean;
  pending: PendingProposal[];
}) {
  const [pending, startTransition] = useTransition();

  function toggle() {
    startTransition(async () => {
      const result = await setProposalsOpen(!open);
      if (result.ok) toast.success(open ? "Propuestas cerradas" : "Propuestas abiertas");
      else toast.error(result.error);
    });
  }

  function review(p: PendingProposal, accept: boolean) {
    if (!accept && !window.confirm(`¿Descartar «${p.title}»? Dejará de salir en las propuestas por revisar.`)) return;
    startTransition(async () => {
      const result = accept ? await acceptProposal(p.id) : await rejectProposal(p.id);
      if (!result.ok) toast.error(result.error);
      else if (!accept) toast.success("Propuesta descartada");
      else if (p.kind === "category") toast.success(`Categoría «${p.title}» creada. Añádele nominados.`);
      else toast.success(`${p.title} nominado en «${p.categoryTitle}»`);
    });
  }

  return (
    <Panel title={`Propuestas${list.length ? ` por revisar (${list.length})` : ""}`} highlight={list.length > 0}>
      <p className="mt-3 text-[15px] leading-snug text-fg-mute">
        {open
          ? "Abiertas: todos pueden proponer nominados y categorías nuevas. Tú decides cuáles entran."
          : "Cerradas. Ábrelas para que la gente proponga nominados y categorías."}
      </p>
      <button
        type="button"
        className={`btn mt-4 ${open ? "btn-secondary" : "btn-primary"}`}
        onClick={toggle}
        disabled={pending}
      >
        {open ? "Cerrar propuestas" : "Abrir propuestas"}
      </button>
      {list.length > 0 && (
        <ul className="mt-4 divide-y divide-slate">
          {list.map((p) => (
            <li key={p.id} className="py-3">
              <p className="text-[13px] font-extrabold tracking-[0.06em] text-primary uppercase">
                {p.kind === "category" ? "Categoría nueva" : `Nominado en ${p.categoryTitle ?? "—"}`}
              </p>
              <p className="mt-1 text-[17px] font-bold text-fg">{p.title}</p>
              {p.reason && (
                <p className="mt-1 text-[15px] leading-snug whitespace-pre-line text-fg-mute">
                  {p.reason}
                </p>
              )}
              <p className="mt-1 text-[13px] text-fg-mute">Propuesta de {p.author}</p>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => review(p, true)}
                  disabled={pending}
                >
                  <Check size={15} aria-hidden />
                  Aceptar
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => review(p, false)}
                  disabled={pending}
                >
                  Descartar
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export function EditionPanel({ eventName }: { eventName: string }) {
  const [pending, startTransition] = useTransition();
  const [nextName, setNextName] = useState(() => {
    const year = /\b(20\d\d)\b/.exec(eventName);
    return year ? eventName.replace(year[1], String(Number(year[1]) + 1)) : "";
  });
  const [clearNominees, setClearNominees] = useState(true);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const warning =
      `¿Cerrar «${eventName}»? Su palmarés se guarda en Ganadores y se borran todos los votos, la porra, las propuestas y las reacciones` +
      (clearNominees ? ", y los nominados de cada categoría" : "") +
      ". Las cuentas, las categorías y el álbum se quedan. No se puede deshacer.";
    if (!window.confirm(warning)) return;
    startTransition(async () => {
      const result = await closeEdition({ nextName, clearNominees });
      if (result.ok) toast.success(`Edición cerrada. Empieza «${nextName}».`);
      else toast.error(result.error);
    });
  }

  return (
    <Panel title="Cerrar la edición">
      <p className="mt-3 text-[15px] leading-snug text-fg-mute">
        Cuando acabe la gala: guarda el palmarés de este año en{" "}
        <Link href="/ganadores" className="font-bold text-primary underline underline-offset-4">
          Ganadores
        </Link>{" "}
        y deja la web lista para el año que viene.
      </p>
      <form onSubmit={submit} className="mt-5 space-y-5">
        <div>
          <label htmlFor="next-edition" className="label">
            Nombre de la próxima edición
          </label>
          <input
            id="next-edition"
            className="field"
            value={nextName}
            onChange={(e) => setNextName(e.target.value)}
            maxLength={60}
            required
          />
        </div>
        <label className="flex items-start gap-3 text-[15px] text-fg">
          <input
            type="checkbox"
            className="mt-1 size-4 accent-(--color-primary)"
            checked={clearNominees}
            onChange={(e) => setClearNominees(e.target.checked)}
          />
          Vaciar los nominados (las categorías se quedan)
        </label>
        <button type="submit" className="btn btn-danger" disabled={pending}>
          {pending ? "Cerrando…" : "Cerrar la edición"}
        </button>
      </form>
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
    <Panel title="Premios y votación">
      <form onSubmit={submit} className="mt-5 space-y-5">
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
  guesses: number;
  canManage: boolean;
};

export function PeoplePanel({
  people,
  categoryCount,
  owner,
}: {
  people: Person[];
  categoryCount: number;
  /** La cuenta de admin: la única que da y quita permisos. */
  owner: boolean;
}) {
  const missing = people.filter((p) => p.votesCast < categoryCount);
  const complete = people.length - missing.length;

  function copyReminder() {
    const url = `${window.location.origin}/votar`;
    const names = missing
      .map((p) => `${p.displayName} (${p.votesCast} de ${categoryCount})`)
      .join(", ");
    copy(
      `¡Recordatorio! Todavía faltan votos para los premios: ${url}\nOs falta votar: ${names}`,
      "Recordatorio copiado",
    );
  }

  return (
    <Panel title={`Personas (${people.length} de ${MAX_USERS})`}>
      {people.length > 0 && categoryCount > 0 && (
        <div className="mt-3">
          <p className="text-[15px] text-fg">
            Han votado en todo: <b className="text-primary">{complete}</b> de {people.length}.
          </p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate">
            <div
              className="h-full origin-left rounded-full bg-primary"
              style={{ transform: `scaleX(${complete / people.length})` }}
            />
          </div>
          {missing.length > 0 && (
            <button type="button" className="btn btn-outline btn-sm mt-3" onClick={copyReminder}>
              <BellRing size={15} aria-hidden />
              Copiar recordatorio para los que faltan
            </button>
          )}
        </div>
      )}
      {people.length === 0 ? (
        <p className="mt-3 text-[15px] text-fg-mute">
          Nadie se ha registrado todavía. Comparte el código de invitación.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-slate">
          {people.map((p) => (
            <PersonRow key={p.id} person={p} categoryCount={categoryCount} owner={owner} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

function PersonRow({
  person,
  categoryCount,
  owner,
}: {
  person: Person;
  categoryCount: number;
  owner: boolean;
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

  function toggleAdmin() {
    const give = !person.canManage;
    if (
      give &&
      !window.confirm(
        `¿Dar permisos de admin a ${person.displayName}? Podrá cambiar todo en Creación, ver los resultados y llevar la gala, sin dejar de votar.`,
      )
    )
      return;
    startTransition(async () => {
      const result = await setUserAdmin(person.id, give);
      if (result.ok) toast.success(give ? `${person.displayName} ya es admin` : `${person.displayName} ya no es admin`);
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
            {person.guesses > 0 && `. Porra: ${person.guesses}`}
          </p>
        </div>
        {(owner || !person.canManage) && (
          <>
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
          </>
        )}
      </div>
      {owner ? (
        <button
          type="button"
          className={`btn btn-sm mt-2 ml-12 ${person.canManage ? "btn-primary" : "btn-outline"}`}
          onClick={toggleAdmin}
          disabled={pending}
        >
          <ShieldCheck size={15} aria-hidden />
          {person.canManage ? "Quitar admin" : "Hacer admin"}
        </button>
      ) : (
        person.canManage && <p className="mt-1 ml-12 text-[14px] font-bold text-primary">También es admin</p>
      )}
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
