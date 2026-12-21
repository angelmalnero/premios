"use client";

import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CircleAlert,
  Image as ImageIcon,
  Images,
  Plus,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { saveCategory } from "@/app/actions/admin";
import { AlbumPicker, type PickedPhoto } from "@/components/album-picker";
import { SubBand } from "@/components/sub-band";
import { AWARD_TIERS, type AwardTier, TIER_INFO } from "@/lib/tiers";
import { type AlbumPerson, imageUrl, type NomineeView, type RevealStyle } from "@/lib/types";
import { ImageInput } from "./image-input";

type NomineeDraft = {
  key: string;
  id?: string;
  name: string;
  achievement: string;
  imageId: string | null;
  /** Nominado que es una foto del álbum (para «Foto del año»). */
  photoId: string | null;
  /** Alguien del grupo (para el salón de la fama); null si es de fuera. */
  userId: string | null;
  isNew?: boolean;
};

type Initial = {
  id: string;
  title: string;
  description: string;
  thumbnailId: string | null;
  presenter: string;
  revealStyle: RevealStyle;
  tier: string;
  hideVotes: boolean;
  notes: string;
  liveVote: boolean;
  backgroundPhotoId: string | null;
  backgroundThumb: string | null;
  nominees: NomineeView[];
};

const REVEAL_STYLES: { value: RevealStyle; label: string; hint: string }[] = [
  {
    value: "eliminate",
    label: "Uno a uno",
    hint: "Se van apagando los menos votados hasta que queda el ganador.",
  },
  {
    value: "podium",
    label: "Podio",
    hint: "Fuera los demás de golpe; luego tercero, segundo y ganador.",
  },
  { value: "direct", label: "Directo", hint: "Un redoble y sale el ganador, sin rodeos." },
];

type Picker = { kind: "background" } | { kind: "nominee"; key: string } | { kind: "many" };

const blank = (key: string, isNew = false): NomineeDraft => ({
  key,
  name: "",
  achievement: "",
  imageId: null,
  photoId: null,
  userId: null,
  isNew,
});

export function CategoryEditor({
  initial,
  voteCount = 0,
  people,
}: {
  initial?: Initial;
  voteCount?: number;
  /** La gente del grupo, para decir quién es cada nominado. */
  people: AlbumPerson[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [thumbnailId, setThumbnailId] = useState(initial?.thumbnailId ?? null);
  const [presenter, setPresenter] = useState(initial?.presenter ?? "");
  const [revealStyle, setRevealStyle] = useState<RevealStyle>(initial?.revealStyle ?? "eliminate");
  const [hideVotes, setHideVotes] = useState(initial?.hideVotes ?? false);
  const [tier, setTier] = useState<AwardTier>((initial?.tier as AwardTier | undefined) ?? "other");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [liveVote, setLiveVote] = useState(initial?.liveVote ?? false);
  const [background, setBackground] = useState<{ id: string; url: string } | null>(
    initial?.backgroundPhotoId && initial.backgroundThumb
      ? { id: initial.backgroundPhotoId, url: initial.backgroundThumb }
      : null,
  );
  const [picker, setPicker] = useState<Picker | null>(null);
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

  function pickPhotos(picked: PickedPhoto[]) {
    if (!picker) return;
    if (picker.kind === "background") {
      setBackground({ id: picked[0].id, url: imageUrl(picked[0].thumbId) });
    } else if (picker.kind === "nominee") {
      update(picker.key, { photoId: picked[0].id, imageId: picked[0].thumbId });
    } else {
      setNominees((list) => {
        // Sustituye las filas vacías del principio antes de añadir más.
        const empty = list.filter((n) => !n.id && !n.name && !n.imageId && !n.photoId);
        const kept = list.filter((n) => !empty.includes(n));
        const start = kept.length;
        const added = picked.map((p, i) => ({
          ...blank(`photo-${p.id}`, true),
          name: `Foto ${start + i + 1}`,
          imageId: p.thumbId,
          photoId: p.id,
        }));
        return [...kept, ...added];
      });
    }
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
        presenter,
        revealStyle,
        tier,
        hideVotes,
        notes,
        liveVote,
        backgroundPhotoId: background?.id ?? null,
        nominees: nominees.map((n) => ({
          id: n.id,
          name: n.name,
          achievement: n.achievement,
          imageId: n.photoId ? null : n.imageId,
          photoId: n.photoId,
          userId: n.userId,
        })),
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(initial ? "Categoría guardada" : "Categoría creada");
      router.push("/creacion/categorias");
    });
  }

  return (
    <form onSubmit={save}>
      <SubBand
        left={
          <Link href="/creacion/categorias" className="inline-flex items-center gap-2 hover:underline hover:underline-offset-4">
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

      <section className="mt-10 grid gap-8 sm:grid-cols-[200px_1fr] lg:grid-cols-[240px_1fr] lg:gap-10">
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
        <div className="max-w-[720px] space-y-6">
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
          <fieldset>
            <legend className="label">Tipo de premio</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {AWARD_TIERS.map((value) => (
                <label
                  key={value}
                  className={`flex cursor-pointer items-start gap-3 rounded-md border-2 p-3 transition-colors duration-150 ${
                    tier === value ? "border-primary bg-surface-deep" : "border-slate hover:border-teal"
                  }`}
                >
                  <input
                    type="radio"
                    name="tier"
                    value={value}
                    checked={tier === value}
                    onChange={() => setTier(value)}
                    className="mt-1 accent-(--color-primary)"
                  />
                  <span>
                    <span className="block font-bold text-fg">{TIER_INFO[value].name}</span>
                    <span className="block text-[14px] leading-snug text-fg-mute">{TIER_INFO[value].hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </section>

      <section className="mt-12" aria-labelledby="en-la-gala">
        <h2 id="en-la-gala" className="text-[32px] leading-none font-extrabold uppercase">
          En la gala
        </h2>
        <div className="mt-5 grid gap-8 rounded-md bg-surface p-5 sm:p-8 lg:grid-cols-2 lg:gap-10">
          <div className="space-y-6">
            <div>
              <label htmlFor="category-presenter" className="label">
                Entrega el premio
              </label>
              <input
                id="category-presenter"
                className="field"
                value={presenter}
                onChange={(e) => setPresenter(e.target.value)}
                placeholder="Quién lo presenta (opcional)"
                maxLength={80}
              />
            </div>

            <fieldset>
              <legend className="label">Cómo se destapa el ganador</legend>
              <div className="grid gap-2">
                {REVEAL_STYLES.map((style) => (
                  <label
                    key={style.value}
                    className={`flex cursor-pointer items-start gap-3 rounded-md border-2 p-3 transition-colors duration-150 ${
                      revealStyle === style.value ? "border-primary bg-surface-deep" : "border-slate"
                    }`}
                  >
                    <input
                      type="radio"
                      name="reveal-style"
                      value={style.value}
                      checked={revealStyle === style.value}
                      onChange={() => setRevealStyle(style.value)}
                      className="mt-1 accent-(--color-primary)"
                    />
                    <span>
                      <span className="block font-bold text-fg">{style.label}</span>
                      <span className="block text-[14px] text-fg-mute">{style.hint}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <label className="flex items-start gap-3 text-[15px] text-fg">
              <input
                type="checkbox"
                className="mt-1 size-4 accent-(--color-primary)"
                checked={hideVotes}
                onChange={(e) => setHideVotes(e.target.checked)}
              />
              <span>
                <span className="block font-bold">Ocultar los votos</span>
                <span className="block text-[14px] text-fg-mute">
                  Solo se dice quién gana: sin recuento ni diapositiva de votos.
                </span>
              </span>
            </label>

            <label className="flex items-start gap-3 text-[15px] text-fg">
              <input
                type="checkbox"
                className="mt-1 size-4 accent-(--color-primary)"
                checked={liveVote}
                onChange={(e) => {
                  const on = e.target.checked;
                  if (
                    on &&
                    !initial?.liveVote &&
                    voteCount > 0 &&
                    !window.confirm(
                      `Ya tiene ${voteCount} ${voteCount === 1 ? "voto" : "votos"}. Al guardarla como votación en directo se borrarán. ¿Seguir?`,
                    )
                  ) {
                    return;
                  }
                  setLiveVote(on);
                }}
              />
              <span>
                <span className="block font-bold">Votación sorpresa en directo</span>
                <span className="block text-[14px] text-fg-mute">
                  No sale en Votar. Se vota con el móvil en mitad de la gala,
                  cuando llegues a ella, y no entra en la porra.
                </span>
              </span>
            </label>
          </div>

          <div className="space-y-6">
            <div>
              <span className="label">Foto de fondo</span>
              <div className="flex items-start gap-4">
                <span className="award-media relative block size-28 shrink-0 overflow-hidden rounded-sm bg-bg">
                  {background ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={background.url} alt="" className="size-full object-cover" />
                  ) : (
                    <span className="grid size-full place-items-center text-fg-mute">
                      <ImageIcon size={26} aria-hidden />
                    </span>
                  )}
                </span>
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setPicker({ kind: "background" })}
                  >
                    {background ? "Cambiar foto" : "Elegir del álbum"}
                  </button>
                  {background && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setBackground(null)}
                    >
                      Quitar
                    </button>
                  )}
                </div>
              </div>
              <p className="mt-1.5 text-[14px] text-fg-mute">
                Sale oscurecida detrás del título y del ganador.
              </p>
            </div>

            <div>
              <label htmlFor="category-notes" className="label">
                Notas para presentar
              </label>
              <textarea
                id="category-notes"
                className="field"
                rows={5}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Chistes, anécdotas, a quién dar paso… Solo las ves tú en el mando."
                maxLength={2000}
              />
            </div>
          </div>
        </div>
      </section>

      <section className="mt-12" aria-labelledby="nominados">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="nominados" className="text-[32px] leading-none font-extrabold uppercase">
            Nominados{" "}
            <span className="font-serif font-normal text-primary">{nominees.length}</span>
          </h2>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setPicker({ kind: "many" })}
          >
            <Images size={16} aria-hidden />
            Nominar fotos del álbum
          </button>
        </div>
        <p className="mt-2 max-w-[62ch] text-[15px] text-fg-mute">
          Para una categoría como «Foto del año», nomina fotos del álbum: cada
          foto es un nominado.
        </p>

        <ol className="mt-5 space-y-4">
          {nominees.map((n, i) => (
            <li
              key={n.key}
              data-new={n.isNew || undefined}
              className="nominee-row grid grid-cols-[88px_1fr] gap-4 rounded-md bg-surface p-4 sm:grid-cols-[140px_1fr_auto] sm:gap-6 sm:p-6"
            >
              <div>
                <ImageInput
                  value={n.imageId}
                  onChange={(imageId) => update(n.key, { imageId, photoId: null })}
                  label="Foto"
                  shape="square"
                />
                <button
                  type="button"
                  className="mt-1.5 w-full text-center text-[13px] font-bold text-primary underline underline-offset-4"
                  onClick={() => setPicker({ kind: "nominee", key: n.key })}
                >
                  {n.photoId ? "Del álbum · cambiar" : "Elegir del álbum"}
                </button>
              </div>
              <div className="min-w-0 space-y-4">
                <div className={n.photoId ? "" : "grid gap-3 sm:grid-cols-2"}>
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
                  {!n.photoId && people.length > 0 && (
                    <div>
                      <label htmlFor={`nominee-person-${n.key}`} className="label">
                        Quién es
                      </label>
                      <select
                        id={`nominee-person-${n.key}`}
                        className="field"
                        value={n.userId ?? ""}
                        onChange={(e) => {
                          const userId = e.target.value || null;
                          const person = people.find((p) => p.id === userId);
                          update(n.key, {
                            userId,
                            ...(person && !n.name.trim() ? { name: person.displayName } : {}),
                          });
                        }}
                      >
                        <option value="">Alguien de fuera (sin cuenta)</option>
                        {people.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.displayName}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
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
      {picker && (
        <AlbumPicker
          title={
            picker.kind === "background"
              ? "Foto de fondo"
              : picker.kind === "many"
                ? "Nominar fotos"
                : "Foto del nominado"
          }
          multiple={picker.kind === "many"}
          exclude={
            picker.kind === "many"
              ? nominees.map((n) => n.photoId).filter((id): id is string => Boolean(id))
              : []
          }
          person={picker.kind === "nominee" ? (nominees.find((n) => n.key === picker.key)?.userId ?? null) : null}
          onPick={pickPhotos}
          onClose={() => setPicker(null)}
        />
      )}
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
            <Link href="/creacion/categorias" className="btn btn-ghost btn-lg">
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
