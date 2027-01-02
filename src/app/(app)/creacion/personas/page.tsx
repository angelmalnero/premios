import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { getAdminOverview, getSettings } from "@/lib/data";
import { MAX_USERS } from "@/lib/types";
import { InviteCodePanel, PeoplePanel } from "../panels";
import { SectionHead } from "../tabs";

export const metadata: Metadata = { title: "Personas · Creación" };

export default async function PeoplePage() {
  const user = await requireAdmin();
  const [{ people, votableCount }, settings] = await Promise.all([getAdminOverview(), getSettings()]);
  return (
    <div className="mx-auto max-w-[1440px] px-4 pb-16 sm:px-6 md:px-[72px]">
      <SectionHead
        title="Personas"
        intro={`Quién vota y cómo va cada uno. Caben ${MAX_USERS} personas además de la cuenta de admin; entran con el código de invitación.${user.role === "admin" ? " Con «Hacer admin», esa persona gestiona y lleva la gala desde su cuenta, y sigue votando." : ""}`}
      />
      <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-12">
        <PeoplePanel people={people} categoryCount={votableCount} owner={user.role === "admin"} />
        <InviteCodePanel code={settings.inviteCode} seatsLeft={Math.max(0, MAX_USERS - people.length)} />
      </div>
    </div>
  );
}
