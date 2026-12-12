import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { getCategoryForEditing } from "@/lib/data";
import { CategoryEditor } from "../category-editor";

export const metadata: Metadata = { title: "Editar categoría · Premios" };

export default async function EditCategoryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  const category = await getCategoryForEditing(id);
  if (!category) notFound();

  const { voteCount, ...initial } = category;
  return <CategoryEditor initial={initial} voteCount={voteCount} />;
}
