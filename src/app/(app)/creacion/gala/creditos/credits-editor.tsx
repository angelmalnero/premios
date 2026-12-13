"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { saveCredits } from "@/app/actions/admin";
import { ImageInput } from "../../categorias/image-input";
import {
  AUTO_CREDITS,
  type AutoCredit,
  CREDIT_KINDS,
  CREDIT_PLACES,
  type CreditBlockKind,
  type CreditLogo,
  type CreditPlace,
  type CreditsConfig,
} from "@/lib/credits";

/** Un bloque mientras se edita: las líneas como texto, para poder dejar huecos al escribir. */
type Draft = {
  id: string;
  kind: CreditBlockKind;
  role: string;
  text: string;
  place: CreditPlace;
  logos: CreditLogo[];
};

const linesOf = (text: string) => text.split("\n").map((l) => l.trim()).filter(Boolean);

const DEFAULT_PLACE: Record<CreditBlockKind, CreditPlace> = { lines: "end", sponsors: "middle", joke: "after" };

export function CreditsEditor({ initial }: { initial: CreditsConfig }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [thanks, setThanks] = useState(initial.thanks);
  const [thanksSub, setThanksSub] = useState(initial.thanksSub);
  const [hidden, setHidden] = useState<AutoCredit[]>(initial.hidden);
  const [blocks, setBlocks] = useState<Draft[]>(() =>
    initial.blocks.map((b) => ({
      id: b.id,
      kind: b.kind,
      role: b.role,
      text: b.lines.join("\n"),
      place: b.place,
      logos: b.logos ?? (b.kind === "sponsors" ? b.lines.map((name) => ({ name, imageId: null })) : []),
    })),
  );
  const [dirty, setDirty] = useState(false);

  function touch<T>(set: (v: T) => void) {
    return (v: T) => {
      set(v);
      setDirty(true);
    };
  }
  const update = (id: string, patch: Partial<Draft>) =>
    touch(setBlocks)(blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)));

  function add(kind: CreditBlockKind) {
    const k = CREDIT_KINDS[kind];
    touch(setBlocks)([
      ...blocks,
      {
        id: crypto.randomUUID(),
        kind,
        role: k.role,
        text: k.example,
        place: DEFAULT_PLACE[kind],
        logos: kind === "sponsors" ? linesOf(k.example).map((name) => ({ name, imageId: null })) : [],
      },
    ]);
  }

  /** Al cambiar de tipo se conserva lo escrito: líneas ↔ patrocinadores. */
  function setKind(b: Draft, kind: CreditBlockKind) {
    if (kind === "sponsors" && b.logos.length === 0) {
      update(b.id, { kind, logos: linesOf(b.text).map((name) => ({ name, imageId: null })) });
    } else if (b.kind === "sponsors" && kind !== "sponsors") {
      update(b.id, { kind, text: b.logos.map((l) => l.name).join("\n") });
    } else {
      update(b.id, { kind });
    }
  }

  function setLogo(b: Draft, i: number, patch: Partial<CreditLogo>) {
    update(b.id, { logos: b.logos.map((l, k) => (k === i ? { ...l, ...patch } : l)) });
  }

  function move(i: number, by: -1 | 1) {
    const next = [...blocks];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    touch(setBlocks)(next);
  }

  function save(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await saveCredits({
        thanks,
        thanksSub,
        hidden,
        blocks: blocks.map((b) =>
          b.kind === "sponsors"
            ? { id: b.id, kind: b.kind, role: b.role, place: b.place, lines: b.logos.map((l) => l.name), logos: b.logos }
            : { id: b.id, kind: b.kind, role: b.role, place: b.place, lines: b.text.split("\n") },
        ),
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Créditos guardados");
      setDirty(false);
      router.refresh();
    });
  }

  return (
    <form onSubmit={save} className="mx-auto max-w-[900px] px-4 pb-32 sm:px-6">
      <h1 className="title-serif mt-12 text-[clamp(40px,6vw,64.5px)] leading-[1.05] md:mt-16">Créditos finales</h1>
      <p className="mt-4 max-w-[62ch] text-[18px] text-fg-mute">
        Salen al final de la gala, subiendo como en el cine. Mete lo que quieras: patrocinadores de mentira, el
        equipo técnico, avisos legales absurdos o una escena post-créditos para quien no se haya levantado.
      </p>

      <section aria-labelledby="tus-bloques" className="mt-12">
        <h2 id="tus-bloques" className="text-[24px] leading-none font-extrabold uppercase">
          Tus bloques
        </h2>
        {blocks.length === 0 && (
          <p className="mt-3 text-[16px] text-fg-mute">Todavía ninguno. Elige qué añadir:</p>
        )}
        <ol className="mt-4 space-y-4">
          {blocks.map((b, i) => (
            <li key={b.id} className="rounded-md bg-surface p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <fieldset className="flex flex-wrap gap-1.5">
                  <legend className="sr-only">Tipo de bloque</legend>
                  {(Object.keys(CREDIT_KINDS) as CreditBlockKind[]).map((kind) => (
                    <label
                      key={kind}
                      className={`chip cursor-pointer px-3 ${
                        b.kind === kind ? "bg-primary text-on-primary" : "bg-surface-deep text-fg"
                      }`}
                    >
                      <input
                        type="radio"
                        className="sr-only"
                        name={`kind-${b.id}`}
                        checked={b.kind === kind}
                        onChange={() => setKind(b, kind)}
                      />
                      {CREDIT_KINDS[kind].label}
                    </label>
                  ))}
                </fieldset>
                <div className="flex gap-1">
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    disabled={i === 0}
                    onClick={() => move(i, -1)}
                    aria-label="Subir el bloque"
                  >
                    <ArrowUp size={18} aria-hidden />
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    disabled={i === blocks.length - 1}
                    onClick={() => move(i, 1)}
                    aria-label="Bajar el bloque"
                  >
                    <ArrowDown size={18} aria-hidden />
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon text-error"
                    onClick={() => touch(setBlocks)(blocks.filter((x) => x.id !== b.id))}
                    aria-label="Quitar el bloque"
                  >
                    <Trash2 size={18} aria-hidden />
                  </button>
                </div>
              </div>
              <p className="mt-2 text-[14px] text-fg-mute">{CREDIT_KINDS[b.kind].hint}</p>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor={`role-${b.id}`} className="label">
                    Título pequeño de encima {b.kind === "joke" && "(puede ir vacío)"}
                  </label>
                  <input
                    id={`role-${b.id}`}
                    className="field"
                    maxLength={60}
                    value={b.role}
                    onChange={(e) => update(b.id, { role: e.target.value })}
                    placeholder={CREDIT_KINDS[b.kind].role || "Sin título"}
                  />
                </div>
                <div>
                  <label htmlFor={`place-${b.id}`} className="label">
                    Dónde sale
                  </label>
                  <select
                    id={`place-${b.id}`}
                    className="field"
                    value={b.place}
                    onChange={(e) => update(b.id, { place: e.target.value as CreditPlace })}
                  >
                    {(Object.keys(CREDIT_PLACES) as CreditPlace[]).map((p) => (
                      <option key={p} value={p}>
                        {CREDIT_PLACES[p]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {b.kind === "sponsors" ? (
                <fieldset className="mt-4">
                  <legend className="label">Patrocinadores</legend>
                  <ul className="grid gap-3 sm:grid-cols-2">
                    {b.logos.map((logo, i) => (
                      <li key={i} className="flex items-start gap-3 rounded-md bg-surface-deep p-3">
                        <div className="w-24 shrink-0">
                          <ImageInput
                            value={logo.imageId}
                            onChange={(imageId) => setLogo(b, i, { imageId })}
                            label="Foto o logo"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <label htmlFor={`logo-${b.id}-${i}`} className="sr-only">
                            Nombre del patrocinador {i + 1}
                          </label>
                          <input
                            id={`logo-${b.id}-${i}`}
                            className="field"
                            maxLength={60}
                            required
                            value={logo.name}
                            onChange={(e) => setLogo(b, i, { name: e.target.value })}
                            placeholder="Bar Manolo"
                          />
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm mt-2 text-error"
                            onClick={() => update(b.id, { logos: b.logos.filter((_, k) => k !== i) })}
                          >
                            <Trash2 size={15} aria-hidden />
                            Quitar
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm mt-3"
                    disabled={b.logos.length >= 24}
                    onClick={() => update(b.id, { logos: [...b.logos, { name: "", imageId: null }] })}
                  >
                    <Plus size={15} aria-hidden />
                    Añadir patrocinador
                  </button>
                </fieldset>
              ) : (
                <div className="mt-4">
                  <label htmlFor={`lines-${b.id}`} className="label">
                    Texto (una línea por renglón)
                  </label>
                  <textarea
                    id={`lines-${b.id}`}
                    className="field"
                    rows={Math.min(10, Math.max(3, b.text.split("\n").length + 1))}
                    value={b.text}
                    onChange={(e) => update(b.id, { text: e.target.value })}
                    placeholder={CREDIT_KINDS[b.kind].example}
                  />
                </div>
              )}
            </li>
          ))}
        </ol>
        <div className="mt-4 flex flex-wrap gap-2">
          {(Object.keys(CREDIT_KINDS) as CreditBlockKind[]).map((kind) => (
            <button key={kind} type="button" className="btn btn-outline" onClick={() => add(kind)} disabled={blocks.length >= 20}>
              <Plus size={16} aria-hidden />
              {CREDIT_KINDS[kind].label}
            </button>
          ))}
        </div>
      </section>

      <section aria-labelledby="automaticos" className="mt-14">
        <h2 id="automaticos" className="text-[24px] leading-none font-extrabold uppercase">
          Lo que sale solo
        </h2>
        <p className="mt-2 max-w-[62ch] text-[16px] text-fg-mute">
          Se rellena con lo que pase en la gala. Si un bloque no tiene datos, no sale. Desmarca los que no quieras.
        </p>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {(Object.keys(AUTO_CREDITS) as AutoCredit[]).map((key) => (
            <li key={key}>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md bg-surface px-4 py-2 text-[16px] text-fg">
                <input
                  type="checkbox"
                  className="size-5 accent-(--color-primary)"
                  checked={!hidden.includes(key)}
                  onChange={(e) =>
                    touch(setHidden)(e.target.checked ? hidden.filter((h) => h !== key) : [...hidden, key])
                  }
                />
                {AUTO_CREDITS[key]}
              </label>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="despedida" className="mt-14">
        <h2 id="despedida" className="text-[24px] leading-none font-extrabold uppercase">
          La despedida
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="thanks" className="label">
              En grande
            </label>
            <input
              id="thanks"
              className="field"
              maxLength={40}
              required
              value={thanks}
              onChange={(e) => touch(setThanks)(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="thanks-sub" className="label">
              Debajo
            </label>
            <input
              id="thanks-sub"
              className="field"
              maxLength={80}
              value={thanksSub}
              onChange={(e) => touch(setThanksSub)(e.target.value)}
              placeholder="por un año más."
            />
          </div>
        </div>
      </section>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate bg-surface/95 backdrop-blur-[20px]">
        <div className="mx-auto flex max-w-[900px] items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <p className="text-[15px] text-fg-mute" role="status">
            {dirty ? "Tienes cambios sin guardar." : "Todo guardado."}
          </p>
          <button type="submit" className="btn btn-primary" disabled={pending || !dirty}>
            {pending ? "Guardando…" : "Guardar créditos"}
          </button>
        </div>
      </div>
    </form>
  );
}
