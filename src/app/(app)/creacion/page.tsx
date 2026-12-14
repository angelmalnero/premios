import { Check, ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { galaMode, getAdminOverview, getPendingProposals, getSettings, isVotingClosed } from "@/lib/data";
import { formatDateTime, plural } from "@/lib/format";
import { MAX_USERS } from "@/lib/types";
import { SectionHead } from "./tabs";

export const metadata: Metadata = { title: "Creación · Premios" };

type Phase = { title: string; status: string; done: boolean; href: string; action: string };
type Attention = { text: string; href: string };

type Overview = Awaited<ReturnType<typeof getAdminOverview>>;
type Settings = Awaited<ReturnType<typeof getSettings>>;

/** Las cinco fases de una edición, en orden, con cómo va cada una. */
function season(o: Overview, s: Settings, proposals: number) {
  const now = Date.now();
  const mode = galaMode(s);
  const closed = isVotingClosed(s);
  const empty = o.categories.filter((c) => c.nomineeCount === 0);
  const voters = o.people.length;
  const complete = o.people.filter((p) => p.votesCast >= o.votableCount).length;
  const before = s.opensAt !== null && s.opensAt.getTime() > now;

  const phases: Phase[] = [
    {
      title: "Categorías",
      done: o.votableCount > 0,
      status:
        o.categories.length === 0
          ? "Todavía no hay ninguna."
          : `${plural(o.categories.length, "categoría", "categorías")}${empty.length ? `, ${empty.length} sin nominados` : ", todas con nominados"}.`,
      href: o.categories.length ? "/creacion/categorias" : "/creacion/categorias/nueva",
      action: o.categories.length ? "Ver categorías" : "Crear la primera",
    },
    {
      title: "Invitar",
      done: voters > 0,
      status: voters ? `${voters} de ${MAX_USERS} personas dentro.` : "Nadie se ha unido todavía.",
      href: "/creacion/personas",
      action: voters ? "Ver personas" : "Copiar la invitación",
    },
    {
      title: "Votación",
      done: closed,
      status: closed
        ? `Cerrada. ${complete} de ${voters} votaron en todo.`
        : before
          ? `Abre el ${formatDateTime(s.opensAt!)}.`
          : `Abierta${s.closesAt ? ` hasta el ${formatDateTime(s.closesAt)}` : ", sin fecha de cierre"}. ${complete} de ${voters} han votado en todo.`,
      href: "/creacion/ajustes",
      action: "Cambiar fechas",
    },
    {
      title: "La gala",
      done: mode === "open",
      status:
        mode === "live"
          ? "En directo ahora mismo."
          : mode === "open"
            ? "Abierta: cada uno la ve a su ritmo."
            : s.galaStartsAt
              ? `El ${formatDateTime(s.galaStartsAt)}.`
              : "Sin hora todavía.",
      href: "/creacion/gala",
      action: mode === "live" ? "Llevar la gala" : "Preparar el guion",
    },
    {
      title: "Cerrar la edición",
      done: false,
      status: "Guarda el palmarés y deja todo listo para el año que viene.",
      href: "/creacion/ajustes",
      action: "Cerrar la edición",
    },
  ];
  const current = mode === "live" ? 3 : Math.max(0, phases.findIndex((p) => !p.done));

  const attention: Attention[] = [];
  if (proposals) {
    attention.push({
      text: `${plural(proposals, "propuesta", "propuestas")} por revisar.`,
      href: "/creacion/categorias",
    });
  }
  for (const c of empty.slice(0, 3)) {
    attention.push({ text: `«${c.title}» no tiene nominados y no sale en la votación.`, href: `/creacion/categorias/${c.id}` });
  }
  if (empty.length > 3) attention.push({ text: `Y ${empty.length - 3} categorías más sin nominados.`, href: "/creacion/categorias" });
  if (!closed && !before && voters > complete && o.votableCount > 0) {
    attention.push({
      text: `A ${plural(voters - complete, "persona", "personas")} les faltan votos. Copia el recordatorio.`,
      href: "/creacion/personas",
    });
  }
  if (closed && mode === "closed" && !s.galaStartsAt) {
    attention.push({ text: "Pon la hora de la gala para la cuenta atrás de la sala de espera.", href: "/creacion/gala" });
  }
  return { phases, current, attention };
}

export default async function OverviewPage() {
  await requireAdmin();
  const [overview, settings, proposals] = await Promise.all([getAdminOverview(), getSettings(), getPendingProposals()]);
  const { phases, current, attention } = season(overview, settings, proposals.length);

  return (
    <div className="mx-auto max-w-[1440px] px-4 pb-16 sm:px-6 md:px-[72px]">
      <SectionHead
        title={settings.eventName}
        intro={
          <>
            Ahora toca: <b className="text-fg">{phases[current].title.toLowerCase()}</b>. {phases[current].status}
          </>
        }
      />

      <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Categorías", value: overview.categories.length, href: "/creacion/categorias" },
          {
            label: "Nominados",
            value: overview.categories.reduce((n, c) => n + c.nomineeCount, 0),
            href: "/creacion/categorias",
          },
          { label: `Personas de ${MAX_USERS}`, value: overview.people.length, href: "/creacion/personas" },
          {
            label: "Votos emitidos",
            value: overview.categories.reduce((n, c) => n + c.voteCount, 0),
            href: "/votar",
          },
        ].map((x) => (
          <Link
            key={x.label}
            href={x.href}
            className="stat-tile group flex flex-col-reverse justify-end rounded-md bg-surface px-5 py-4 transition-colors duration-150 hover:bg-surface-deep"
          >
            <span className="mt-1 block text-[13px] font-bold tracking-[0.06em] text-fg-mute uppercase group-hover:text-fg">
              {x.label}
            </span>
            <span className="block font-serif text-[40px] leading-none text-primary tabular">{x.value}</span>
          </Link>
        ))}
      </div>

      <ol aria-label="Fases de la edición" className="grid gap-3 lg:grid-cols-5 lg:gap-0">
        {phases.map((p, i) => {
          const now = i === current;
          const past = i < current || (p.done && !now);
          return (
            <li
              key={p.title}
              aria-current={now ? "step" : undefined}
              className={`relative flex gap-5 rounded-md p-5 lg:flex-col lg:gap-3 lg:rounded-none lg:border-t-4 lg:px-5 lg:pt-6 lg:pb-7 ${
                now
                  ? "bg-surface-deep shadow-glow-primary lg:rounded-b-md lg:border-primary"
                  : past
                    ? "lg:border-primary/50"
                    : "lg:border-slate"
              }`}
            >
              <span
                aria-hidden
                className={`w-10 shrink-0 font-serif text-[48px] leading-none tabular lg:w-auto lg:text-[64px] ${
                  now ? "text-primary" : past ? "text-primary/50" : "text-fg-faint"
                }`}
              >
                {i + 1}
              </span>
              <div className="min-w-0">
                <h2 className="flex items-center gap-2 text-[20px] leading-tight font-extrabold text-fg uppercase">
                  {p.title}
                  {p.done && !now && <Check size={18} strokeWidth={3} className="text-primary" aria-label="(hecho)" />}
                </h2>
                <p className="mt-1.5 text-[15px] leading-snug text-fg-mute">{p.status}</p>
                <Link
                  href={p.href}
                  className={
                    now
                      ? "btn btn-primary btn-sm mt-4"
                      : "mt-3 inline-flex items-center gap-1 text-[15px] font-bold text-primary hover:underline hover:underline-offset-4"
                  }
                >
                  {p.action}
                  {!now && <ChevronRight size={16} aria-hidden />}
                </Link>
              </div>
            </li>
          );
        })}
      </ol>

      <section aria-labelledby="pendiente" className="mt-14 max-w-[760px]">
        <h2 id="pendiente" className="text-[24px] leading-none font-extrabold uppercase">
          Pendiente
        </h2>
        {attention.length === 0 ? (
          <p className="mt-4 text-[16px] text-fg-mute">Nada pendiente. Todo en orden.</p>
        ) : (
          <ul className="mt-4 divide-y divide-slate overflow-hidden rounded-md bg-surface">
            {attention.map((a) => (
              <li key={a.text}>
                <Link
                  href={a.href}
                  className="group flex items-center justify-between gap-4 px-5 py-4 text-[16px] text-fg transition-colors duration-150 hover:bg-surface-deep"
                >
                  {a.text}
                  <ChevronRight
                    size={18}
                    className="shrink-0 text-primary transition-transform duration-150 group-hover:translate-x-0.5"
                    aria-hidden
                  />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
