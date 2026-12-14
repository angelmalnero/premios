"use client";

import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Copy,
  type LucideIcon,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { DesignThumb } from "@/components/design/design-view";
import type { DesignDoc, DesignFields } from "@/lib/design";

/** Una tarjeta del tablero, ya preparada por el editor. */
export type BoardCard = {
  key: string;
  title: string;
  /** Qué es (Premio, Pase de fotos…). */
  label: string;
  subtitle: string;
  icon: LucideIcon;
  doc: DesignDoc | null;
  fields: DesignFields | null;
  /** Abrir en otra página (editor de diapositiva o de categoría). */
  href: string | null;
  /** O abrir aquí mismo (formulario de la diapositiva). */
  onOpen?: () => void;
  onDuplicate?: () => void;
  onRemove?: () => void;
};

/** Tarjetas fijas del principio y del final: no se mueven. */
export type FixedCard = { key: string; title: string; subtitle: string; icon: LucideIcon; href: string | null };

/**
 * El guion como un tablero: cada diapositiva es una tarjeta con su miniatura
 * y las flechas enseñan por dónde sigue la gala. Se arrastra para cambiar el
 * orden (o con las flechas pequeñas de cada tarjeta, en el móvil).
 */
export function GuionBoard({
  start,
  cards,
  end,
  pending,
  onMove,
  onAddAt,
}: {
  start: FixedCard[];
  cards: BoardCard[];
  end: FixedCard[];
  pending: boolean;
  onMove: (from: number, to: number) => void;
  onAddAt: (index: number) => void;
}) {
  const [dragging, setDragging] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const total = start.length + cards.length + end.length + 1;
  const addNumber = start.length + cards.length + 1;

  return (
    <ol
      className="mt-6 grid grid-cols-2 gap-x-9 gap-y-7 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5"
      aria-label="Guion de la gala"
    >
      {start.map((c, j) => (
        <Fixed key={c.key} card={c} number={j + 1} last={j + 1 === total} />
      ))}
      {cards.map((c, i) => {
        const number = start.length + i + 1;
        const Icon = c.icon;
        const open = (
          <>
            {c.doc ? (
              <DesignThumb doc={c.doc} fields={c.fields} className="pointer-events-none" />
            ) : (
              <span className="board-placeholder grid aspect-video place-items-center p-3 text-center">
                <span>
                  <Icon size={26} aria-hidden className="mx-auto text-primary" />
                  <span className="mt-1.5 line-clamp-2 block font-serif text-[15px] leading-tight text-fg uppercase">
                    {c.title}
                  </span>
                </span>
              </span>
            )}
          </>
        );
        return (
          <li
            key={c.key}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.effectAllowed = "move";
              setDragging(i);
            }}
            onDragEnd={() => {
              setDragging(null);
              setOver(null);
            }}
            onDragOver={(e) => {
              if (dragging === null) return;
              e.preventDefault();
              setOver(i);
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (dragging !== null && dragging !== i) onMove(dragging, i);
              setDragging(null);
              setOver(null);
            }}
            className={`board-card group relative min-w-0 ${dragging === i ? "opacity-40" : ""}`}
            data-over={over === i && dragging !== i ? "" : undefined}
          >
            <div className="relative">
              <div className="board-thumb relative cursor-grab overflow-hidden rounded-md bg-surface active:cursor-grabbing">
                {c.href ? (
                  <Link href={c.href} className="block" aria-label={`Abrir «${c.title}»`} draggable={false}>
                    {open}
                  </Link>
                ) : (
                  <button type="button" className="block w-full" onClick={c.onOpen} aria-label={`Editar «${c.title}»`}>
                    {open}
                  </button>
                )}
                <span className="pointer-events-none absolute top-1.5 left-1.5 grid h-6 min-w-6 place-items-center rounded-sm bg-bg/85 px-1 font-serif text-[14px] text-primary tabular">
                  {number}
                </span>
              </div>
              {number < total && <FlowArrow />}
            </div>
            <div className="mt-2 flex items-start gap-1">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-extrabold tracking-[0.06em] text-primary uppercase">{c.label}</p>
                <p className="truncate text-[15px] font-bold text-fg">{c.title}</p>
                {c.subtitle && <p className="truncate text-[13px] text-fg-mute">{c.subtitle}</p>}
              </div>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-0.5">
              <SmallButton label="Mover antes" onClick={() => onMove(i, i - 1)} disabled={pending || i === 0}>
                <ChevronLeft size={16} aria-hidden />
              </SmallButton>
              <SmallButton
                label="Mover después"
                onClick={() => onMove(i, i + 1)}
                disabled={pending || i === cards.length - 1}
              >
                <ChevronRight size={16} aria-hidden />
              </SmallButton>
              <span className="mx-0.5 h-4 w-px bg-slate" aria-hidden />
              {c.href ? (
                <Link href={c.href} className="board-small" aria-label={`Editar «${c.title}»`} title="Editar">
                  <Pencil size={15} aria-hidden />
                </Link>
              ) : (
                <SmallButton label="Editar" onClick={() => c.onOpen?.()}>
                  <Pencil size={15} aria-hidden />
                </SmallButton>
              )}
              {c.onDuplicate && (
                <SmallButton label="Duplicar" onClick={c.onDuplicate} disabled={pending}>
                  <Copy size={15} aria-hidden />
                </SmallButton>
              )}
              <SmallButton label="Añadir una diapositiva después" onClick={() => onAddAt(i + 1)}>
                <Plus size={16} aria-hidden />
              </SmallButton>
              {c.onRemove && (
                <SmallButton label="Borrar" onClick={c.onRemove} disabled={pending} danger>
                  <Trash2 size={15} aria-hidden />
                </SmallButton>
              )}
            </div>
          </li>
        );
      })}
      <li className="relative min-w-0">
        <div className="relative">
          <button
            type="button"
            onClick={() => onAddAt(cards.length)}
            className="grid aspect-video w-full place-items-center rounded-md border-2 border-dashed border-teal text-fg-mute transition-colors duration-150 hover:border-primary hover:text-primary"
          >
            <span className="text-center">
              <Plus size={26} aria-hidden className="mx-auto" />
              <span className="mt-1 block text-[13px] font-extrabold uppercase">Añadir diapositiva</span>
            </span>
          </button>
          {addNumber < total && <FlowArrow />}
        </div>
      </li>
      {end.map((c, j) => (
        <Fixed key={c.key} card={c} number={addNumber + j + 1} last={addNumber + j + 1 === total} />
      ))}
    </ol>
  );
}

function FlowArrow() {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute top-1/2 -right-[30px] grid size-6 -translate-y-1/2 place-items-center text-primary"
    >
      <ArrowRight size={20} strokeWidth={2.5} />
    </span>
  );
}

function Fixed({ card: c, number, last }: { card: FixedCard; number: number; last: boolean }) {
  const Icon = c.icon;
  const tile = (
    <span className="grid aspect-video place-items-center rounded-md border-2 border-dashed border-slate bg-surface/40 p-3 text-center">
      <span>
        <Icon size={24} aria-hidden className="mx-auto text-teal" />
        <span className="mt-1.5 block text-[12px] font-extrabold tracking-[0.04em] text-fg-mute uppercase">Automática</span>
      </span>
    </span>
  );
  return (
    <li className="relative min-w-0">
      <div className="relative">
        {c.href ? (
          <Link href={c.href} className="block rounded-md transition-opacity duration-150 hover:opacity-80" aria-label={`Diseñar «${c.title}»`}>
            {tile}
          </Link>
        ) : (
          tile
        )}
        <span className="pointer-events-none absolute top-1.5 left-1.5 grid h-6 min-w-6 place-items-center rounded-sm bg-bg/85 px-1 font-serif text-[14px] text-teal tabular">
          {number}
        </span>
        {!last && <FlowArrow />}
      </div>
      <p className="mt-2 truncate text-[15px] font-bold text-fg">{c.title}</p>
      <p className="text-[13px] leading-snug text-fg-mute">{c.subtitle}</p>
    </li>
  );
}

function SmallButton({
  label,
  onClick,
  children,
  disabled = false,
  danger = false,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      className={`board-small ${danger ? "text-error" : ""}`}
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
    >
      {children}
    </button>
  );
}
