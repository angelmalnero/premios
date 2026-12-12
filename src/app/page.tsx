import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";

export default async function Home() {
  const user = await getCurrentUser();
  if (!user) redirect("/entrar");
  redirect(user.role === "admin" ? "/creacion" : "/votar");
}
