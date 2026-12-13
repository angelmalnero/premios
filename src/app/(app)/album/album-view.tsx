"use client";

import { Download, Folder, Heart, ImagePlus, Pencil, Trash2 } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { deleteFolder, renameFolder } from "@/app/actions/album";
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
} from "@/lib/types";
import { downloadPhotosZip } from "./download";
import { Chip } from "./chip";
import { NewFolderChip, NewFolderForm } from "./folder-picker";
import { Lightbox } from "./lightbox";
import { UploadDialog } from "./upload-dialog";

type Filter =
  | { kind: "all" }
  | { kind: "mine" }
  | { kind: "loose" }
  | { kind: "loved" }
  | { kind: "folder"; id: string }
  | { kind: "person"; id: string };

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
      (chosen.kind === "folder" && !folderNames.has(chosen.id)) ||
      (chosen.kind === "person" && !names.has(chosen.id))
        ? { kind: "all" }
        : chosen,
    [chosen, folderNames, names],
  );
  const activeFolder =
    filter.kind === "folder" ? folders.find((f) => f.id === filter.id) ?? null : null;

  const counts = useMemo(() => {
    const byFolder = new Map<string, number>();
    const byPerson = new Map<string, number>();
    let mine = 0;
    let loose = 0;
    let loved = 0;
    for (const photo of photos) {
      if (photo.uploaderId === me) mine += 1;
      if (photo.loves > 0) loved += 1;
      if (photo.folderId) byFolder.set(photo.folderId, (byFolder.get(photo.folderId) ?? 0) + 1);
      else loose += 1;
      for (const id of photo.people) byPerson.set(id, (byPerson.get(id) ?? 0) + 1);
    }
    return { byFolder, byPerson, mine, loose, loved };
  }, [photos, me]);

  const visible = useMemo(() => {
    if (filter.kind === "loved") {
      return photos.filter((p) => p.loves > 0).sort((a, b) => b.loves - a.loves);
    }
    return photos.filter((p) => {
      if (filter.kind === "mine") return p.uploaderId === me;
      if (filter.kind === "loose") return p.folderId === null;
      if (filter.kind === "folder") return p.folderId === filter.id;
      if (filter.kind === "person") return p.people.includes(filter.id);
      return true;
    });
  }, [photos, filter, me]);

  // Las fotos llegan de la más reciente a la más antigua: se agrupan por mes.
  // Las más queridas van juntas, de más a menos reacciones.
  const groups = useMemo(() => {
    const list: { key: string; label: string; photos: AlbumPhoto[] }[] = [];
    if (filter.kind === "loved") {
      return visible.length ? [{ key: "loved", label: "Las más queridas", photos: visible }] : list;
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
  }, [visible, filter.kind]);

  const is = (f: Filter) =>
    f.kind === filter.kind &&
    (f.kind !== "folder" || (filter.kind === "folder" && filter.id === f.id));
  const tagged = people.filter((p) => counts.byPerson.has(p.id));

  const emptyFilter =
    filter.kind === "folder"
      ? "Esta carpeta está vacía. Sube fotos y elígela, o mueve aquí alguna que ya esté en el álbum."
      : filter.kind === "mine"
        ? "Todavía no has subido ninguna foto."
        : filter.kind === "person"
          ? "Nadie ha marcado todavía que salga en ninguna foto."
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
        {counts.loved > 0 && (
          <Chip on={is({ kind: "loved" })} onClick={() => setChosen({ kind: "loved" })}>
            <Heart size={15} aria-hidden />
            Más queridas <span className="tabular opacity-70">{counts.loved}</span>
          </Chip>
        )}
        {tagged.length > 0 && (
          <select
            className={`field h-10 w-auto shrink-0 rounded-full py-0 pr-8 text-[14px] font-bold ${
              filter.kind === "person" ? "border-primary bg-primary text-on-primary" : ""
            }`}
            aria-label="Ver las fotos en las que sale alguien"
            value={filter.kind === "person" ? filter.id : ""}
            onChange={(e) =>
              setChosen(e.target.value ? { kind: "person", id: e.target.value } : { kind: "all" })
            }
          >
            <option value="">Quién sale</option>
            {tagged.map((p) => (
              <option key={p.id} value={p.id}>
                Sale {p.displayName} ({counts.byPerson.get(p.id)})
              </option>
            ))}
          </select>
        )}
        {folders.map((f) => (
          <Chip
            key={f.id}
            on={is({ kind: "folder", id: f.id })}
            onClick={() => setChosen({ kind: "folder", id: f.id })}
          >
            <Folder size={15} aria-hidden />
            {f.name}{" "}
            <span className="tabular opacity-70">{counts.byFolder.get(f.id) ?? 0}</span>
          </Chip>
        ))}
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
            </h2>
            <ul className="mt-5 columns-2 gap-3 sm:columns-3 sm:gap-4 lg:columns-4 xl:columns-5">
              {group.photos.map((photo) => {
                const folder = photo.folderId ? folderNames.get(photo.folderId) : undefined;
                return (
                  <li key={photo.id} className="mb-3 break-inside-avoid sm:mb-4">
                    <button
                      type="button"
                      onClick={() => setOpenId(photo.id)}
                      className="album-tile group relative block w-full overflow-hidden rounded-md bg-surface"
                      style={{ aspectRatio: `${photo.width} / ${photo.height}` }}
                      aria-label={folder ? `Abrir foto de ${folder}` : "Abrir foto"}
                    >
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
