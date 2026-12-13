// Estado del editor: el diseño, lo seleccionado y el historial para deshacer.
import {
  CANVAS_H,
  CANVAS_W,
  type DesignDoc,
  type DesignElement,
  MAX_ELEMENTS,
  newElementId,
} from "@/lib/design";

const HISTORY = 100;
/** Cambios seguidos del mismo campo (escribir, arrastrar un deslizador) cuentan como uno. */
const MERGE_MS = 700;

export type EditorState = {
  doc: DesignDoc;
  sel: string[];
  past: DesignDoc[];
  future: DesignDoc[];
  /** Último cambio con historial, para juntar los seguidos. */
  lastKey: string | null;
  lastAt: number;
};

export type EditorAction =
  /** Cambia el diseño. `key`: junta cambios seguidos; `history: false`: no se apunta (arrastrando). */
  | { type: "change"; fn: (doc: DesignDoc) => DesignDoc; key?: string; at?: number; history?: boolean }
  /** Apunta el estado actual en el historial (antes de arrastrar). */
  | { type: "checkpoint" }
  | { type: "select"; ids: string[] }
  | { type: "undo" }
  | { type: "redo" };

export function initEditor(doc: DesignDoc): EditorState {
  return { doc, sel: [], past: [], future: [], lastKey: null, lastAt: 0 };
}

function push(state: EditorState): Pick<EditorState, "past" | "future"> {
  return { past: [...state.past.slice(-(HISTORY - 1)), state.doc], future: [] };
}

export function editorReducer(state: EditorState, action: EditorAction): EditorState {
  switch (action.type) {
    case "change": {
      const doc = action.fn(state.doc);
      if (doc === state.doc) return state;
      const ids = new Set(doc.els.map((el) => el.id));
      const sel = state.sel.filter((id) => ids.has(id));
      if (action.history === false) return { ...state, doc, sel };
      const at = action.at ?? 0;
      const merge = action.key && action.key === state.lastKey && at - state.lastAt < MERGE_MS;
      return {
        ...state,
        ...(merge ? { future: [] } : push(state)),
        doc,
        sel,
        lastKey: action.key ?? null,
        lastAt: at,
      };
    }
    case "checkpoint":
      return { ...state, ...push(state), lastKey: null };
    case "select":
      return { ...state, sel: action.ids };
    case "undo": {
      const prev = state.past.at(-1);
      if (!prev) return state;
      return {
        ...state,
        doc: prev,
        past: state.past.slice(0, -1),
        future: [state.doc, ...state.future],
        sel: state.sel.filter((id) => prev.els.some((el) => el.id === id)),
        lastKey: null,
      };
    }
    case "redo": {
      const next = state.future[0];
      if (!next) return state;
      return {
        ...state,
        doc: next,
        past: [...state.past, state.doc],
        future: state.future.slice(1),
        sel: state.sel.filter((id) => next.els.some((el) => el.id === id)),
        lastKey: null,
      };
    }
  }
}

/* ───── Cambios típicos ───── */

export function patchEls(ids: string[], patch: Partial<DesignElement> | ((el: DesignElement) => DesignElement)) {
  const set = new Set(ids);
  return (doc: DesignDoc): DesignDoc => ({
    ...doc,
    els: doc.els.map((el) =>
      set.has(el.id) ? (typeof patch === "function" ? patch(el) : ({ ...el, ...patch } as DesignElement)) : el,
    ),
  });
}

export function addEl(el: Omit<DesignElement, "id">) {
  return (doc: DesignDoc): DesignDoc =>
    doc.els.length >= MAX_ELEMENTS ? doc : { ...doc, els: [...doc.els, { ...el, id: newElementId() } as DesignElement] };
}

export function removeEls(ids: string[]) {
  const set = new Set(ids);
  return (doc: DesignDoc): DesignDoc => ({ ...doc, els: doc.els.filter((el) => !set.has(el.id) || el.locked) });
}

/** Copia elementos (desplazados un poco). Devuelve el diseño y los ids nuevos. */
export function cloneEls(doc: DesignDoc, els: DesignElement[], offset = 24) {
  const room = MAX_ELEMENTS - doc.els.length;
  const copies = els.slice(0, Math.max(0, room)).map(
    (el) => ({ ...el, id: newElementId(), x: el.x + offset, y: el.y + offset, locked: false }) as DesignElement,
  );
  return { doc: { ...doc, els: [...doc.els, ...copies] }, ids: copies.map((c) => c.id) };
}

/** Capas: al frente, adelante, atrás, al fondo. */
export function reorder(ids: string[], where: "front" | "forward" | "backward" | "back") {
  const set = new Set(ids);
  return (doc: DesignDoc): DesignDoc => {
    const els = [...doc.els];
    if (where === "front" || where === "back") {
      const picked = els.filter((el) => set.has(el.id));
      const rest = els.filter((el) => !set.has(el.id));
      return { ...doc, els: where === "front" ? [...rest, ...picked] : [...picked, ...rest] };
    }
    if (where === "forward") {
      for (let i = els.length - 2; i >= 0; i--) {
        if (set.has(els[i].id) && !set.has(els[i + 1].id)) [els[i], els[i + 1]] = [els[i + 1], els[i]];
      }
    } else {
      for (let i = 1; i < els.length; i++) {
        if (set.has(els[i].id) && !set.has(els[i - 1].id)) [els[i], els[i - 1]] = [els[i - 1], els[i]];
      }
    }
    return { ...doc, els };
  };
}

export type Bounds = { x: number; y: number; w: number; h: number };

/** Caja que rodea a varios elementos (sin contar el giro). */
export function boundsOf(els: { x: number; y: number; w: number; h: number }[]): Bounds {
  const x = Math.min(...els.map((e) => e.x));
  const y = Math.min(...els.map((e) => e.y));
  const r = Math.max(...els.map((e) => e.x + e.w));
  const b = Math.max(...els.map((e) => e.y + e.h));
  return { x, y, w: r - x, h: b - y };
}

/** Alinear varios entre sí, o uno con la diapositiva. */
export function align(ids: string[], how: "left" | "hcenter" | "right" | "top" | "vcenter" | "bottom") {
  return (doc: DesignDoc): DesignDoc => {
    const picked = doc.els.filter((el) => ids.includes(el.id));
    if (picked.length === 0) return doc;
    const area = picked.length === 1 ? { x: 0, y: 0, w: CANVAS_W, h: CANVAS_H } : boundsOf(picked);
    return patchEls(ids, (el) => {
      switch (how) {
        case "left":
          return { ...el, x: area.x };
        case "hcenter":
          return { ...el, x: Math.round(area.x + (area.w - el.w) / 2) };
        case "right":
          return { ...el, x: area.x + area.w - el.w };
        case "top":
          return { ...el, y: area.y };
        case "vcenter":
          return { ...el, y: Math.round(area.y + (area.h - el.h) / 2) };
        case "bottom":
          return { ...el, y: area.y + area.h - el.h };
      }
    })(doc);
  };
}

/* ───── Geometría al arrastrar ───── */

export type Guide = { axis: "x" | "y"; at: number };

/**
 * Imanes: si un borde o el centro de lo que se mueve queda cerca de un borde
 * o centro de la diapositiva o de otro elemento, se pega.
 */
export function snapMove(box: Bounds, others: Bounds[], threshold: number) {
  const xs = [0, CANVAS_W / 2, CANVAS_W];
  const ys = [0, CANVAS_H / 2, CANVAS_H];
  for (const o of others) {
    xs.push(o.x, o.x + o.w / 2, o.x + o.w);
    ys.push(o.y, o.y + o.h / 2, o.y + o.h);
  }
  const best = (points: number[], targets: number[]) => {
    let pick: { d: number; at: number } | null = null;
    for (const p of points) {
      for (const t of targets) {
        const d = t - p;
        if (Math.abs(d) <= threshold && (!pick || Math.abs(d) < Math.abs(pick.d))) pick = { d, at: t };
      }
    }
    return pick;
  };
  const sx = best([box.x, box.x + box.w / 2, box.x + box.w], xs);
  const sy = best([box.y, box.y + box.h / 2, box.y + box.h], ys);
  const guides: Guide[] = [];
  if (sx) guides.push({ axis: "x", at: sx.at });
  if (sy) guides.push({ axis: "y", at: sy.at });
  return { dx: sx?.d ?? 0, dy: sy?.d ?? 0, guides };
}

export type Handle = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

/**
 * Nuevo tamaño al tirar de un asa, con el lado contrario quieto (también si
 * el elemento está girado).
 */
export function resizeBox(
  start: { x: number; y: number; w: number; h: number; rot: number },
  handle: Handle,
  delta: { x: number; y: number },
  keepRatio: boolean,
  min = 8,
) {
  const rad = (start.rot * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  // El movimiento, en los ejes del propio elemento.
  const lx = delta.x * cos + delta.y * sin;
  const ly = -delta.x * sin + delta.y * cos;
  const sx = handle.includes("e") ? 1 : handle.includes("w") ? -1 : 0;
  const sy = handle.includes("s") ? 1 : handle.includes("n") ? -1 : 0;

  let w = Math.max(min, start.w + sx * lx);
  let h = Math.max(min, start.h + sy * ly);
  if (keepRatio && sx !== 0 && sy !== 0) {
    const ratio = start.w / start.h;
    if (w / start.w > h / start.h) h = w / ratio;
    else w = h * ratio;
  }
  if (sx === 0) w = start.w;
  if (sy === 0) h = start.h;

  // El punto contrario al asa no se mueve.
  const cx = start.x + start.w / 2;
  const cy = start.y + start.h / 2;
  const ax = (-sx * start.w) / 2;
  const ay = (-sy * start.h) / 2;
  const anchorX = cx + ax * cos - ay * sin;
  const anchorY = cy + ax * sin + ay * cos;
  const bx = (sx * w) / 2;
  const by = (sy * h) / 2;
  const ncx = anchorX + bx * cos - by * sin;
  const ncy = anchorY + bx * sin + by * cos;
  return { x: ncx - w / 2, y: ncy - h / 2, w, h };
}

/** Giro desde el centro; con Mayúsculas, de 15 en 15 grados. */
export function rotateTo(
  center: { x: number; y: number },
  from: { x: number; y: number },
  to: { x: number; y: number },
  startRot: number,
  stepped: boolean,
) {
  const a0 = Math.atan2(from.y - center.y, from.x - center.x);
  const a1 = Math.atan2(to.y - center.y, to.x - center.x);
  let rot = startRot + ((a1 - a0) * 180) / Math.PI;
  rot = ((((rot + 180) % 360) + 360) % 360) - 180;
  if (stepped) rot = Math.round(rot / 15) * 15;
  else {
    // Se queda recto si pasa cerca.
    for (const r of [-180, -90, 0, 90, 180]) if (Math.abs(rot - r) < 3) rot = r;
  }
  return Math.round(rot * 10) / 10;
}

export function round(el: DesignElement): DesignElement {
  return { ...el, x: Math.round(el.x), y: Math.round(el.y), w: Math.round(el.w), h: Math.round(el.h) };
}
