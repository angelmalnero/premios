"use client";

import { Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { createProposal, deleteMyProposal } from "@/app/actions/proposals";

type Mine = {
  id: string;
  kind: "nominee" | "category";
  title: string;
  reason: string;
  status: "pending" | "accepted" | "rejected";
  categoryTitle: string | null;
};

const STATUS: Record<Mine["status"], { label: string; className: string }> = {
  pending: { label: "Esperando", className: "bg-surface-deep text-fg" },
  accepted: { label: "Aceptada", className: "bg-primary text-on-primary" },
  rejected: { label: "Descartada", className: "bg-surface-deep text-teal" },
};

export function ProposalForm({
  open,
  categories,
  mine,
}: {
  open: boolean;
  categories: { id: string; title: string }[];
  mine: Mine[];
}) {
  const [pending, startTransition] = useTransition();
  const [kind, setKind] = useState<"nominee" | "category">(categories.length ? "nominee" : "category");
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [reason, setReason] = useState("");

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await createProposal({
        kind,
        categoryId: kind === "nominee" ? categoryId || null : null,
        title,
        reason,
      });
      if (result.ok) {
        toast.success("Propuesta enviada al admin");
        setTitle("");
        setReason("");
      } else toast.error(result.error);
    });
  }

  function remove(p: Mine) {
    startTransition(async () => {
      const result = await deleteMyProposal(p.id);
      if (result.ok) toast.success("Propuesta retirada");
      else toast.error(result.error);
    });
  }

  return (
    <>
      {open ? (
        <form onSubmit={submit} className="mt-10 space-y-5 rounded-md bg-surface p-5 sm:p-7">
          <fieldset>
            <legend className="label">Qué propones</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {(
                [
                  ["nominee", "Un nominado", "Alguien que debería estar en una categoría."],
                  ["category", "Una categoría nueva", "Un premio que todavía no existe."],
                ] as const
              ).map(([value, label, hint]) => (
                <label
                  key={value}
                  className={`flex cursor-pointer items-start gap-3 rounded-md border-2 p-3 transition-colors duration-150 ${
                    kind === value ? "border-primary bg-surface-deep" : "border-slate"
                  } ${value === "nominee" && !categories.length ? "pointer-events-none opacity-50" : ""}`}
                >
                  <input
                    type="radio"
                    name="proposal-kind"
                    value={value}
                    checked={kind === value}
                    onChange={() => setKind(value)}
                    disabled={value === "nominee" && !categories.length}
                    className="mt-1 accent-(--color-primary)"
                  />
                  <span>
                    <span className="block font-bold text-fg">{label}</span>
                    <span className="block text-[14px] text-fg-mute">{hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          {kind === "nominee" && (
            <div>
              <label htmlFor="proposal-category" className="label">
                Categoría
              </label>
              <select
                id="proposal-category"
                className="field"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                required
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label htmlFor="proposal-title" className="label">
              {kind === "nominee" ? "A quién nominas" : "Nombre del premio"}
            </label>
            <input
              id="proposal-title"
              className="field"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={80}
              placeholder={kind === "nominee" ? "Nombre" : "El más pesado del grupo"}
              required
            />
          </div>
          <div>
            <label htmlFor="proposal-reason" className="label">
              {kind === "nominee" ? "Qué hizo" : "Qué premia"}
            </label>
            <textarea
              id="proposal-reason"
              className="field"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={300}
              placeholder="Opcional"
            />
          </div>
          <button type="submit" className="btn btn-primary btn-lg" disabled={pending}>
            {pending ? "Enviando…" : "Enviar propuesta"}
          </button>
        </form>
      ) : (
        <p className="mt-10 rounded-md bg-surface p-6 text-[17px] text-fg-mute">
          Las propuestas están cerradas ahora mismo.
        </p>
      )}

      {mine.length > 0 && (
        <section className="mt-12" aria-labelledby="mis-propuestas">
          <h2 id="mis-propuestas" className="text-[28px] leading-none font-extrabold uppercase">
            Tus propuestas
          </h2>
          <ul className="mt-4 divide-y divide-slate rounded-md bg-surface px-5">
            {mine.map((p) => (
              <li key={p.id} className="flex items-start gap-3 py-4">
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-extrabold tracking-[0.06em] text-primary uppercase">
                    {p.kind === "category" ? "Categoría nueva" : `Nominado en ${p.categoryTitle ?? "—"}`}
                  </p>
                  <p className="mt-1 text-[17px] font-bold text-fg">{p.title}</p>
                  {p.reason && <p className="mt-1 text-[15px] text-fg-mute">{p.reason}</p>}
                </div>
                <span className={`chip shrink-0 ${STATUS[p.status].className}`}>{STATUS[p.status].label}</span>
                {p.status === "pending" && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon shrink-0"
                    onClick={() => remove(p)}
                    disabled={pending}
                    aria-label={`Retirar la propuesta «${p.title}»`}
                    title="Retirar"
                  >
                    <Trash2 size={17} aria-hidden />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
