"use client";

import { ImagePlus } from "lucide-react";
import { useMemo, useState } from "react";
import {
  type AlbumPerson,
  type AlbumPhoto,
  type AlbumQuota,
  imageUrl,
  MAX_PHOTOS,
  MAX_PHOTOS_PER_MONTH,
} from "@/lib/types";
import { Chip } from "./chip";
import { Lightbox } from "./lightbox";
import { UploadDialog } from "./upload-dialog";

type Filter =
  | { kind: "all" }
  | { kind: "mine" }
  | { kind: "untagged" }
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
  people,
  me,
  isAdmin,
  quota,
}: {
  photos: AlbumPhoto[];
  people: AlbumPerson[];
  me: string;
  isAdmin: boolean;
  quota: AlbumQuota;
}) {
  const [filter, setFilter] = useState<Filter>({ kind: "all" });
  const [openId, setOpenId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const full = quota.left <= 0;

  const names = useMemo(
    () => new Map(people.map((p) => [p.id, p.displayName])),
    [people],
  );

  // Cuántas fotos tiene cada persona, para los filtros.
  const tagged = useMemo(() => {
    const counts = new Map<string, number>();
    for (const photo of photos) {
      for (const id of photo.people) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return people
      .filter((p) => counts.has(p.id))
      .map((p) => ({ ...p, count: counts.get(p.id)! }))
      .sort((a, b) => b.count - a.count || a.displayName.localeCompare(b.displayName));
  }, [photos, people]);

  const mineCount = photos.filter((p) => p.uploaderId === me).length;
  const untaggedCount = photos.filter((p) => p.people.length === 0).length;

  const visible = useMemo(
    () =>
      photos.filter((p) => {
        if (filter.kind === "mine") return p.uploaderId === me;
        if (filter.kind === "untagged") return p.people.length === 0;
        if (filter.kind === "person") return p.people.includes(filter.id);
        return true;
      }),
    [photos, filter, me],
  );

  // Las fotos llegan de la más reciente a la más antigua: se agrupan por mes.
  const groups = useMemo(() => {
    const list: { key: string; label: string; photos: AlbumPhoto[] }[] = [];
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
  }, [visible]);

  const is = (f: Filter) =>
    f.kind === filter.kind &&
    (f.kind !== "person" || (filter.kind === "person" && filter.id === f.id));

  const emptyFilter =
    filter.kind === "person"
      ? `Nadie ha marcado a ${names.get(filter.id) ?? "esa persona"} en ninguna foto todavía.`
      : filter.kind === "mine"
        ? "Todavía no has subido ninguna foto."
        : "Todas las fotos tienen a alguien marcado.";

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 md:px-[72px]">
      <section className="flex flex-wrap items-end justify-between gap-6 pt-12 pb-8 md:pt-20 md:pb-10">
        <div className="max-w-[760px]">
          <h1 className="title-serif text-[clamp(40px,7vw,75px)] leading-[1.05]">Álbum</h1>
          <p className="mt-5 text-[18px] leading-snug text-fg md:text-[20px]">
            Las fotos del año, de todo el grupo. Se ordenan solas por la fecha
            en que se hicieron, y si marcas quién sale, luego se encuentran
            por persona.
          </p>
          <p className="mt-3 text-[16px] text-fg-mute">
            Caben {MAX_PHOTOS} fotos en total.{" "}
            {full ? null : (
              <>
                Quedan <b className="tabular text-fg">{MAX_PHOTOS - quota.count}</b>.
              </>
            )}
          </p>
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
          {quota.monthlyUntil
            ? `Este mes ya se han subido ${MAX_PHOTOS_PER_MONTH} fotos, el máximo que deja el plan gratis de Vercel. Se podrán subir más a partir del ${dayFormat.format(new Date(quota.monthlyUntil))}.`
            : `El álbum ha llegado al máximo de ${MAX_PHOTOS} fotos. Para subir más, borra alguna.`}
        </p>
      )}

      {photos.length > 0 && (
        <nav
          aria-label="Filtrar fotos"
          className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0"
        >
          <Chip on={is({ kind: "all" })} onClick={() => setFilter({ kind: "all" })}>
            Todas <span className="tabular opacity-70">{photos.length}</span>
          </Chip>
          <Chip on={is({ kind: "mine" })} onClick={() => setFilter({ kind: "mine" })}>
            Mías <span className="tabular opacity-70">{mineCount}</span>
          </Chip>
          {tagged.map((p) => (
            <Chip
              key={p.id}
              on={is({ kind: "person", id: p.id })}
              onClick={() => setFilter({ kind: "person", id: p.id })}
            >
              {p.displayName} <span className="tabular opacity-70">{p.count}</span>
            </Chip>
          ))}
          {untaggedCount > 0 && (
            <Chip
              on={is({ kind: "untagged" })}
              onClick={() => setFilter({ kind: "untagged" })}
            >
              Sin marcar <span className="tabular opacity-70">{untaggedCount}</span>
            </Chip>
          )}
        </nav>
      )}

      {photos.length === 0 ? (
        <div className="panel mt-4 px-6 py-16 text-center">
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
                const who = photo.people
                  .map((id) => names.get(id))
                  .filter(Boolean)
                  .join(", ");
                return (
                  <li key={photo.id} className="mb-3 break-inside-avoid sm:mb-4">
                    <button
                      type="button"
                      onClick={() => setOpenId(photo.id)}
                      className="album-tile group relative block w-full overflow-hidden rounded-md bg-surface"
                      style={{ aspectRatio: `${photo.width} / ${photo.height}` }}
                      aria-label={who ? `Abrir foto. Salen: ${who}` : "Abrir foto"}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={imageUrl(photo.thumbId)}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="absolute inset-0 size-full object-cover"
                      />
                      {who && (
                        <span className="album-tile-tags absolute inset-x-0 bottom-0 truncate px-3 pt-8 pb-2.5 text-left text-[13px] font-bold text-fg uppercase">
                          {who}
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
          me={me}
          isAdmin={isAdmin}
        />
      )}
      {uploading && (
        <UploadDialog
          people={people}
          me={me}
          left={quota.left}
          onClose={() => setUploading(false)}
        />
      )}
    </div>
  );
}
