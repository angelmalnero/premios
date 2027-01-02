import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import {
  galaMode,
  getEditions,
  getHallOfFame,
  getPresentationData,
  getSettings,
} from "@/lib/data";
import { mascotOf } from "@/lib/characters";
import { joinNames, winnersOf } from "@/lib/gala";
import { HallOfFame } from "./hall-of-fame";
import { WinnerGrid, type WinnerCard } from "./winner-grid";

export const metadata: Metadata = { title: "Ganadores · Premios" };

function votesText(votes: number, total: number, hidden: boolean) {
  if (hidden || votes === 0) return "";
  return `${votes} ${votes === 1 ? "voto" : "votos"} de ${total}`;
}

export default async function WinnersPage() {
  const user = await requireUser();
  const isAdmin = user.role === "admin";
  const [settings, editions] = await Promise.all([getSettings(), getEditions()]);
  const mode = galaMode(settings);
  const visible = mode === "open" || isAdmin;
  // El salón de la fama es igual para todos: los ganadores de este año
  // cuentan cuando la gala ya está abierta.
  const fame = await getHallOfFame({ withCurrentResults: mode === "open" });

  let current: WinnerCard[] = [];
  let porra: string | null = null;
  if (visible) {
    const data = await getPresentationData({ withResults: true });
    current = [
      ...data.categories.map((c) => {
        const winners = winnersOf(c);
        return {
          key: c.id,
          category: c.title,
          winner: winners.length ? joinNames(winners.map((w) => w.name)) : "Desierto",
          image: winners[0]?.image ?? null,
          detail: winners.length ? votesText(winners[0].votes, c.totalVotes, c.hideVotes) : "Sin votos",
          badge: winners.length > 1 ? "Empate" : "Ganador",
          shareable: winners.length > 0,
          mascot: mascotOf(data.cast, `cat:${c.id}`),
        };
      }),
      ...data.slides
        .filter((x) => x.kind === "award")
        .map((x) => ({
          key: x.id,
          category: x.title,
          winner: x.winnerName,
          image: x.image,
          detail: "Premio especial",
          badge: "Premio especial",
          shareable: true,
          mascot: mascotOf(data.cast, `slide:${x.id}`),
        })),
    ];
    const best = data.porra[0]?.points ?? 0;
    if (best > 0) {
      porra = joinNames(data.porra.filter((p) => p.points === best).map((p) => p.name));
    }
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 pb-10 sm:px-6 md:px-[72px]">
      <section className="max-w-[900px] pt-12 pb-10 md:pt-20 md:pb-14">
        <h1 className="title-serif text-[clamp(40px,7vw,75px)] leading-[1.05]">Ganadores</h1>
        <p className="mt-5 text-[18px] leading-snug text-fg md:text-[20px]">
          {visible
            ? "El palmarés de este año. Comparte la imagen de cada premio por WhatsApp o en historias."
            : "Los ganadores de este año se verán aquí cuando termine la gala."}
        </p>
        <div className="mt-6 flex flex-wrap gap-3 empty:hidden">
          {visible && (
            <Link href="/recuerdo" className="btn btn-primary">
              Ver el recuerdo de la noche
            </Link>
          )}
          {user.isAdmin && (
            <Link href="/cartas" className="btn btn-outline">
              Cartas coleccionables
            </Link>
          )}
        </div>
        {isAdmin && mode !== "open" && (
          <p className="chip mt-5 bg-primary text-on-primary">
            Solo lo ves tú hasta que abras la gala a todos
          </p>
        )}
      </section>

      {visible && current.length > 0 && (
        <section aria-labelledby="este-ano">
          <h2 id="este-ano" className="text-[32px] leading-none font-extrabold uppercase">
            {settings.eventName}
          </h2>
          {porra && (
            <p className="mt-3 text-[18px] text-fg">
              Pitoniso del año: <b className="text-primary">{porra}</b>
            </p>
          )}
          <WinnerGrid eventName={settings.eventName} cards={current} />
        </section>
      )}

      <section className={visible && current.length > 0 ? "mt-20" : ""} aria-labelledby="salon">
        <h2 id="salon" className="text-[32px] leading-none font-extrabold uppercase">
          Salón de la fama
        </h2>
        <p className="mt-3 max-w-[62ch] text-[17px] text-fg-mute">
          Premios y nominaciones de todas las ediciones.
          {mode !== "open" && " Los ganadores de este año se suman cuando termine la gala."}
        </p>
        <HallOfFame entries={fame} />
      </section>

      {editions.length > 0 && (
        <section className="mt-20" aria-labelledby="anteriores">
          <h2 id="anteriores" className="text-[32px] leading-none font-extrabold uppercase">
            Ediciones anteriores
          </h2>
          <div className="mt-8 space-y-16">
            {editions.map((e) => (
              <article key={e.id} aria-labelledby={`edicion-${e.id}`}>
                <h3 id={`edicion-${e.id}`} className="title-serif text-[clamp(32px,4vw,48px)] leading-none">
                  {e.name}
                </h3>
                {e.data.porraWinner && (
                  <p className="mt-3 text-[17px] text-fg-mute">
                    Pitoniso del año: <b className="text-fg">{e.data.porraWinner}</b>
                  </p>
                )}
                <WinnerGrid
                  eventName={e.name}
                  cards={[
                    ...e.data.categories.map((c, i) => ({
                      key: `${e.id}-c${i}`,
                      category: c.title,
                      winner: c.winners.length ? joinNames(c.winners.map((w) => w.name)) : "Desierto",
                      image: c.winners[0]?.image ?? null,
                      detail: c.winners.length
                        ? votesText(c.winners[0].votes, c.totalVotes, c.hideVotes)
                        : "Sin votos",
                      badge: c.winners.length > 1 ? "Empate" : "Ganador",
                      shareable: c.winners.length > 0,
                      mascot: c.mascot ?? null,
                    })),
                    ...e.data.awards.map((a, i) => ({
                      key: `${e.id}-a${i}`,
                      category: a.title,
                      winner: a.winnerName,
                      image: a.image,
                      detail: "Premio especial",
                      badge: "Premio especial",
                      shareable: true,
                      mascot: a.mascot ?? null,
                    })),
                  ]}
                />
              </article>
            ))}
          </div>
        </section>
      )}

    </div>
  );
}
