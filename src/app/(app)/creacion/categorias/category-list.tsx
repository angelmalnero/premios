"use client";

import { GripVertical } from "lucide-react";
import { Reorder, useDragControls } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { reorderCategories } from "@/app/actions/admin";
import { AwardImage } from "@/components/award-image";
import { plural } from "@/lib/format";
import { TIER_INFO } from "@/lib/tiers";
import { CategoryRowActions } from "../panels";

export type CategoryRow = {
  id: string;
  title: string;
  thumb: string | null;
  nomineeCount: number;
  voteCount: number;
  liveVote: boolean;
  hideVotes: boolean;
  revealStyle: string;
  tier: string;
};

/** Lista de categorías: se ordena arrastrando desde el asa (también en el móvil). */
export function CategoryList({ rows, voters }: { rows: CategoryRow[]; voters: number }) {
  const [order, setOrder] = useState(rows);
  const [seen, setSeen] = useState(rows);
  if (seen !== rows) {
    setSeen(rows);
    setOrder(rows);
  }
  const orderRef = useRef(order);
  useEffect(() => {
    orderRef.current = order;
  });
  const [, startTransition] = useTransition();

  function commit(next: CategoryRow[]) {
    if (next.map((r) => r.id).join() === rows.map((r) => r.id).join()) return;
    startTransition(async () => {
      const result = await reorderCategories(next.map((r) => r.id));
      if (!result.ok) {
        toast.error(result.error);
        setOrder(rows);
      }
    });
  }

  function nudge(i: number, by: -1 | 1) {
    const j = i + by;
    if (j < 0 || j >= order.length) return;
    const next = [...order];
    [next[i], next[j]] = [next[j], next[i]];
    setOrder(next);
    commit(next);
  }

  return (
    <Reorder.Group
      as="ol"
      axis="y"
      values={order}
      onReorder={(next: CategoryRow[]) => {
        orderRef.current = next;
        setOrder(next);
      }}
      className="space-y-3"
      aria-label="Categorías, en el orden de la votación"
    >
      {order.map((c, i) => (
        <Row
          key={c.id}
          row={c}
          index={i}
          count={order.length}
          voters={voters}
          onDrop={() => commit(orderRef.current)}
          onNudge={(by) => nudge(i, by)}
        />
      ))}
    </Reorder.Group>
  );
}

function Row({
  row: c,
  index,
  count,
  voters,
  onDrop,
  onNudge,
}: {
  row: CategoryRow;
  index: number;
  count: number;
  voters: number;
  onDrop: () => void;
  onNudge: (by: -1 | 1) => void;
}) {
  const controls = useDragControls();
  return (
    <Reorder.Item
      as="li"
      value={c}
      dragListener={false}
      dragControls={controls}
      onDragEnd={onDrop}
      className="relative flex items-center gap-2 rounded-md bg-surface py-3 pr-3 pl-1 sm:gap-4 sm:py-4 sm:pr-5 sm:pl-2"
      whileDrag={{ scale: 1.02, boxShadow: "0 12px 40px 0 rgb(0 0 0 / 0.45)", zIndex: 5 }}
    >
      <button
        type="button"
        className="grid h-12 w-8 shrink-0 cursor-grab touch-none place-items-center rounded-sm text-fg-mute hover:bg-surface-deep hover:text-fg active:cursor-grabbing"
        onPointerDown={(e) => controls.start(e)}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp" && index > 0) {
            e.preventDefault();
            onNudge(-1);
          } else if (e.key === "ArrowDown" && index < count - 1) {
            e.preventDefault();
            onNudge(1);
          }
        }}
        aria-label={`Mover «${c.title}», puesto ${index + 1} de ${count}. Usa las flechas arriba y abajo.`}
      >
        <GripVertical size={20} aria-hidden />
      </button>
      <span className="award-media relative block size-14 shrink-0 overflow-hidden rounded-sm sm:size-20">
        <AwardImage src={c.thumb} name={c.title} />
      </span>
      <div className="min-w-0 flex-1">
        <Link
          href={`/creacion/categorias/${c.id}`}
          className="block truncate text-[18px] leading-tight font-extrabold text-fg uppercase hover:text-primary sm:text-[20px]"
        >
          {c.title}
        </Link>
        <p className="mt-1 text-[14px] text-fg-mute sm:text-[15px]">
          {c.nomineeCount === 0 ? (
            <span className="font-bold text-error">Sin nominados: no sale en la votación.</span>
          ) : (
            <>
              {plural(c.nomineeCount, "nominado", "nominados")}.{" "}
              {c.liveVote ? "Se vota en directo en la gala." : `Han votado ${c.voteCount} de ${voters}.`}
            </>
          )}
        </p>
        {(c.tier !== "other" || c.liveVote || c.hideVotes || c.revealStyle !== "eliminate") && (
          <p className="mt-1.5 flex flex-wrap gap-1.5">
            {c.tier === "main" && <span className="chip bg-primary text-on-primary">Principal</span>}
            {c.tier === "minor" && <span className="chip bg-surface-deep text-teal">{TIER_INFO.minor.name}</span>}
            {c.liveVote && <span className="chip bg-primary text-on-primary">En directo</span>}
            {c.hideVotes && <span className="chip bg-surface-deep text-fg">Votos ocultos</span>}
            {c.revealStyle === "direct" && <span className="chip bg-surface-deep text-fg">Ganador directo</span>}
            {c.revealStyle === "podium" && <span className="chip bg-surface-deep text-fg">Podio</span>}
          </p>
        )}
        {!c.liveVote && c.nomineeCount > 0 && (
          <div className="mt-2.5 h-1.5 max-w-[260px] overflow-hidden rounded-full bg-slate">
            <div
              className="h-full origin-left rounded-full bg-primary"
              style={{ transform: `scaleX(${voters ? c.voteCount / voters : 0})` }}
            />
          </div>
        )}
      </div>
      <CategoryRowActions id={c.id} title={c.title} hasVotes={c.voteCount > 0} />
    </Reorder.Item>
  );
}
