"use client";

// Lienzo del editor: elegir, mover, cambiar de tamaño, girar y escribir.
import { useEffect, useRef, useState } from "react";
import {
  DesignBackdrop,
  ElementContent,
  elementBox,
  textStyle,
  useFitScale,
} from "@/components/design/design-view";
import { CANVAS_H, CANVAS_W, type DesignDoc, type DesignElement } from "@/lib/design";
import {
  type Bounds,
  boundsOf,
  type EditorAction,
  type Guide,
  type Handle,
  patchEls,
  resizeBox,
  rotateTo,
  round,
  snapMove,
} from "./editor-state";

type Point = { x: number; y: number };

type Gesture =
  | {
      kind: "move";
      start: Point;
      ids: string[];
      origin: Map<string, Point>;
      box: Bounds;
      others: Bounds[];
      started: boolean;
    }
  | {
      kind: "resize";
      start: Point;
      el: DesignElement;
      handle: Handle;
    }
  | { kind: "rotate"; start: Point; el: DesignElement; center: Point }
  | { kind: "marquee"; start: Point; base: string[] };

const HANDLES: { h: Handle; left: string; top: string; cursor: string }[] = [
  { h: "nw", left: "0%", top: "0%", cursor: "nwse-resize" },
  { h: "n", left: "50%", top: "0%", cursor: "ns-resize" },
  { h: "ne", left: "100%", top: "0%", cursor: "nesw-resize" },
  { h: "e", left: "100%", top: "50%", cursor: "ew-resize" },
  { h: "se", left: "100%", top: "100%", cursor: "nwse-resize" },
  { h: "s", left: "50%", top: "100%", cursor: "ns-resize" },
  { h: "sw", left: "0%", top: "100%", cursor: "nesw-resize" },
  { h: "w", left: "0%", top: "50%", cursor: "ew-resize" },
];

const SELECT_COLOR = "#3b9eff";
const GUIDE_COLOR = "#ff4fd8";

export function EditorCanvas({
  doc,
  sel,
  dispatch,
  editing,
  onEdit,
}: {
  doc: DesignDoc;
  sel: string[];
  dispatch: (action: EditorAction) => void;
  editing: string | null;
  onEdit: (id: string | null) => void;
}) {
  const { ref, scale, size } = useFitScale<HTMLDivElement>(40);
  const contentRef = useRef<HTMLDivElement>(null);
  const [guides, setGuides] = useState<Guide[]>([]);
  const [marquee, setMarquee] = useState<Bounds | null>(null);
  const textHeights = useTextHeights(contentRef, doc, scale > 0);
  const selected = new Set(sel);
  const single = sel.length === 1 ? doc.els.find((el) => el.id === sel[0] && !el.locked) : undefined;

  function toCanvas(e: { clientX: number; clientY: number }): Point {
    const r = contentRef.current?.getBoundingClientRect();
    if (!r || !scale) return { x: 0, y: 0 };
    return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
  }

  /** Caja real (los textos pueden ser más altos de lo guardado). */
  function realBounds(el: DesignElement): Bounds {
    const node = contentRef.current?.querySelector<HTMLElement>(`[data-el="${el.id}"]`);
    return { x: el.x, y: el.y, w: el.w, h: Math.max(el.h, node?.offsetHeight ?? el.h) };
  }

  /** Sigue al puntero hasta que se suelta. */
  function track(gesture: Gesture, pointerId: number, target: Element) {
    try {
      target.setPointerCapture(pointerId);
    } catch {
      // Sin captura también funciona (el puntero no sale de la ventana).
    }
    const move = (e: PointerEvent) => onMove(gesture, e);
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      setGuides([]);
      setMarquee(null);
      if (gesture.kind === "move" && gesture.started) {
        dispatch({ type: "change", fn: patchEls(gesture.ids, round), history: false });
      }
      if (gesture.kind === "resize") {
        dispatch({ type: "change", fn: patchEls([gesture.el.id], round), history: false });
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }

  function onMove(g: Gesture, e: PointerEvent) {
    const p = toCanvas(e);
    const d = { x: p.x - g.start.x, y: p.y - g.start.y };
    if (g.kind === "move") {
      if (!g.started) {
        // Un clic sin mover no cuenta como cambio.
        if (Math.hypot(d.x, d.y) * scale < 3) return;
        g.started = true;
        dispatch({ type: "checkpoint" });
      }
      let { x: dx, y: dy } = d;
      let lines: Guide[] = [];
      if (!e.altKey) {
        const snap = snapMove(
          { ...g.box, x: g.box.x + dx, y: g.box.y + dy },
          g.others,
          6 / scale,
        );
        dx += snap.dx;
        dy += snap.dy;
        lines = snap.guides;
      }
      setGuides(lines);
      dispatch({
        type: "change",
        history: false,
        fn: patchEls(g.ids, (el) => {
          const o = g.origin.get(el.id)!;
          return { ...el, x: o.x + dx, y: o.y + dy };
        }),
      });
    } else if (g.kind === "resize") {
      const corner = g.handle.length === 2;
      const ratioByDefault = g.el.t === "image" || g.el.t === "emoji";
      const keep = corner && (ratioByDefault ? !e.shiftKey : e.shiftKey);
      const box = resizeBox(g.el, g.handle, d, keep, g.el.t === "shape" ? 2 : 16);
      dispatch({ type: "change", history: false, fn: patchEls([g.el.id], box) });
    } else if (g.kind === "rotate") {
      const rot = rotateTo(g.center, g.start, p, g.el.rot, e.shiftKey);
      dispatch({ type: "change", history: false, fn: patchEls([g.el.id], { rot }) });
    } else {
      const box = {
        x: Math.min(g.start.x, p.x),
        y: Math.min(g.start.y, p.y),
        w: Math.abs(p.x - g.start.x),
        h: Math.abs(p.y - g.start.y),
      };
      setMarquee(box);
      const hits = doc.els
        .filter((el) => !el.locked)
        .filter((el) => {
          const b = realBounds(el);
          return b.x < box.x + box.w && b.x + b.w > box.x && b.y < box.y + box.h && b.y + b.h > box.y;
        })
        .map((el) => el.id);
      dispatch({ type: "select", ids: [...new Set([...g.base, ...hits])] });
    }
  }

  function onElementDown(e: React.PointerEvent, el: DesignElement) {
    if (e.button !== 0 || editing === el.id) return;
    e.stopPropagation();
    if (editing) onEdit(null);
    let ids: string[];
    if (e.shiftKey) {
      ids = selected.has(el.id) ? sel.filter((id) => id !== el.id) : [...sel, el.id];
      dispatch({ type: "select", ids });
      if (selected.has(el.id)) return;
    } else {
      ids = selected.has(el.id) ? sel : [el.id];
      if (!selected.has(el.id)) dispatch({ type: "select", ids });
    }
    const moving = doc.els.filter((x) => ids.includes(x.id) && !x.locked);
    if (moving.length === 0) return;
    const set = new Set(moving.map((x) => x.id));
    track(
      {
        kind: "move",
        start: toCanvas(e),
        ids: [...set],
        origin: new Map(moving.map((x) => [x.id, { x: x.x, y: x.y }])),
        box: boundsOf(moving.map(realBounds)),
        others: doc.els.filter((x) => !set.has(x.id)).map(realBounds),
        started: false,
      },
      e.pointerId,
      e.currentTarget,
    );
  }

  function onBackgroundDown(e: React.PointerEvent) {
    if (e.button !== 0) return;
    if (editing) onEdit(null);
    const base = e.shiftKey ? sel : [];
    if (!e.shiftKey) dispatch({ type: "select", ids: [] });
    track({ kind: "marquee", start: toCanvas(e), base }, e.pointerId, e.currentTarget);
  }

  function onHandleDown(e: React.PointerEvent, el: DesignElement, handle: Handle | "rotate") {
    if (e.button !== 0) return;
    e.stopPropagation();
    dispatch({ type: "checkpoint" });
    const start = toCanvas(e);
    const b = realBounds(el);
    const real = { ...el, h: b.h };
    if (handle === "rotate") {
      track(
        { kind: "rotate", start, el, center: { x: el.x + el.w / 2, y: el.y + b.h / 2 } },
        e.pointerId,
        e.currentTarget,
      );
    } else {
      track({ kind: "resize", start, el: real, handle }, e.pointerId, e.currentTarget);
    }
  }

  const handleSize = scale ? 12 / scale : 12;
  const line = scale ? 1.5 / scale : 1.5;

  return (
    <div
      ref={ref}
      className="relative min-h-0 flex-1 touch-none overflow-hidden bg-[#05090a]"
      onPointerDown={onBackgroundDown}
    >
      {size && scale > 0 && (
        <div
          ref={contentRef}
          className="absolute"
          style={{
            width: CANVAS_W,
            height: CANVAS_H,
            left: (size.w - CANVAS_W * scale) / 2,
            top: (size.h - CANVAS_H * scale) / 2,
            transform: `scale(${scale})`,
            transformOrigin: "0 0",
          }}
        >
          <div className="absolute inset-0 overflow-hidden shadow-[0_0_0_1px_rgb(255_255_255/0.08),0_20px_60px_rgb(0_0_0/0.6)]">
            <DesignBackdrop bg={doc.bg} live={false} />
          </div>

          {doc.els.map((el) => {
            const isSel = selected.has(el.id);
            const isEditing = editing === el.id;
            return (
              <div
                key={el.id}
                data-el={el.id}
                style={{
                  ...elementBox(el),
                  outline: isSel ? `${line}px solid ${SELECT_COLOR}` : undefined,
                  cursor: el.locked ? undefined : isEditing ? "text" : "move",
                  pointerEvents: el.locked ? "none" : undefined,
                }}
                className={isSel || el.locked ? "" : "hover:outline-1 hover:outline-[#3b9eff]/60"}
                onPointerDown={(e) => onElementDown(e, el)}
                onDoubleClick={() => {
                  if (el.t === "text" && !el.locked) onEdit(el.id);
                }}
              >
                {isEditing && el.t === "text" ? (
                  <TextEditor el={el} dispatch={dispatch} onDone={() => onEdit(null)} />
                ) : (
                  <ElementContent el={el} live={false} />
                )}
                {el.anim && el.anim.click > 0 && (
                  <span
                    aria-hidden
                    title={`Sale en el clic ${el.anim.click}`}
                    className="pointer-events-none absolute grid place-items-center rounded-full bg-[#3b9eff] font-bold text-white"
                    style={{
                      left: -10 / scale,
                      top: -10 / scale,
                      width: 22 / scale,
                      height: 22 / scale,
                      fontSize: 12 / scale,
                      transform: el.rot ? `rotate(${-el.rot}deg)` : undefined,
                    }}
                  >
                    {el.anim.click}
                  </span>
                )}
              </div>
            );
          })}

          {/* Asas de la selección (encima de todo) */}
          {single && editing !== single.id && (
            <div
              className="pointer-events-none absolute"
              style={{
                ...elementBox(single),
                minHeight: undefined,
                height: single.t === "text" ? Math.max(single.h, textHeights[single.id] ?? 0) : single.h,
                opacity: 1,
              }}
            >
              <div
                className="absolute left-1/2"
                style={{ top: -28 / scale, height: 28 / scale, width: line, background: SELECT_COLOR }}
              />
              <button
                type="button"
                aria-label="Girar"
                className="pointer-events-auto absolute rounded-full border-white bg-[#3b9eff]"
                style={{
                  left: "50%",
                  top: -28 / scale,
                  width: handleSize * 1.2,
                  height: handleSize * 1.2,
                  borderWidth: line,
                  transform: "translate(-50%, -50%)",
                  cursor: "grab",
                }}
                onPointerDown={(e) => onHandleDown(e, single, "rotate")}
              />
              {HANDLES.filter((x) => single.t !== "text" || !["n", "s"].includes(x.h)).map((x) => (
                <button
                  key={x.h}
                  type="button"
                  aria-label="Cambiar tamaño"
                  className="pointer-events-auto absolute border-[#3b9eff] bg-white"
                  style={{
                    left: x.left,
                    top: x.top,
                    width: handleSize,
                    height: handleSize,
                    borderWidth: line,
                    transform: "translate(-50%, -50%)",
                    cursor: x.cursor,
                  }}
                  onPointerDown={(e) => onHandleDown(e, single, x.h)}
                />
              ))}
            </div>
          )}

          {guides.map((g, i) => (
            <div
              key={i}
              className="pointer-events-none absolute"
              style={
                g.axis === "x"
                  ? { left: g.at, top: -2000, height: CANVAS_H + 4000, width: line, background: GUIDE_COLOR }
                  : { top: g.at, left: -3000, width: CANVAS_W + 6000, height: line, background: GUIDE_COLOR }
              }
            />
          ))}

          {marquee && (
            <div
              className="pointer-events-none absolute bg-[#3b9eff]/10"
              style={{
                left: marquee.x,
                top: marquee.y,
                width: marquee.w,
                height: marquee.h,
                outline: `${line}px solid ${SELECT_COLOR}`,
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}

/** Alto real de cada texto (crecen hacia abajo al escribir). */
function useTextHeights(
  contentRef: React.RefObject<HTMLDivElement | null>,
  doc: DesignDoc,
  ready: boolean,
) {
  const [heights, setHeights] = useState<Record<string, number>>({});
  const textIds = doc.els
    .filter((el) => el.t === "text")
    .map((el) => el.id)
    .join(",");
  useEffect(() => {
    const root = contentRef.current;
    if (!root || !ready || !textIds) return;
    const observer = new ResizeObserver((entries) => {
      setHeights((prev) => {
        let next = prev;
        for (const entry of entries) {
          const node = entry.target as HTMLElement;
          const id = node.dataset.el;
          if (!id) continue;
          const h = node.offsetHeight;
          if (prev[id] !== h) {
            if (next === prev) next = { ...prev };
            next[id] = h;
          }
        }
        return next;
      });
    });
    for (const id of textIds.split(",")) {
      const node = root.querySelector(`[data-el="${id}"]`);
      if (node) observer.observe(node);
    }
    return () => observer.disconnect();
  }, [contentRef, textIds, ready]);
  return heights;
}

/** Escribir dentro del texto, en su sitio y con su letra. */
function TextEditor({
  el,
  dispatch,
  onDone,
}: {
  el: Extract<DesignElement, { t: "text" }>;
  dispatch: (action: EditorAction) => void;
  onDone: () => void;
}) {
  const style = textStyle(el);
  return (
    <div className="grid">
      {/* Copia invisible que da la altura al cuadro mientras se escribe */}
      <div aria-hidden style={{ ...style, visibility: "hidden", gridArea: "1 / 1" }}>
        {`${el.text} `}
      </div>
      <textarea
        ref={(node) => {
          if (node && document.activeElement !== node) {
            node.focus();
            node.select();
          }
        }}
        aria-label="Texto"
        value={el.text}
        spellCheck={false}
        onPointerDown={(e) => e.stopPropagation()}
        onChange={(e) =>
          dispatch({
            type: "change",
            key: `text:${el.id}`,
            at: e.timeStamp,
            fn: patchEls([el.id], { text: e.target.value }),
          })
        }
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            onDone();
          }
          e.stopPropagation();
        }}
        onBlur={onDone}
        style={{
          ...style,
          gridArea: "1 / 1",
          resize: "none",
          overflow: "hidden",
          background: "transparent",
          border: 0,
          outline: 0,
          padding: 0,
          margin: 0,
          width: "100%",
          caretColor: el.color,
        }}
      />
    </div>
  );
}
