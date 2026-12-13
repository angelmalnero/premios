import { zip, type Zippable } from "fflate";

/** Nombre de archivo sin caracteres que Windows no acepta. */
function safeName(name: string) {
  return name.replace(/[\\/:*?"<>|]+/g, "-").trim() || "fotos";
}

/**
 * Descarga varias fotos del álbum en un .zip. Las fotos ya van comprimidas,
 * así que el zip solo las junta (sin volver a comprimir).
 */
export async function downloadPhotosZip(
  name: string,
  photos: { full: string; takenAt: string }[],
  onProgress: (done: number, total: number) => void,
) {
  const files: Zippable = {};
  const queue = [...photos.entries()];
  let done = 0;

  async function worker() {
    while (queue.length) {
      const [i, photo] = queue.shift()!;
      const response = await fetch(photo.full);
      if (!response.ok) throw new Error("No se pudo descargar una de las fotos.");
      const type = response.headers.get("content-type") ?? "";
      const extension = type.includes("webp") ? "webp" : type.includes("png") ? "png" : "jpg";
      const day = photo.takenAt.slice(0, 10);
      files[`${String(i + 1).padStart(3, "0")}-${day}.${extension}`] = new Uint8Array(
        await response.arrayBuffer(),
      );
      done += 1;
      onProgress(done, photos.length);
    }
  }

  await Promise.all([worker(), worker(), worker(), worker()]);

  const data = await new Promise<Uint8Array>((resolve, reject) =>
    zip(files, { level: 0 }, (error, out) => (error ? reject(error) : resolve(out))),
  );
  const url = URL.createObjectURL(new Blob([data as BlobPart], { type: "application/zip" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${safeName(name)}.zip`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
