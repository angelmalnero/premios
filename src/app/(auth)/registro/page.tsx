import type { Metadata } from "next";
import { countVoters } from "@/lib/data";
import { MAX_USERS } from "@/lib/types";
import { RegisterForm } from "../auth-forms";

export const metadata: Metadata = { title: "Crear cuenta · Premios" };

export default async function RegisterPage() {
  const taken = await countVoters();
  return <RegisterForm seatsLeft={Math.max(0, MAX_USERS - taken)} />;
}
