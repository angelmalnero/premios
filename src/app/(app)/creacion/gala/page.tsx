import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { getGalaEditor } from "@/lib/data";
import { GalaEditor } from "./gala-editor";

export const metadata: Metadata = { title: "Orden de la gala · Premios" };

export default async function GalaOrderPage() {
  await requireAdmin();
  const { items, folders } = await getGalaEditor();
  return <GalaEditor items={items} folders={folders} />;
}
