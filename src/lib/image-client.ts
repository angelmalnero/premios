// Utilidades de imagen que corren en el navegador antes de subir nada.

async function encode(canvas: HTMLCanvasElement, quality: number) {
  const webp = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/webp", quality),
  );
  if (webp?.type === "image/webp") return webp;
  const jpeg = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", quality),
  );
  if (!jpeg) throw new Error("encode");
  return jpeg;
}

function draw(bitmap: ImageBitmap, maxSide: number) {
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function decode(file: File) {
  return createImageBitmap(file, { imageOrientation: "from-image" });
}

/** Reduce una foto (WebP, o JPEG si el navegador no sabe hacer WebP). */
export async function compressImage(file: File, maxSide = 1400, quality = 0.85) {
  const bitmap = await decode(file);
  try {
    return await encode(draw(bitmap, maxSide), quality);
  } finally {
    bitmap.close();
  }
}

/** Lo que se intenta que pese cada foto grande, para que quepan 3.000 en 1 GB. */
const FULL_TARGET = 300 * 1024;
const THUMB_TARGET = 60 * 1024;

/** Prepara una foto del álbum: versión grande, miniatura y fecha. */
export async function prepareAlbumPhoto(file: File) {
  const [bitmap, takenAt] = await Promise.all([decode(file), readTakenAt(file)]);
  try {
    // Se baja calidad y tamaño solo si hace falta.
    let big = draw(bitmap, 1440);
    let full = await encode(big, 0.78);
    if (full.size > FULL_TARGET) full = await encode(big, 0.66);
    if (full.size > FULL_TARGET) {
      big = draw(bitmap, 1200);
      full = await encode(big, 0.62);
    }

    let thumb = await encode(draw(bitmap, 480), 0.72);
    if (thumb.size > THUMB_TARGET) thumb = await encode(draw(bitmap, 400), 0.6);

    return { full, thumb, width: big.width, height: big.height, takenAt };
  } finally {
    bitmap.close();
  }
}

/**
 * Fecha en que se hizo la foto: la del EXIF de la cámara si la hay; si no,
 * la fecha del archivo. Así el álbum se ordena solo.
 */
export async function readTakenAt(file: File): Promise<Date> {
  const fallback = new Date(file.lastModified || Date.now());
  try {
    return (await readExifDate(file)) ?? fallback;
  } catch {
    return fallback;
  }
}

async function readExifDate(file: File): Promise<Date | null> {
  if (!/jpe?g/i.test(file.type)) return null;
  const view = new DataView(await file.slice(0, 256 * 1024).arrayBuffer());
  if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) return null;

  let offset = 2;
  while (offset + 10 <= view.byteLength) {
    const marker = view.getUint16(offset);
    if ((marker & 0xff00) !== 0xff00) return null;
    const length = view.getUint16(offset + 2);
    // APP1 con cabecera "Exif"
    if (marker === 0xffe1 && view.getUint32(offset + 4) === 0x45786966) {
      return parseTiffDate(view, offset + 10);
    }
    offset += 2 + length;
  }
  return null;
}

function parseTiffDate(view: DataView, start: number): Date | null {
  if (start + 8 > view.byteLength) return null;
  const little = view.getUint16(start) === 0x4949;
  const inRange = (o: number, n: number) => start + o + n <= view.byteLength;
  const u16 = (o: number) => view.getUint16(start + o, little);
  const u32 = (o: number) => view.getUint32(start + o, little);

  const findTag = (ifd: number, tag: number) => {
    if (!inRange(ifd, 2)) return null;
    const entries = u16(ifd);
    for (let i = 0; i < entries; i++) {
      const entry = ifd + 2 + i * 12;
      if (!inRange(entry, 12)) return null;
      if (u16(entry) === tag) return entry;
    }
    return null;
  };

  const ascii = (entry: number) => {
    const at = u32(entry + 8);
    let text = "";
    for (let i = 0; i < 19 && inRange(at + i, 1); i++) {
      const c = view.getUint8(start + at + i);
      if (!c) break;
      text += String.fromCharCode(c);
    }
    return text;
  };

  const ifd0 = u32(4);
  let text: string | null = null;
  const exifPointer = findTag(ifd0, 0x8769);
  if (exifPointer !== null) {
    const exif = u32(exifPointer + 8);
    const entry = findTag(exif, 0x9003) ?? findTag(exif, 0x9004);
    if (entry !== null) text = ascii(entry);
  }
  if (!text) {
    const entry = findTag(ifd0, 0x0132);
    if (entry !== null) text = ascii(entry);
  }

  const m = text && /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/.exec(text);
  if (!m) return null;
  const date = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
  return Number.isNaN(date.getTime()) || date.getFullYear() < 1990 ? null : date;
}
