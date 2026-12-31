// Hojas A4 para imprimir cartas a tamaño real: un PDF hecho en el navegador,
// con las cartas como JPEG y marcas finas para recortar.

/** Milímetros. */
const PAGE = { w: 210, h: 297 };
/** La medida de las cartas TOTY: 5,6 × 7,82 cm, con la proporción 63 : 88. */
const CARD = { w: 56, h: 78.2 };
const GAP = 3;
const COLS = 3;
const ROWS = 3;
export const PER_SHEET = COLS * ROWS;

const LEFT = (PAGE.w - COLS * CARD.w - (COLS - 1) * GAP) / 2;
const TOP = (PAGE.h - ROWS * CARD.h - (ROWS - 1) * GAP) / 2;
const pt = (mm: number) => ((mm * 72) / 25.4).toFixed(2);

export type PrintImage = { jpeg: Uint8Array; w: number; h: number };

/** `order` dice qué imagen va en cada hueco, así una repetida pesa una sola vez. */
export function makeCardSheets(images: PrintImage[], order: number[]): Blob {
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let size = 0;
  const push = (data: Uint8Array | string) => {
    const bytes = typeof data === "string" ? encoder.encode(data) : data;
    parts.push(bytes);
    size += bytes.length;
  };
  const object = (id: number, head: string, stream?: Uint8Array) => {
    offsets[id] = size;
    push(`${id} 0 obj\n${head}\n`);
    if (stream) {
      push("stream\n");
      push(stream);
      push("\nendstream\n");
    }
    push("endobj\n");
  };

  const sheets = Math.ceil(order.length / PER_SHEET);
  const imageId = (i: number) => 3 + i;
  const pageId = (i: number) => 3 + images.length + i * 2;
  push("%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n");
  object(1, "<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>");
  object(2, `<< /Type /Pages /Count ${sheets} /Kids [${Array.from({ length: sheets }, (_, i) => `${pageId(i)} 0 R`).join(" ")}] >>`);
  images.forEach((img, i) =>
    object(
      imageId(i),
      `<< /Type /XObject /Subtype /Image /Width ${img.w} /Height ${img.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.jpeg.length} >>`,
      img.jpeg,
    ),
  );
  for (let s = 0; s < sheets; s++) {
    const slots = order.slice(s * PER_SHEET, (s + 1) * PER_SHEET);
    let draw = "0.25 w 0.55 G\n";
    slots.forEach((image, i) => {
      const x = LEFT + (i % COLS) * (CARD.w + GAP);
      const y = PAGE.h - TOP - CARD.h - Math.floor(i / COLS) * (CARD.h + GAP);
      draw += `q ${pt(CARD.w)} 0 0 ${pt(CARD.h)} ${pt(x)} ${pt(y)} cm /I${image} Do Q\n`;
      // Marcas en las cuatro esquinas, por fuera de la carta.
      for (const [cx, dx] of [[x, -1], [x + CARD.w, 1]]) {
        for (const [cy, dy] of [[y, -1], [y + CARD.h, 1]]) {
          draw += `${pt(cx + dx * 0.3)} ${pt(cy)} m ${pt(cx + dx * 1.4)} ${pt(cy)} l S\n`;
          draw += `${pt(cx)} ${pt(cy + dy * 0.3)} m ${pt(cx)} ${pt(cy + dy * 1.4)} l S\n`;
        }
      }
    });
    const content = encoder.encode(draw);
    const used = [...new Set(slots)].map((i) => `/I${i} ${imageId(i)} 0 R`).join(" ");
    object(
      pageId(s),
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pt(PAGE.w)} ${pt(PAGE.h)}] /Resources << /XObject << ${used} >> >> /Contents ${pageId(s) + 1} 0 R >>`,
    );
    object(pageId(s) + 1, `<< /Length ${content.length} >>`, content);
  }
  const start = size;
  const total = offsets.length;
  push(`xref\n0 ${total}\n0000000000 65535 f \n`);
  for (let i = 1; i < total; i++) push(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  push(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`);
  return new Blob(parts as BlobPart[], { type: "application/pdf" });
}
