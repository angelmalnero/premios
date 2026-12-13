import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/data";
import { Presentation } from "../presentation";
import { buildDemoData } from "./demo-data";

export const metadata: Metadata = { title: "Ejemplo de presentación · Premios" };

// Solo el admin: enseña cómo será la gala con datos inventados.
export default async function DemoPresentationPage() {
  await requireAdmin();
  const settings = await getSettings();

  return (
    <Presentation
      data={buildDemoData(settings.eventName)}
      preview
      demo
      exitHref="/creacion/gala"
    />
  );
}
