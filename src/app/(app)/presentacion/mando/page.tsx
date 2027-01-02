import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { galaMode, getGalaPoll, getPresentationData, getSettings } from "@/lib/data";
import { Remote } from "./remote";

export const metadata: Metadata = { title: "Mando de la gala · Premios" };

// Para el móvil del admin: lleva la gala mientras la pantalla grande la enseña.
export default async function RemotePage() {
  const user = await requireAdmin();
  const [settings, data, poll] = await Promise.all([
    getSettings(),
    getPresentationData({ withResults: true, withNotes: true }),
    getGalaPoll(user, null, null, true),
  ]);
  return <Remote data={data} initialPoll={poll} mode={galaMode(settings)} votes={user.role === "user"} />;
}
