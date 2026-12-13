"use client";

import { FolderPlus } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { createFolder } from "@/app/actions/album";
import { type AlbumFolder, FOLDER_NAME_MAX } from "@/lib/types";
import { Chip } from "./chip";

/** Escribir el nombre de una carpeta nueva y crearla. */
export function NewFolderForm({
  onCreated,
  onCancel,
}: {
  onCreated: (folder: AlbumFolder) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await createFolder(name);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      onCreated({ id: result.id, name: result.name, createdBy: null });
    });
  }

  return (
    <form onSubmit={submit} className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
      <input
        className="field h-10 min-w-0 flex-1 py-0 sm:w-64 sm:flex-none"
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={FOLDER_NAME_MAX}
        placeholder="Nombre: Viaje a Asturias"
        aria-label="Nombre de la carpeta nueva"
        autoFocus
        required
      />
      <button type="submit" className="btn btn-primary btn-sm" disabled={pending}>
        {pending ? "Creando…" : "Crear"}
      </button>
      <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>
        Cancelar
      </button>
    </form>
  );
}

/** Botón con forma de chip para crear una carpeta. */
export function NewFolderChip({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="chip min-h-10 shrink-0 border border-dashed border-teal bg-transparent px-4 text-[14px] transition-colors duration-150 hover:border-fg"
    >
      <FolderPlus size={16} aria-hidden />
      Nueva carpeta
    </button>
  );
}

/**
 * Elegir carpeta (o ninguna) entre las que hay, o crear una al momento.
 * La recién creada se muestra ya, aunque la lista del servidor tarde.
 */
export function FolderPicker({
  folders,
  value,
  onChange,
}: {
  folders: AlbumFolder[];
  value: string | null;
  onChange: (folderId: string | null) => void;
}) {
  const [added, setAdded] = useState<AlbumFolder[]>([]);
  const [creating, setCreating] = useState(false);

  const all = [...folders, ...added.filter((a) => !folders.some((f) => f.id === a.id))];

  return (
    <div className="flex flex-wrap gap-2">
      <Chip on={value === null} onClick={() => onChange(null)}>
        Sin carpeta
      </Chip>
      {all.map((f) => (
        <Chip key={f.id} on={value === f.id} onClick={() => onChange(f.id)}>
          {f.name}
        </Chip>
      ))}
      {creating ? (
        <NewFolderForm
          onCreated={(folder) => {
            setAdded((list) => [...list, folder]);
            onChange(folder.id);
            setCreating(false);
          }}
          onCancel={() => setCreating(false)}
        />
      ) : (
        <NewFolderChip onClick={() => setCreating(true)} />
      )}
    </div>
  );
}
