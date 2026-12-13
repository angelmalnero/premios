import { ChevronDown, Trophy } from "lucide-react";
import { Avatar } from "@/components/avatar";
import type { FameEntry } from "@/lib/data";
import { plural } from "@/lib/format";

/** Clasificación de siempre: premios y nominaciones de todas las ediciones. */
export function HallOfFame({ entries }: { entries: FameEntry[] }) {
  if (entries.length === 0) {
    return (
      <p className="mt-6 rounded-md bg-surface p-6 text-[17px] text-fg-mute">
        Aquí saldrá quién acumula más premios y nominaciones en cuanto haya
        nominados.
      </p>
    );
  }

  const ranked = rank(entries);

  return (
    <ol className="mt-8 space-y-2">
      {ranked.map((e) => (
        <li key={e.key}>
          <details className="fame-row group rounded-md bg-surface">
            <summary className="grid cursor-pointer grid-cols-[2.2em_auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 sm:gap-4 sm:px-5">
              <span
                className={`text-right font-serif text-[24px] leading-none tabular ${
                  e.place <= 3 && e.wins.length > 0 ? "text-primary" : "text-fg-mute"
                }`}
              >
                {e.place}
              </span>
              <Avatar name={e.name} size={40} />
              <span className="min-w-0">
                <span className="flex flex-wrap items-baseline gap-x-2">
                  <span className="truncate text-[17px] font-extrabold text-fg uppercase">{e.name}</span>
                  {!e.member && <span className="text-[13px] text-fg-mute">De fuera del grupo</span>}
                </span>
                <span className="block text-[14px] text-fg-mute">
                  {[
                    plural(e.nominations, "nominación", "nominaciones"),
                    plural(e.editions, "edición", "ediciones"),
                  ].join(". ")}
                </span>
              </span>
              <span className="flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 font-serif text-[26px] leading-none tabular ${
                    e.wins.length ? "text-primary" : "text-fg-faint"
                  }`}
                  aria-label={plural(e.wins.length, "premio", "premios")}
                >
                  <Trophy size={18} aria-hidden />
                  {e.wins.length}
                </span>
                <ChevronDown
                  size={18}
                  className="text-fg-mute transition-transform duration-200 group-open:rotate-180"
                  aria-hidden
                />
              </span>
            </summary>
            <div className="border-t border-slate px-4 pt-3 pb-4 sm:px-5">
              {e.wins.length > 0 ? (
                <ul className="space-y-1.5">
                  {e.wins.map((w, i) => (
                    <li key={i} className="flex flex-wrap items-baseline gap-x-2 text-[16px]">
                      <span className="font-bold text-fg">{w.title}</span>
                      <span className="text-fg-mute">{w.edition}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[15px] text-fg-mute">
                  Todavía sin premio. {plural(e.nominations, "nominación", "nominaciones")} y
                  sumando.
                </p>
              )}
            </div>
          </details>
        </li>
      ))}
    </ol>
  );
}

/** Mismo puesto para quien empata en premios y nominaciones. */
function rank(entries: FameEntry[]) {
  const places: number[] = [];
  entries.forEach((e, i) => {
    const prev = entries[i - 1];
    const tied = prev && prev.wins.length === e.wins.length && prev.nominations === e.nominations;
    places.push(tied ? places[i - 1] : i + 1);
  });
  return entries.map((e, i) => ({ ...e, place: places[i] }));
}
