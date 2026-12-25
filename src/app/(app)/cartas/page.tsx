import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { getCards, getCardWinners } from "@/lib/cards-data";
import { getSettings } from "@/lib/data";
import { Collection } from "./collection";

export const metadata: Metadata = { title: "Cartas · Premios" };

export default async function CardsPage() {
  const user = await requireUser();
  const [settings, cards, winners] = await Promise.all([getSettings(), getCards(user), getCardWinners(user)]);
  return (
    <div className="mx-auto max-w-[1440px] px-4 pb-10 sm:px-6 md:px-[72px]">
      <Collection cards={cards} winners={winners} eventName={settings.eventName} isAdmin={user.role === "admin"} />
    </div>
  );
}
