import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { getCategoryForEditing, getMembers } from "@/lib/data";
import { CategoryEditor } from "../category-editor";

export const metadata: Metadata = { title: "Editar categoría · Premios" };

export default async function EditCategoryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  const [category, people] = await Promise.all([getCategoryForEditing(id), getMembers()]);
  if (!category) notFound();

  const { voteCount, ...initial } = category;
  return <CategoryEditor initial={initial} voteCount={voteCount} people={people} />;
}
