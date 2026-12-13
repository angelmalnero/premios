import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { getMembers } from "@/lib/data";
import { CategoryEditor } from "../category-editor";

export const metadata: Metadata = { title: "Nueva categoría · Premios" };

export default async function NewCategoryPage() {
  await requireAdmin();
  return <CategoryEditor people={await getMembers()} />;
}
