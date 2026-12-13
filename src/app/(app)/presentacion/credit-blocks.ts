import type { AutoCredit, CreditBlock, CreditPlace } from "@/lib/credits";
import { plural } from "@/lib/format";
import { joinNames, winnersOf } from "@/lib/gala";
import { type CreditStats, imageUrl, type ShowData } from "@/lib/types";

/** Un bloque tuyo tal como sale en pantalla. */
export function toBlock(b: CreditBlock): Block {
  if (b.kind === "sponsors") {
    const logos = (b.logos?.length ? b.logos : b.lines.map((name) => ({ name, imageId: null }))).map((l) => ({
      name: l.name,
      image: l.imageId ? imageUrl(l.imageId) : null,
    }));
    return { kind: "sponsors", role: b.role, lines: logos.map((l) => l.name), logos };
  }
  return { kind: b.kind, role: b.role, lines: b.lines };
}

/** Qué sale en los créditos finales y en qué orden (sin nada de pantalla). */

export type Block =
  | { kind: "lines"; role: string; lines: string[]; wide?: boolean }
  | { kind: "sponsors"; role: string; lines: string[]; logos: { name: string; image: string | null }[] }
  | { kind: "joke"; role: string; lines: string[] }
  | { kind: "winners"; role: string; rows: { title: string; name: string; image: string | null; quote: string | null }[] }
  | { kind: "bloopers"; role: string; photos: { photo: string; n: number }[] };

export const DEMO_STATS: CreditStats = {
  senders: [
    { name: "Pepe", emoji: "😂", n: 47 },
    { name: "Lucía", emoji: "🔥", n: 21 },
  ],
  totalReactions: 312,
  moments: [],
  tagged: { name: "Marta", n: 40 },
  bloopers: [],
};

/** Cifras locas: quién mandó más de cada emoji, quién sumó más votos… */
function nightFacts(
  data: ShowData,
  stats: CreditStats | null,
  labels: Map<string, string>,
  ranking: CreditRanking,
  quizBoard: QuizBoard,
) {
  const facts: string[] = [];
  const quizTop = quizBoard[0];
  if (quizTop && quizTop.points > 0) facts.push(`Campeón del quiz: ${quizTop.name}, con ${quizTop.points} puntos`);
  for (const s of stats?.senders ?? []) facts.push(`${s.name} mandó ${s.n} ${s.emoji}`);
  if (stats && stats.totalReactions > 0) facts.push(`${stats.totalReactions} reacciones desde los móviles`);
  const moment = stats?.moments.find((m) => labels.has(m.key));
  if (moment) facts.push(`Lo que más se celebró: ${labels.get(moment.key)} (${plural(moment.n, "reacción", "reacciones")})`);

  const votes = new Map<string, number>();
  const nominations = new Map<string, number>();
  for (const c of data.categories) {
    for (const n of c.nominees) {
      votes.set(n.name, (votes.get(n.name) ?? 0) + n.votes);
      nominations.set(n.name, (nominations.get(n.name) ?? 0) + 1);
    }
  }
  const mostVoted = [...votes].sort((a, b) => b[1] - a[1])[0];
  if (mostVoted && mostVoted[1] > 1) facts.push(`${mostVoted[0]} se llevó ${mostVoted[1]} votos en toda la noche`);
  const mostNominated = [...nominations].sort((a, b) => b[1] - a[1])[0];
  if (mostNominated && mostNominated[1] > 1) facts.push(`${mostNominated[0]}, nominado ${mostNominated[1]} veces`);
  const best = ranking.find((r) => r.hits > 0);
  if (best) facts.push(`${best.name} es quien mejor conoce al grupo: ${plural(best.hits, "acierto", "aciertos")}`);
  if (stats?.tagged) facts.push(`${stats.tagged.name} sale en ${stats.tagged.n} fotos del álbum`);
  return facts;
}

export type CreditRanking = { name: string; hits: number }[];
export type QuizBoard = { name: string; points: number }[];

/** Lo que sale en los créditos, de arriba abajo. */
export function creditBlocks(
  data: ShowData,
  stats: CreditStats | null,
  labels: Map<string, string>,
  ranking: CreditRanking,
  quizBoard: QuizBoard,
): Block[] {
  const auto: [AutoCredit, Block][] = [];
  if (data.people.length) {
    auto.push(["people", { kind: "lines", role: "Con la participación de", lines: data.people, wide: true }]);
  }
  const winners = data.categories.flatMap((c) => {
    const top = winnersOf(c);
    if (!top.length) return [];
    const quote = top.flatMap((w) => w.reasons).find((r) => r.trim().length >= 4) ?? null;
    return [{ title: c.title, name: joinNames(top.map((w) => w.name)), image: top[0].image, quote }];
  });
  const awards = data.slides
    .filter((x) => x.kind === "award" && x.winnerName)
    .map((x) => ({ title: x.title, name: x.winnerName, image: x.image, quote: null }));
  if (winners.length || awards.length) auto.push(["winners", { kind: "winners", role: "Los ganadores", rows: [...winners, ...awards] }]);

  const facts = nightFacts(data, stats, labels, ranking, quizBoard);
  if (facts.length) auto.push(["facts", { kind: "lines", role: "Las cifras de la noche", lines: facts }]);

  const best = data.porra[0]?.points ?? 0;
  if (best > 0) {
    auto.push([
      "porra",
      { kind: "lines", role: "Pitoniso del año", lines: [joinNames(data.porra.filter((p) => p.points === best).map((p) => p.name))] },
    ]);
  }
  if (stats?.bloopers.length) auto.push(["bloopers", { kind: "bloopers", role: "Tomas falsas", photos: stats.bloopers }]);
  if (data.photographers.length) {
    auto.push(["photo", {
      kind: "lines",
      role: "Fotografía",
      lines: data.photographers.map((p) => `${p.name} (${plural(p.count, "foto", "fotos")})`),
      wide: data.photographers.length > 6,
    }]);
  }
  if (data.host) auto.push(["host", { kind: "lines", role: "Organiza", lines: [data.host] }]);

  // Los bloques tuyos van en su sitio; los automáticos ocultos no salen.
  const { hidden, blocks: mine } = data.credits;
  const custom = (place: CreditPlace): Block[] =>
    mine.filter((b) => b.place === place).map(toBlock);
  const shown = auto.filter(([key]) => !hidden.includes(key));
  const blocks: Block[] = [...custom("start")];
  for (const [key, block] of shown) {
    blocks.push(block);
    if (key === "winners") blocks.push(...custom("middle"));
  }
  // Sin ganadores a la vista, lo de «después de los ganadores» va a mitad.
  if (!shown.some(([key]) => key === "winners")) {
    blocks.splice(Math.ceil(blocks.length / 2), 0, ...custom("middle"));
  }
  blocks.push(...custom("end"));
  return blocks;
}

