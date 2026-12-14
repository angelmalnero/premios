"use client";

import {
  Check,
  CheckSquare,
  Download,
  Folder,
  FolderInput,
  Grid2x2,
  Grid3x3,
  Heart,
  ImagePlus,
  Pencil,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { deleteFolder, deletePhoto, movePhotos, renameFolder } from "@/app/actions/album";
import {
  type AlbumFolder,
  type AlbumPerson,
  type AlbumPhoto,
  type AlbumQuota,
  ALBUM_BYTES,
  FOLDER_NAME_MAX,
  formatBytes,
  imageUrl,
  MAX_PHOTOS,
  MAX_PHOTOS_PER_MONTH,
  PHOTO_REACTIONS,
  type PhotoReaction,
} from "@/lib/types";
import { downloadPhotosZip } from "./download";
import { Chip } from "./chip";
import { NewFolderChip, NewFolderForm } from "./folder-picker";
import { Lightbox } from "./lightbox";
import { UploadDialog } from "./upload-dialog";

type Filter = { kind: "all" } | { kind: "mine" } | { kind: "loose" } | { kind: "folder"; id: string };

type Sort = "new" | "old" | "loved" | "random";
type Shape = "any" | "wide" | "tall";

/** Filtros que se suman a la carpeta elegida. */
type Refine = {
  /** Salen todas estas personas en la misma foto. */
  people: string[];
  uploader: string | null;
  month: string | null;
  reaction: PhotoReaction | null;
  shape: Shape;
  /** Fotos en las que nadie ha marcado quién sale. */
  untagged: boolean;
  sort: Sort;
};

const NO_REFINE: Refine = { people: [], uploader: null, month: null, reaction: null, shape: "any", untagged: false, sort: "new" };

const SORTS: Record<Sort, string> = {
  new: "Más recientes primero",
  old: "Más antiguas primero",
  loved: "Más reacciones primero",
  random: "Al azar",
};

/** Número estable por foto para barajar sin que cambie en cada render. */
function shuffleKey(id: string, seed: number) {
  let h = seed | 0;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 2654435761);
  return (h ^ (h >>> 15)) >>> 0;
}

const monthFormat = new Intl.DateTimeFormat("es-ES", {
  timeZone: "Europe/Madrid",
  month: "long",
  year: "numeric",
});
const monthKey = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Madrid",
  year: "numeric",
  month: "2-digit",
});

const dayFormat = new Intl.DateTimeFormat("es-ES", {
  timeZone: "Europe/Madrid",
  day: "numeric",
  month: "long",
});

function monthLabel(iso: string) {
  const text = monthFormat.format(new Date(iso));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function AlbumView({
  photos,
  folders,
  people,
  me,
  isAdmin,
  quota,
}: {
  photos: AlbumPhoto[];
  folders: AlbumFolder[];
  people: AlbumPerson[];
  me: string;
  isAdmin: boolean;
  quota: AlbumQuota;
}) {
  const [chosen, setChosen] = useState<Filter>({ kind: "all" });
  const [refine, setRefine] = useState<Refine>(NO_REFINE);
  const [seed, setSeed] = useState(1);
  const [showFilters, setShowFilters] = useState(false);
  // Tamaño de las fotos en la cuadrícula.
  const [density, setDensity] = useState<"big" | "normal" | "small">("normal");
  // En el móvil las carpetas van en una fila que se desliza; «Ver todas» las abre en cuadrícula.
  const [allFolders, setAllFolders] = useState(false);
  // Modo elegir: varias fotos a la vez para moverlas, descargarlas o borrarlas.
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  const [busy, startBusy] = useTransition();

  function togglePick(id: string) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  function stopPicking() {
    setPicking(false);
    setPicked(new Set());
  }
  const patch = (p: Partial<Refine>) => setRefine((r) => ({ ...r, ...p }));
  const [openId, setOpenId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [creating, setCreating] = useState(false);
  const full = quota.blocked !== null;
  const usedShare = Math.min(1, quota.usedBytes / ALBUM_BYTES);

  const names = useMemo(
    () => new Map(people.map((p) => [p.id, p.displayName])),
    [people],
  );
  const folderNames = useMemo(
    () => new Map(folders.map((f) => [f.id, f.name])),
    [folders],
  );

  // Si la carpeta elegida se ha borrado, se vuelve a ver todo.
  const filter = useMemo<Filter>(
    () =>
      chosen.kind === "folder" && !folderNames.has(chosen.id) ? { kind: "all" } : chosen,
    [chosen, folderNames],
  );
  const activeFolder =
    filter.kind === "folder" ? folders.find((f) => f.id === filter.id) ?? null : null;

  // Portada de cada carpeta: su foto más reciente (las fotos llegan de la más nueva a la más vieja).
  const covers = useMemo(() => {
    const map = new Map<string, string>();
    for (const photo of photos) if (photo.folderId && !map.has(photo.folderId)) map.set(photo.folderId, photo.thumbId);
    return map;
  }, [photos]);

  const counts = useMemo(() => {
    const byFolder = new Map<string, number>();
    const byPerson = new Map<string, number>();
    let mine = 0;
    let loose = 0;
    let loved = 0;
    let untagged = 0;
    const byUploader = new Map<string, number>();
    const months = new Map<string, string>();
    for (const photo of photos) {
      if (photo.uploaderId === me) mine += 1;
      if (photo.loves > 0) loved += 1;
      if (photo.people.length === 0) untagged += 1;
      if (photo.uploaderId) byUploader.set(photo.uploaderId, (byUploader.get(photo.uploaderId) ?? 0) + 1);
      const key = monthKey.format(new Date(photo.takenAt));
      if (!months.has(key)) months.set(key, monthLabel(photo.takenAt));
      if (photo.folderId) byFolder.set(photo.folderId, (byFolder.get(photo.folderId) ?? 0) + 1);
      else loose += 1;
      for (const id of photo.people) byPerson.set(id, (byPerson.get(id) ?? 0) + 1);
    }
    return { byFolder, byPerson, byUploader, months, mine, loose, loved, untagged };
  }, [photos, me]);

  const visible = useMemo(() => {
    const r = refine;
    const list = photos.filter((p) => {
      if (filter.kind === "mine" && p.uploaderId !== me) return false;
      if (filter.kind === "loose" && p.folderId !== null) return false;
      if (filter.kind === "folder" && p.folderId !== filter.id) return false;
      if (r.people.some((id) => !p.people.includes(id))) return false;
      if (r.untagged && p.people.length > 0) return false;
      if (r.uploader && p.uploaderId !== r.uploader) return false;
      if (r.month && monthKey.format(new Date(p.takenAt)) !== r.month) return false;
      if (r.reaction && !p.reactions[r.reaction]) return false;
      if (r.shape === "wide" && p.width <= p.height) return false;
      if (r.shape === "tall" && p.height <= p.width) return false;
      return true;
    });
    // Llegan de la más reciente a la más antigua.
    if (r.sort === "old") list.reverse();
    if (r.sort === "loved") list.sort((a, b) => b.loves - a.loves);
    if (r.sort === "random") list.sort((a, b) => shuffleKey(a.id, seed) - shuffleKey(b.id, seed));
    return list;
  }, [photos, filter, me, refine, seed]);

  const active =
    refine.people.length +
    (refine.uploader ? 1 : 0) +
    (refine.month ? 1 : 0) +
    (refine.reaction ? 1 : 0) +
    (refine.shape !== "any" ? 1 : 0) +
    (refine.untagged ? 1 : 0);

  // Las fotos llegan de la más reciente a la más antigua: se agrupan por mes.
  // Las más queridas van juntas, de más a menos reacciones.
  const groups = useMemo(() => {
    const list: { key: string; label: string; photos: AlbumPhoto[] }[] = [];
    // Ordenadas por reacciones o al azar, no tiene sentido agruparlas por mes.
    if (refine.sort === "loved" || refine.sort === "random") {
      const label = refine.sort === "loved" ? "Las más queridas" : "Al azar";
      return visible.length ? [{ key: refine.sort, label, photos: visible }] : list;
    }
    for (const photo of visible) {
      const key = monthKey.format(new Date(photo.takenAt));
      let group = list.at(-1);
      if (!group || group.key !== key) {
        group = { key, label: monthLabel(photo.takenAt), photos: [] };
        list.push(group);
      }
      group.photos.push(photo);
    }
    return list;
  }, [visible, refine.sort]);

  const is = (f: Filter) =>
    f.kind === filter.kind &&
    (f.kind !== "folder" || (filter.kind === "folder" && filter.id === f.id));
  const tagged = people.filter((p) => counts.byPerson.has(p.id));

  const emptyFilter =
    active > 0
      ? "Ninguna foto cumple todos los filtros. Quita alguno para ver más."
      : filter.kind === "folder"
        ? "Esta carpeta está vacía. Sube fotos y elígela, o mueve aquí alguna que ya esté en el álbum."
        : filter.kind === "mine"
          ? "Todavía no has subido ninguna foto."
          : "Todas las fotos están en alguna carpeta.";

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 md:px-[72px]">
      <section className="flex flex-wrap items-end justify-between gap-6 pt-12 pb-8 md:pt-20 md:pb-10">
        <div className="max-w-[760px]">
          <h1 className="title-serif text-[clamp(40px,7vw,75px)] leading-[1.05]">Álbum</h1>
          <p className="mt-5 text-[18px] leading-snug text-fg md:text-[20px]">
            Las fotos del año, de todo el grupo. Se ordenan solas por la fecha
            en que se hicieron. Guárdalas en carpetas, como «Viaje a Asturias»
            o «Cena de Navidad», y encontrarás cada cosa de un vistazo.
          </p>
          <div className="mt-4 max-w-[420px]">
            <p className="text-[16px] text-fg-mute">
              Caben {formatBytes(ALBUM_BYTES)} entre las fotos y la música de la
              gala: unas 3.000 fotos hechas con el móvil. Ocupados{" "}
              <b className="tabular text-fg">{formatBytes(quota.usedBytes)}</b>
              {quota.songBytes > 0 && <> (la música, {formatBytes(quota.songBytes)})</>}.
            </p>
            <div
              className="mt-2 h-2 overflow-hidden rounded-full bg-slate"
              role="meter"
              aria-label="Espacio ocupado del álbum"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(usedShare * 100)}
            >
              <div
                className="h-full origin-left rounded-full bg-primary"
                style={{ transform: `scaleX(${usedShare})` }}
              />
            </div>
          </div>
        </div>
        <button
          type="button"
          className="btn btn-primary btn-lg"
          onClick={() => setUploading(true)}
          disabled={full}
        >
          <ImagePlus size={20} aria-hidden />
          {full ? "Subida bloqueada" : "Subir fotos"}
        </button>
      </section>

      {full && (
        <p role="status" className="panel mb-8 border-l-4 border-primary px-5 py-4 text-[16px]">
          {quota.blocked === "month"
            ? `Este mes ya se han subido ${MAX_PHOTOS_PER_MONTH} fotos, el máximo que deja el plan gratis de Vercel.${quota.monthlyUntil ? ` Se podrán subir más a partir del ${dayFormat.format(new Date(quota.monthlyUntil))}.` : ""}`
            : quota.blocked === "count"
              ? `El álbum ha llegado al máximo de ${MAX_PHOTOS.toLocaleString("es-ES")} fotos. Para subir más, borra alguna.`
              : `El álbum está lleno: ocupa ${formatBytes(quota.usedBytes)} de ${formatBytes(ALBUM_BYTES)}. Para subir más, borra alguna foto.`}
        </p>
      )}

      <nav
        aria-label="Carpetas"
        className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0"
      >
        <Chip on={is({ kind: "all" })} onClick={() => setChosen({ kind: "all" })}>
          Todas <span className="tabular opacity-70">{photos.length}</span>
        </Chip>
        {counts.mine > 0 && (
          <Chip on={is({ kind: "mine" })} onClick={() => setChosen({ kind: "mine" })}>
            Mías <span className="tabular opacity-70">{counts.mine}</span>
          </Chip>
        )}
        {counts.loose > 0 && folders.length > 0 && (
          <Chip on={is({ kind: "loose" })} onClick={() => setChosen({ kind: "loose" })}>
            Sin carpeta <span className="tabular opacity-70">{counts.loose}</span>
          </Chip>
        )}
        {!creating && <NewFolderChip onClick={() => setCreating(true)} />}
      </nav>
      {creating && (
        <div className="mt-3">
          <NewFolderForm
            onCreated={(folder) => {
              setCreating(false);
              setChosen({ kind: "folder", id: folder.id });
              toast.success(`Carpeta «${folder.name}» lista`);
            }}
            onCancel={() => setCreating(false)}
          />
        </div>
      )}

      {folders.length > 0 && (
        <section aria-labelledby="carpetas-album" className="mt-6">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 id="carpetas-album" className="text-[16px] font-extrabold text-fg uppercase">
              Carpetas <span className="font-serif font-normal text-primary tabular">{folders.length}</span>
            </h2>
            <button
              type="button"
              className="btn btn-ghost btn-sm sm:hidden"
              onClick={() => setAllFolders(!allFolders)}
              aria-expanded={allFolders}
              aria-controls="carpetas-lista"
            >
              {allFolders ? "Ver menos" : "Ver todas"}
            </button>
          </div>
        <nav
          id="carpetas-lista"
          aria-label="Carpetas del álbum"
          className={
            allFolders
              ? "grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(160px,1fr))]"
              : "tabs-fade no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto overscroll-x-contain px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-[repeat(auto-fill,minmax(160px,1fr))] sm:overflow-visible sm:px-0 sm:[mask-image:none]"
          }
        >
          {folders.map((f) => {
            const on = filter.kind === "folder" && filter.id === f.id;
            const cover = covers.get(f.id);
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setChosen(on ? { kind: "all" } : { kind: "folder", id: f.id })}
                aria-pressed={on}
                className={`folder-card group relative shrink-0 snap-start overflow-hidden rounded-md bg-surface text-left ${
                  allFolders ? "" : "w-[150px] sm:w-auto"
                } ${
                  on ? "outline-3 outline-offset-2 outline-primary" : ""
                }`}
              >
                <span className="relative block aspect-[4/3] bg-surface-deep">
                  {cover ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={imageUrl(cover)} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
                  ) : (
                    <Folder size={28} aria-hidden className="absolute inset-0 m-auto text-teal" />
                  )}
                  <span className="absolute inset-0 bg-gradient-to-t from-bg/90 via-bg/10 to-transparent" />
                  <span className="absolute inset-x-0 bottom-0 p-2.5">
                    <span className="block truncate text-[14px] leading-tight font-extrabold text-fg uppercase">{f.name}</span>
                    <span className="text-[12px] text-fg-mute tabular">
                      {counts.byFolder.get(f.id) ?? 0} {(counts.byFolder.get(f.id) ?? 0) === 1 ? "foto" : "fotos"}
                    </span>
                  </span>
                  {on && (
                    <span className="absolute top-2 right-2 grid size-6 place-items-center rounded-full bg-primary text-on-primary">
                      <Check size={14} strokeWidth={3} aria-hidden />
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </nav>
        </section>
      )}

      {photos.length > 0 && (
        <section aria-label="Filtros" className="mt-6">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={`btn btn-sm ${showFilters || active ? "btn-primary" : "btn-outline"}`}
              onClick={() => setShowFilters(!showFilters)}
              aria-expanded={showFilters}
              aria-controls="album-filters"
            >
              <SlidersHorizontal size={16} aria-hidden />
              Filtrar{active ? ` (${active})` : ""}
            </button>
            <label className="sr-only" htmlFor="album-sort">
              Ordenar
            </label>
            <select
              id="album-sort"
              className="field h-10 w-auto rounded-full py-0 pr-8 text-[14px] font-bold"
              value={refine.sort}
              onChange={(e) => {
                const sort = e.target.value as Sort;
                if (sort === "random") setSeed(Math.floor(Math.random() * 1e9) + 1);
                patch({ sort });
              }}
            >
              {(Object.keys(SORTS) as Sort[]).map((k) => (
                <option key={k} value={k}>
                  {SORTS[k]}
                </option>
              ))}
            </select>
            {refine.sort === "random" && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSeed(Math.floor(Math.random() * 1e9) + 1)}>
                Barajar otra vez
              </button>
            )}
            <div className="flex rounded-md bg-surface p-1" role="group" aria-label="Tamaño de las fotos">
              {(
                [
                  ["big", "Grandes", Grid2x2],
                  ["normal", "Normales", Grid3x3],
                  ["small", "Pequeñas", Grid3x3],
                ] as const
              ).map(([value, label, Icon]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={density === value}
                  aria-label={`Fotos ${label.toLowerCase()}`}
                  title={label}
                  onClick={() => setDensity(value)}
                  className={`grid size-8 place-items-center rounded-sm transition-colors duration-150 ${
                    density === value ? "bg-primary text-on-primary" : "text-fg-mute hover:text-fg"
                  }`}
                >
                  <Icon size={value === "small" ? 13 : 16} aria-hidden />
                </button>
              ))}
            </div>
            <button
              type="button"
              className={`btn btn-sm ${picking ? "btn-primary" : "btn-outline"}`}
              onClick={() => (picking ? stopPicking() : setPicking(true))}
              aria-pressed={picking}
            >
              <CheckSquare size={16} aria-hidden />
              {picking ? "Terminar" : "Elegir varias"}
            </button>
            {(active > 0 || filter.kind !== "all") && (
              <p className="ml-auto text-[15px] text-fg-mute" role="status">
                {visible.length} de {photos.length} fotos
              </p>
            )}
          </div>

          {showFilters && (
            <div id="album-filters" className="reveal-down mt-3 grid gap-4 rounded-md bg-surface p-4 sm:grid-cols-2 lg:grid-cols-3 sm:p-5">
              <div>
                <label htmlFor="f-person" className="label">
                  Quién sale
                </label>
                <select
                  id="f-person"
                  className="field"
                  value=""
                  onChange={(e) => e.target.value && patch({ people: [...refine.people, e.target.value], untagged: false })}
                >
                  <option value="">{refine.people.length ? "Y que salga también…" : "Elige a alguien"}</option>
                  {tagged
                    .filter((p) => !refine.people.includes(p.id))
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.displayName} ({counts.byPerson.get(p.id)})
                      </option>
                    ))}
                </select>
                {refine.people.length > 0 && (
                  <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Personas elegidas">
                    {refine.people.map((id) => (
                      <li key={id}>
                        <button
                          type="button"
                          className="chip min-h-9 bg-primary px-3 text-on-primary"
                          onClick={() => patch({ people: refine.people.filter((x) => x !== id) })}
                          aria-label={`Quitar a ${names.get(id) ?? "esta persona"}`}
                        >
                          {names.get(id)}
                          <X size={14} aria-hidden />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {refine.people.length > 1 && (
                  <p className="mt-1 text-[13px] text-fg-mute">Fotos en las que salen juntos.</p>
                )}
                {counts.untagged > 0 && (
                  <label className="mt-2 flex items-center gap-2 text-[14px] text-fg">
                    <input
                      type="checkbox"
                      className="size-4 accent-(--color-primary)"
                      checked={refine.untagged}
                      onChange={(e) => patch({ untagged: e.target.checked, people: e.target.checked ? [] : refine.people })}
                    />
                    Solo sin nadie marcado ({counts.untagged})
                  </label>
                )}
              </div>
              <div>
                <label htmlFor="f-uploader" className="label">
                  Quién la subió
                </label>
                <select
                  id="f-uploader"
                  className="field"
                  value={refine.uploader ?? ""}
                  onChange={(e) => patch({ uploader: e.target.value || null })}
                >
                  <option value="">Cualquiera</option>
                  {people
                    .filter((p) => counts.byUploader.has(p.id))
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.id === me ? "Yo" : p.displayName} ({counts.byUploader.get(p.id)})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label htmlFor="f-month" className="label">
                  Mes
                </label>
                <select
                  id="f-month"
                  className="field"
                  value={refine.month ?? ""}
                  onChange={(e) => patch({ month: e.target.value || null })}
                >
                  <option value="">Todo el año</option>
                  {[...counts.months].map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <fieldset>
                <legend className="label">Con reacción</legend>
                <div className="flex flex-wrap gap-1.5">
                  {PHOTO_REACTIONS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      aria-pressed={refine.reaction === emoji}
                      onClick={() => patch({ reaction: refine.reaction === emoji ? null : emoji })}
                      className={`grid size-11 place-items-center rounded-full text-[22px] transition-colors duration-150 ${
                        refine.reaction === emoji ? "bg-primary" : "bg-surface-deep hover:bg-teal/40"
                      }`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend className="label">Forma</legend>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ["any", "Todas"],
                      ["wide", "Horizontales"],
                      ["tall", "Verticales"],
                    ] as const
                  ).map(([value, label]) => (
                    <Chip key={value} on={refine.shape === value} onClick={() => patch({ shape: value })}>
                      {label}
                    </Chip>
                  ))}
                </div>
              </fieldset>
              <div className="flex items-end">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setRefine({ ...NO_REFINE, sort: refine.sort })}
                  disabled={active === 0}
                >
                  <X size={16} aria-hidden />
                  Quitar filtros
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {activeFolder && (
        <FolderBar
          key={activeFolder.id}
          folder={activeFolder}
          count={counts.byFolder.get(activeFolder.id) ?? 0}
          photos={visible}
          author={activeFolder.createdBy ? names.get(activeFolder.createdBy) : undefined}
          canManage={isAdmin || activeFolder.createdBy === me}
        />
      )}

      {photos.length === 0 ? (
        <div className="panel mt-6 px-6 py-16 text-center">
          <h2 className="text-[24px] font-extrabold uppercase">Todavía no hay fotos</h2>
          <p className="mx-auto mt-3 max-w-[44ch] text-fg-mute">
            Sube las primeras: cenas, viajes, fiestas. Todo lo que haya pasado
            este año.
          </p>
          <button
            type="button"
            className="btn btn-primary mt-7"
            onClick={() => setUploading(true)}
            disabled={full}
          >
            Subir fotos
          </button>
        </div>
      ) : visible.length === 0 ? (
        <p className="panel mt-6 px-6 py-12 text-center text-fg-mute">{emptyFilter}</p>
      ) : (
        groups.map((group) => (
          <section key={group.key} className="mt-10 md:mt-14" aria-label={group.label}>
            <h2 className="flex items-baseline gap-4 border-b border-slate pb-3 text-[24px] leading-none font-extrabold uppercase md:text-[32px]">
              {group.label}
              <span className="font-serif text-[20px] font-normal text-primary md:text-[24px]">
                {group.photos.length}
              </span>
              {picking && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm ml-auto"
                  onClick={() =>
                    setPicked((prev) => {
                      const next = new Set(prev);
                      const all = group.photos.every((x) => next.has(x.id));
                      for (const x of group.photos) {
                        if (all) next.delete(x.id);
                        else next.add(x.id);
                      }
                      return next;
                    })
                  }
                >
                  {group.photos.every((x) => picked.has(x.id)) ? "Quitar todas" : "Elegir todas"}
                </button>
              )}
            </h2>
            <ul
              className={`mt-5 ${
                density === "big"
                  ? "columns-1 gap-4 sm:columns-2 lg:columns-3"
                  : density === "small"
                    ? "columns-3 gap-2 sm:columns-5 sm:gap-2.5 lg:columns-7 xl:columns-8"
                    : "columns-2 gap-3 sm:columns-3 sm:gap-4 lg:columns-4 xl:columns-5"
              }`}
            >
              {group.photos.map((photo) => {
                const folder = photo.folderId ? folderNames.get(photo.folderId) : undefined;
                return (
                  <li key={photo.id} className={`break-inside-avoid ${density === "small" ? "mb-2 sm:mb-2.5" : "mb-3 sm:mb-4"}`}>
                    <button
                      type="button"
                      onClick={() => (picking ? togglePick(photo.id) : setOpenId(photo.id))}
                      className="album-tile group relative block w-full overflow-hidden rounded-md bg-surface"
                      data-picked={picking && picked.has(photo.id) ? "" : undefined}
                      style={{ aspectRatio: `${photo.width} / ${photo.height}` }}
                      aria-pressed={picking ? picked.has(photo.id) : undefined}
                      aria-label={picking ? "Elegir foto" : folder ? `Abrir foto de ${folder}` : "Abrir foto"}
                    >
                      {picking && (
                        <span
                          aria-hidden
                          className={`absolute top-2 left-2 z-10 grid size-7 place-items-center rounded-full border-2 transition-colors duration-150 ${
                            picked.has(photo.id) ? "border-primary bg-primary text-on-primary" : "border-fg bg-bg/50"
                          }`}
                        >
                          {picked.has(photo.id) && <Check size={16} strokeWidth={3} />}
                        </span>
                      )}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={imageUrl(photo.thumbId)}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="absolute inset-0 size-full object-cover"
                      />
                      {folder && filter.kind !== "folder" && (
                        <span className="album-tile-tags absolute inset-x-0 bottom-0 truncate px-3 pt-8 pb-2.5 text-left text-[13px] font-bold text-fg uppercase">
                          {folder}
                        </span>
                      )}
                      {photo.loves > 0 && (
                        <span className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-full bg-bg/80 px-2 py-0.5 text-[13px] font-extrabold text-fg tabular">
                          <Heart size={12} aria-hidden className="fill-primary text-primary" />
                          {photo.loves}
                          <span className="sr-only">{photo.loves === 1 ? "reacción" : "reacciones"}</span>
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}

      {picking && (
        <PickBar
          photos={photos.filter((x) => picked.has(x.id))}
          folders={folders}
          busy={busy}
          onCancel={stopPicking}
          onMove={(folderId) =>
            startBusy(async () => {
              const result = await movePhotos([...picked], folderId);
              if (!result.ok) toast.error(result.error);
              else {
                toast.success(folderId ? `Movidas a «${folderNames.get(folderId)}»` : "Sacadas de su carpeta");
                stopPicking();
              }
            })
          }
          onDelete={() => {
            const mineOnly = isAdmin ? [...picked] : photos.filter((x) => picked.has(x.id) && x.uploaderId === me).map((x) => x.id);
            if (!mineOnly.length) {
              toast.error("Solo puedes borrar las fotos que has subido tú.");
              return;
            }
            const skipped = picked.size - mineOnly.length;
            if (
              !window.confirm(
                `¿Borrar ${mineOnly.length === 1 ? "esta foto" : `estas ${mineOnly.length} fotos`}? No se puede deshacer.${
                  skipped ? ` (${skipped} no son tuyas y se quedan.)` : ""
                }`,
              )
            )
              return;
            startBusy(async () => {
              let failed = 0;
              let lastError = "";
              for (const id of mineOnly) {
                const result = await deletePhoto(id);
                if (!result.ok) {
                  failed += 1;
                  lastError = result.error;
                }
              }
              if (failed) toast.error(`${failed} no se pudieron borrar. ${lastError}`);
              else toast.success(mineOnly.length === 1 ? "Foto borrada" : `${mineOnly.length} fotos borradas`);
              stopPicking();
            });
          }}
        />
      )}

      {openId && (
        <Lightbox
          photos={visible}
          openId={openId}
          onOpen={setOpenId}
          names={names}
          people={people}
          folders={folders}
          me={me}
          isAdmin={isAdmin}
        />
      )}
      {uploading && (
        <UploadDialog
          folders={folders}
          initialFolder={activeFolder?.id ?? null}
          left={Math.min(quota.monthLeft, MAX_PHOTOS - quota.count)}
          onClose={() => setUploading(false)}
        />
      )}
    </div>
  );
}

/** Barra de abajo del modo elegir: cuántas hay y qué hacer con ellas. */
function PickBar({
  photos,
  folders,
  busy,
  onCancel,
  onMove,
  onDelete,
}: {
  photos: AlbumPhoto[];
  folders: AlbumFolder[];
  busy: boolean;
  onCancel: () => void;
  onMove: (folderId: string | null) => void;
  onDelete: () => void;
}) {
  const [zipping, setZipping] = useState(false);
  const none = photos.length === 0;

  async function download() {
    if (none || zipping) return;
    const id = toast.loading(`Preparando ${photos.length} fotos…`);
    setZipping(true);
    try {
      await downloadPhotosZip("fotos-elegidas", photos, (done, total) => {
        toast.loading(`Descargando ${done} de ${total} fotos…`, { id });
      });
      toast.success("Descargadas", { id });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudieron descargar.", { id });
    } finally {
      setZipping(false);
    }
  }

  return (
    <div className="pick-bar fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom))] z-40 px-3 pb-3 lg:bottom-0">
      <div
        className="mx-auto flex max-w-[860px] flex-wrap items-center gap-2 rounded-md bg-elevated p-2.5 shadow-float backdrop-blur-[30px] sm:p-3"
        role="toolbar"
        aria-label="Fotos elegidas"
      >
        <p className="min-w-0 flex-1 px-1 text-[15px] font-bold text-fg" aria-live="polite">
          {none ? "Toca las fotos para elegirlas" : photos.length === 1 ? "1 foto elegida" : `${photos.length} fotos elegidas`}
        </p>
        <label className="sr-only" htmlFor="pick-move">
          Mover a una carpeta
        </label>
        <span className="relative">
          <FolderInput size={16} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-on-primary" />
          <select
            id="pick-move"
            className="h-9 appearance-none rounded-sm bg-primary pr-3 pl-8 text-[13px] font-extrabold text-on-primary uppercase disabled:opacity-45"
            value=""
            disabled={none || busy}
            onChange={(e) => {
              const v = e.target.value;
              if (v) onMove(v === "__none" ? null : v);
            }}
          >
            <option value="">Mover a…</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
            <option value="__none">Sin carpeta</option>
          </select>
        </span>
        <button type="button" className="btn btn-outline btn-sm" onClick={download} disabled={none || zipping}>
          <Download size={15} aria-hidden />
          <span className="hidden sm:inline">Descargar</span>
        </button>
        <button type="button" className="btn btn-danger btn-sm" onClick={onDelete} disabled={none || busy}>
          <Trash2 size={15} aria-hidden />
          <span className="hidden sm:inline">Borrar</span>
        </button>
        <button type="button" className="btn btn-ghost btn-icon" onClick={onCancel} aria-label="Dejar de elegir">
          <X size={18} aria-hidden />
        </button>
      </div>
    </div>
  );
}

/** Cabecera de la carpeta abierta: nombre, quién la creó, renombrar y borrar. */
function FolderBar({
  folder,
  count,
  photos,
  author,
  canManage,
}: {
  folder: AlbumFolder;
  count: number;
  photos: AlbumPhoto[];
  author: string | undefined;
  canManage: boolean;
}) {
  const [renaming, setRenaming] = useState(false);
  const [zipping, setZipping] = useState<string | null>(null);

  async function download() {
    if (!photos.length || zipping) return;
    const id = toast.loading(`Preparando ${photos.length} fotos…`);
    setZipping("0");
    try {
      await downloadPhotosZip(folder.name, photos, (done, total) => {
        setZipping(`${done}/${total}`);
        toast.loading(`Descargando ${done} de ${total} fotos…`, { id });
      });
      toast.success(`«${folder.name}» descargada`, { id });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo descargar la carpeta.", { id });
    } finally {
      setZipping(null);
    }
  }
  const [name, setName] = useState(folder.name);
  const [pending, startTransition] = useTransition();

  function rename(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await renameFolder(folder.id, name);
      if (result.ok) {
        toast.success("Nombre cambiado");
        setRenaming(false);
      } else {
        toast.error(result.error);
      }
    });
  }

  function remove() {
    const ask =
      count > 0
        ? `¿Borrar la carpeta «${folder.name}»? Sus ${count} fotos no se borran: se quedan en el álbum, sin carpeta.`
        : `¿Borrar la carpeta «${folder.name}»?`;
    if (!window.confirm(ask)) return;
    startTransition(async () => {
      const result = await deleteFolder(folder.id);
      if (result.ok) toast.success("Carpeta borrada");
      else toast.error(result.error);
    });
  }

  return (
    <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-md border-l-4 border-primary bg-surface px-5 py-4">
      {renaming ? (
        <form onSubmit={rename} className="flex w-full flex-wrap items-center gap-2">
          <input
            className="field h-10 min-w-0 flex-1 py-0 sm:max-w-80"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={FOLDER_NAME_MAX}
            aria-label="Nombre de la carpeta"
            autoFocus
            required
          />
          <button type="submit" className="btn btn-primary btn-sm" disabled={pending}>
            Guardar
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              setName(folder.name);
              setRenaming(false);
            }}
          >
            Cancelar
          </button>
        </form>
      ) : (
        <>
          <div>
            <p className="flex items-center gap-2 text-[22px] leading-tight font-extrabold uppercase">
              <Folder size={20} className="text-primary" aria-hidden />
              {folder.name}
            </p>
            {author && <p className="mt-1 text-[14px] text-fg-mute">Creada por {author}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            {photos.length > 0 && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={download}
                disabled={zipping !== null}
                title="Descarga todas las fotos de la carpeta en un .zip"
              >
                <Download size={15} aria-hidden />
                {zipping ? `Descargando ${zipping}` : "Descargar carpeta"}
              </button>
            )}
          {canManage && (
            <>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setRenaming(true)}
              >
                <Pencil size={15} aria-hidden />
                Renombrar
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm text-error"
                onClick={remove}
                disabled={pending}
              >
                <Trash2 size={15} aria-hidden />
                Borrar carpeta
              </button>
            </>
          )}
          </div>
        </>
      )}
    </div>
  );
}
