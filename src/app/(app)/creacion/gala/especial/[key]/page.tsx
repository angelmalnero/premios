import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { getFixedDesignEditor } from "@/lib/data";
import { FIXED_TITLE, isFixedKey } from "@/lib/design-fields";
import { SlideEditor } from "../../diapositiva/[id]/slide-editor";

export const metadata: Metadata = { title: "Diseñar diapositiva · Premios" };

/** Portada, entrada de cada premio o despedida, en el editor de diapositivas. */
export default async function FixedDesignPage({ params }: { params: Promise<{ key: string }> }) {
  await requireAdmin();
  const { key } = await params;
  if (!isFixedKey(key)) notFound();
  const editor = await getFixedDesignEditor(key);
  return (
    <SlideEditor
      key={key}
      id={key}
      title={FIXED_TITLE[key]}
      design={editor.design}
      guion={editor.guion}
      clips={editor.clips}
      fields={editor.fields}
      fixed={{ key, exists: editor.exists }}
    />
  );
}
