import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { getDesignEditor } from "@/lib/data";
import { SlideEditor } from "./slide-editor";

export const metadata: Metadata = { title: "Editar diapositiva · Premios" };

export default async function DesignSlidePage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const editor = await getDesignEditor(id);
  if (!editor) notFound();
  // `key`: al saltar a otra diapositiva, el editor empieza de cero.
  return <SlideEditor key={editor.id} {...editor} />;
}
