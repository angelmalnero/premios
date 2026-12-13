"use client";

import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CircleAlert,
  Plus,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { saveCategory } from "@/app/actions/admin";
import { SubBand } from "@/components/sub-band";
import type { NomineeView } from "@/lib/types";
import { ImageInput } from "./image-input";

type NomineeDraft = {
  key: string;
  id?: string;
  name: string;
  achievement: string;
  imageId: string | null;
  isNew?: boolean;
};

type Initial = {
  id: string;
  title: string;
  description: string;
  thumbnailId: string | null;
  nominees: NomineeView[];
};

const blank = (key: string, isNew = false): NomineeDraft => ({
  key,
  name: "",
  achievement: "",
  imageId: null,
  isNew,
});

export function CategoryEditor({
  initial,
  voteCount = 0,
}: {
  initial?: Initial;
  voteCount?: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [thumbnailId, setThumbnailId] = useState(initial?.thumbnailId ?? null);
  const [nominees, setNominees] = useState<NomineeDraft[]>(() =>
    initial
      ? initial.nominees.map((n) => ({ key: n.id, ...n }))
      : [blank("new-0"), blank("new-1")],
  );
  const focusKey = useRef<string | null>(null);

  useEffect(() => {
    if (!focusKey.current) return;
    document.getElementById(`nominee-name-${focusKey.current}`)?.focus();
    focusKey.current = null;
  }, [nominees]);

  function update(key: string, patch: Partial<NomineeDraft>) {
    setNominees((list) =>
      list.map((n) => (n.key === key ? { ...n, ...patch } : n)),
    );
  }

  function add() {
    const draft = blank(`new-${Date.now()}-${Math.random()}`, true);
    focusKey.current = draft.key;
    setNominees((list) => [...list, draft]);
  }

  function remove(nominee: NomineeDraft) {
    if (
      nominee.id &&
      voteCount > 0 &&
      !window.confirm(
        `¿Quitar a ${nominee.name || "este nominado"}? Al guardar se borrarán los votos que tenga.`,
      )
    ) {
      return;
    }
    setNominees((list) => list.filter((n) => n.key !== nominee.key));
  }

  function move(index: number, direction: -1 | 1) {
    setNominees((list) => {
      const next = [...list];
      const target = index + direction;
      if (target < 0 || target >= next.length) return list;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  function save(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await saveCategory({
        id: initial?.id,
        title,
        description,
        thumbnailId,
        nominees: nominees.map((n) => ({
          id: n.id,
          name: n.name,
          achievement: n.achievement,
          imageId: n.imageId,
        })),
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(initial ? "Categoría guardada" : "Categoría creada");
      router.push("/creacion");
    });
  }

  return (
    <form onSubmit={save}>
      <SubBand
        left={
          <Link href="/creacion" className="inline-flex items-center gap-2 hover:underline hover:underline-offset-4">
            <ArrowLeft size={18} strokeWidth={2.5} aria-hidden />
            Salir sin guardar
          </Link>
        }
        right={<span>{nominees.length} {nominees.length === 1 ? "nominado" : "nominados"}</span>}
      />
      <div className="mx-auto max-w-[1100px] px-4 sm:px-6">
      <h1 className="title-serif mt-12 text-[clamp(40px,6vw,64.5px)] leading-[1.05] md:mt-16">
        {initial ? "Editar categoría" : "Nueva categoría"}
      </h1>
      {voteCount > 0 && (
        <p className="mt-4 max-w-[62ch] text-[18px] text-fg-mute">
          Ya tiene {voteCount} {voteCount === 1 ? "voto" : "votos"}. Puedes
          cambiar textos y fotos sin perderlos; si quitas a un nominado, se
          borran los votos que tenía.
        </p>
      )}

      <section className="mt-8 grid gap-6 sm:grid-cols-[200px_1fr] lg:grid-cols-[240px_1fr]">
        <div>
          <span className="label">Miniatura</span>
          <div className="max-w-[240px]">
            <ImageInput
              value={thumbnailId}
              onChange={setThumbnailId}
              label="Subir miniatura"
            />
          </div>
          <p className="mt-1.5 text-[14px] text-fg-mute">
            La portada de la card en la zona de votación.
          </p>
        </div>
        <div className="space-y-4">
          <div>
            <label htmlFor="category-title" className="label">
              Título
            </label>
            <input
              id="category-title"
              className="field text-[20px] font-bold"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Mejor momento del año"
              maxLength={100}
              required
            />
          </div>
          <div>
            <label htmlFor="category-description" className="label">
              Descripción
            </label>
            <textarea
              id="category-description"
              className="field"
              rows={5}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Qué premia esta categoría"
              maxLength={1000}
            />
          </div>
        </div>
      </section>

      <section className="mt-12" aria-labelledby="nominados">
        <h2 id="nominados" className="text-[32px] leading-none font-extrabold uppercase">
          Nominados{" "}
          <span className="font-serif font-normal text-primary">{nominees.length}</span>
        </h2>

        <ol className="mt-4 space-y-3">
          {nominees.map((n, i) => (
            <li
              key={n.key}
              data-new={n.isNew || undefined}
              className="nominee-row grid grid-cols-[88px_1fr] gap-4 rounded-md bg-surface p-3 sm:grid-cols-[140px_1fr_auto] sm:p-5"
            >
              <ImageInput
                value={n.imageId}
                onChange={(imageId) => update(n.key, { imageId })}
                label="Foto"
                shape="square"
              />
              <div className="min-w-0 space-y-3">
                <div>
                  <label htmlFor={`nominee-name-${n.key}`} className="label">
                    Nombre
                  </label>
                  <input
                    id={`nominee-name-${n.key}`}
                    className="field"
                    value={n.name}
                    onChange={(e) => update(n.key, { name: e.target.value })}
                    maxLength={80}
                    required
                  />
                </div>
                <div>
                  <label htmlFor={`nominee-did-${n.key}`} className="label">
                    Qué hizo
                  </label>
                  <textarea
                    id={`nominee-did-${n.key}`}
                    className="field"
                    rows={2}
                    value={n.achievement}
                    onChange={(e) =>
                      update(n.key, { achievement: e.target.value })
                    }
                    placeholder="Por qué está nominado"
                    maxLength={500}
                  />
                </div>
              </div>
              <div className="col-span-2 flex justify-end gap-1 sm:col-span-1 sm:flex-col sm:justify-start">
                <button
                  type="button"
                  className="btn btn-outline btn-icon"
                  onClick={() => move(i, -1)}
                  disabled={i === 0}
                  aria-label={`Subir a ${n.name || "este nominado"}`}
                  title="Subir"
                >
                  <ArrowUp size={18} aria-hidden />
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-icon"
                  onClick={() => move(i, 1)}
                  disabled={i === nominees.length - 1}
                  aria-label={`Bajar a ${n.name || "este nominado"}`}
                  title="Bajar"
                >
                  <ArrowDown size={18} aria-hidden />
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-icon text-error"
                  onClick={() => remove(n)}
                  aria-label={`Quitar a ${n.name || "este nominado"}`}
                  title="Quitar"
                >
                  <Trash2 size={18} aria-hidden />
                </button>
              </div>
            </li>
          ))}
        </ol>

        <button
          type="button"
          onClick={add}
          className="btn btn-secondary btn-lg mt-4 w-full"
        >
          <Plus size={18} strokeWidth={2.5} aria-hidden />
          Añadir nominado
        </button>
      </section>

      </div>
      <div className="sticky bottom-0 z-30 mt-12 border-t-2 border-primary bg-elevated px-4 py-3 backdrop-blur-[30px] sm:px-6">
        <div className="mx-auto max-w-[1100px]">
        <div className="flex items-center justify-between gap-3">
          <p
            role={error ? "alert" : undefined}
            className="flex min-w-0 items-center gap-2 text-[14px] font-semibold text-error"
          >
            {error && (
              <>
                <CircleAlert size={18} className="shrink-0" aria-hidden />
                {error}
              </>
            )}
          </p>
          <div className="flex shrink-0 gap-2">
            <Link href="/creacion" className="btn btn-ghost btn-lg">
              Cancelar
            </Link>
            <button
              type="submit"
              className="btn btn-primary btn-lg"
              disabled={pending}
            >
              {pending
                ? "Guardando…"
                : initial
                  ? "Guardar cambios"
                  : "Crear categoría"}
            </button>
          </div>
        </div>
        </div>
      </div>
    </form>
  );
}
