"use client";

import { FlipHorizontal2, ImagePlus, LoaderCircle, Sparkles, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";
import { createPiece } from "@/app/actions/characters";
import {
  type CharacterLook,
  MAX_PIECES,
  type Piece,
  PIECE_BOX,
  PIECE_LAYERS,
  PIECE_SHAPES,
  PIECE_SPOTS,
  type PieceSpot,
} from "@/lib/characters";
import { compressImage, preparePiece, uploadImage } from "@/lib/image-client";
import { imageUrl } from "@/lib/types";
import { Range } from "./range";

const newId = () => Math.random().toString(36).slice(2, 10);

function placeAt(spot: PieceSpot) {
  const { layer, x, y, size } = PIECE_SPOTS[spot];
  return { layer, x, y, size, rotate: 0, flip: false };
}

/** Piezas propias: fotos recortadas y dibujos hechos con IA. */
export function Pieces({
  look,
  selected,
  ai,
  onSelect,
  onAdd,
  onChange,
  onRemove,
}: {
  look: CharacterLook;
  selected: string | null;
  /** Hay clave de IA puesta en el servidor. */
  ai: boolean;
  onSelect: (id: string | null) => void;
  onAdd: (piece: Piece) => void;
  onChange: (id: string, patch: Partial<Piece>) => void;
  onRemove: (id: string) => void;
}) {
  const fileId = useId();
  const aiFileId = useId();
  const [cut, setCut] = useState(true);
  const [busy, setBusy] = useState<"photo" | "ai" | null>(null);
  const [idea, setIdea] = useState("");
  const [reference, setReference] = useState<File | null>(null);
  const full = look.pieces.length >= MAX_PIECES;
  const current = look.pieces.find((p) => p.id === selected);

  async function addPhoto(file: File | undefined) {
    if (!file) return;
    setBusy("photo");
    try {
      let blob: Blob;
      try {
        blob = await preparePiece(file, cut);
      } catch {
        throw new Error("No se pudo leer la foto. Prueba con un JPG o PNG.");
      }
      const image = await uploadImage(blob);
      onAdd({ id: newId(), name: "Foto", kind: "image", image, shape: "free", ...placeAt("chest"), size: 160 });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo subir la foto.");
    } finally {
      setBusy(null);
    }
  }

  async function draw() {
    setBusy("ai");
    try {
      const image = reference ? await uploadImage(await compressImage(reference, 1000)) : null;
      const result = await createPiece(idea, image);
      if (!result.ok) throw new Error(result.error);
      onAdd({ id: newId(), name: result.name, kind: "drawing", strokes: result.strokes, ...placeAt(result.spot) });
      toast.success(`${result.name}: puesto. Muévelo donde quieras.`);
      setIdea("");
      setReference(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo crear. Prueba otra vez.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-8">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-md bg-surface p-5">
          <h3 className="text-[18px] font-extrabold text-fg">Con una foto</h3>
          <p className="mt-1 text-[15px] text-fg-mute">Un sombrero, un logo, un objeto o una cara. Se la pones encima y la mueves.</p>
          <label className="mt-4 flex min-h-11 cursor-pointer items-center gap-3 text-[15px] text-fg">
            <input type="checkbox" className="size-5 accent-(--color-primary)" checked={cut} onChange={(e) => setCut(e.target.checked)} />
            Quitar el fondo si es liso
          </label>
          <label
            htmlFor={fileId}
            className={`btn btn-secondary mt-3 w-full has-[:focus-visible]:outline-3 ${full || busy ? "pointer-events-none opacity-50" : "cursor-pointer"}`}
          >
            {busy === "photo" ? <LoaderCircle size={18} className="animate-spin" aria-hidden /> : <ImagePlus size={18} aria-hidden />}
            {busy === "photo" ? "Preparando…" : "Elegir foto"}
            <input
              id={fileId}
              type="file"
              accept="image/*"
              className="sr-only"
              disabled={full || busy !== null}
              onChange={(e) => {
                addPhoto(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
        </div>

        <div className="rounded-md bg-surface p-5">
          <h3 className="text-[18px] font-extrabold text-fg">Dibujado con IA</h3>
          {ai ? (
            <>
              <label htmlFor={`${aiFileId}-idea`} className="label mt-3 block">
                Qué quieres
              </label>
              <textarea
                id={`${aiFileId}-idea`}
                className="field min-h-20"
                maxLength={300}
                placeholder="Ej.: una corona hecha de tortillas de patata"
                value={idea}
                onChange={(e) => setIdea(e.target.value)}
              />
              <label className="btn btn-outline btn-sm mt-3 cursor-pointer has-[:focus-visible]:outline-3">
                <ImagePlus size={16} aria-hidden />
                <span className="max-w-[200px] truncate">{reference ? reference.name : "Añadir foto de referencia"}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  disabled={busy !== null}
                  onChange={(e) => {
                    setReference(e.target.files?.[0] ?? null);
                    e.target.value = "";
                  }}
                />
              </label>
              <button type="button" className="btn btn-primary mt-3 w-full" onClick={draw} disabled={full || busy !== null || (!idea.trim() && !reference)}>
                {busy === "ai" ? <LoaderCircle size={18} className="animate-spin" aria-hidden /> : <Sparkles size={18} aria-hidden />}
                {busy === "ai" ? "Dibujando…" : "Crear complemento"}
              </button>
              <p className="mt-3 text-[14px] leading-snug text-fg-mute">
                Puede tardar un par de minutos. La idea y la foto se envían a Claude (Anthropic) y cada dibujo gasta saldo de tu cuenta.
              </p>
            </>
          ) : (
            <p className="mt-1 text-[15px] text-fg-mute">
              Todavía no está activada. Hay que añadir en Vercel la variable ANTHROPIC_API_KEY con una clave de Claude y volver a desplegar. Mientras, puedes usar fotos.
            </p>
          )}
        </div>
      </div>

      {look.pieces.length > 0 && (
        <div>
          <h3 className="text-[18px] font-extrabold text-fg">Lo que lleva puesto</h3>
          <p className="mt-1 text-[15px] text-fg-mute">
            Toca una pieza y arrástrala sobre el personaje. Lleva {look.pieces.length} de {MAX_PIECES}.
          </p>
          <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5 xl:grid-cols-8">
            {look.pieces.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  aria-pressed={selected === p.id}
                  onClick={() => onSelect(selected === p.id ? null : p.id)}
                  className={`flex w-full flex-col items-center overflow-hidden rounded-md pt-2 ${selected === p.id ? "bg-surface-deep outline-3 outline-primary" : "bg-surface hover:bg-slate"}`}
                >
                  {p.kind === "image" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={imageUrl(p.image)} alt="" className="h-16 w-full object-contain" />
                  ) : (
                    <svg viewBox="0 0 100 100" className="h-16 w-auto" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      {p.strokes.map((s, i) => (
                        <path key={i} d={s.d} fill={s.fill} stroke={s.stroke} strokeWidth={s.strokeWidth} />
                      ))}
                    </svg>
                  )}
                  <span className="mt-1 w-full truncate bg-bg/60 px-1 py-2 text-center text-[13px] font-bold text-fg">{p.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {current && (
        <div className="rounded-md bg-surface p-5">
          <label htmlFor={`${fileId}-name`} className="label block">
            Nombre
          </label>
          <input id={`${fileId}-name`} className="field" maxLength={60} value={current.name} onChange={(e) => onChange(current.id, { name: e.target.value })} />
          <p className="label mt-4">Ponerlo en</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {(Object.keys(PIECE_SPOTS) as PieceSpot[]).map((spot) => (
              <button key={spot} type="button" className="btn btn-outline btn-sm" onClick={() => onChange(current.id, placeAt(spot))}>
                {PIECE_SPOTS[spot].label}
              </button>
            ))}
          </div>
          <div className="mt-3 grid gap-x-6 sm:grid-cols-2">
            <Range label="Tamaño" min={PIECE_BOX.size[0]} max={PIECE_BOX.size[1]} step={1} value={current.size} onChange={(size) => onChange(current.id, { size })} />
            <Range label="Giro" min={-180} max={180} step={1} value={current.rotate} onChange={(rotate) => onChange(current.id, { rotate })} />
            <Range label="Izquierda o derecha" min={PIECE_BOX.x[0]} max={PIECE_BOX.x[1]} step={1} value={current.x} onChange={(x) => onChange(current.id, { x })} />
            <Range label="Arriba o abajo" min={PIECE_BOX.y[0]} max={PIECE_BOX.y[1]} step={1} value={current.y} onChange={(y) => onChange(current.id, { y })} />
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="label">Delante o detrás</span>
              <select className="field" value={current.layer} onChange={(e) => onChange(current.id, { layer: e.target.value as Piece["layer"] })}>
                {Object.entries(PIECE_LAYERS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {current.kind === "image" && (
              <label className="block">
                <span className="label">Recorte</span>
                <select className="field" value={current.shape} onChange={(e) => onChange(current.id, { shape: e.target.value as keyof typeof PIECE_SHAPES })}>
                  {Object.entries(PIECE_SHAPES).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className="btn btn-outline btn-sm" onClick={() => onChange(current.id, { flip: !current.flip })}>
              <FlipHorizontal2 size={16} aria-hidden />
              Dar la vuelta
            </button>
            <button type="button" className="btn btn-danger btn-sm" onClick={() => onRemove(current.id)}>
              <Trash2 size={16} aria-hidden />
              Quitar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
