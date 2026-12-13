import { redirect } from "next/navigation";
import { BrandMark } from "@/components/brand-mark";
import { getCurrentUser } from "@/lib/auth";
import {
  countVoters,
  getSettings,
  isVotingClosed,
  isVotingNotOpen,
} from "@/lib/data";
import { formatDateTime } from "@/lib/format";
import { MAX_USERS } from "@/lib/types";

export default async function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (user) redirect(user.role === "admin" ? "/creacion" : "/votar");

  const [settings, taken] = await Promise.all([getSettings(), countVoters()]);
  const closed = isVotingClosed(settings);

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="bg-surface">
        <div className="mx-auto flex h-[72px] max-w-[1440px] items-center px-4 sm:px-6 md:h-[88px] md:px-8">
          <BrandMark size={40} />
        </div>
      </header>

      <div className="stage-warm flex-1 border-y border-primary/60">
        <div className="mx-auto grid max-w-[1200px] items-center gap-12 px-6 py-14 md:px-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,440px)] lg:gap-20 lg:py-24">
          <div>
            <h1 className="title-serif text-[clamp(48px,8vw,86px)] leading-[1.02] text-fg">
              {settings.eventName}
            </h1>
            <p className="mt-4 text-[clamp(22px,2.6vw,33px)] leading-[1.05] font-extrabold text-fg uppercase">
              Vota a tus favoritos
            </p>
            <p className="mt-6 max-w-[44ch] text-[18px] leading-snug text-fg-mute md:text-[20px]">
              Un voto por categoría.{" "}
              {closed
                ? "La votación ya se cerró."
                : settings.opensAt && isVotingNotOpen(settings)
                  ? `La votación abre el ${formatDateTime(settings.opensAt)}.`
                  : settings.closesAt
                    ? `Puedes votar hasta el ${formatDateTime(settings.closesAt)}.`
                    : null}{" "}
              Los ganadores se descubren todos juntos en la gala.
            </p>

            <div className="mt-10">
              <ul aria-hidden className="flex max-w-[360px] flex-wrap gap-2">
                {Array.from({ length: MAX_USERS }, (_, i) => (
                  <li
                    key={i}
                    className={`size-4 rounded-xs ${
                      i < taken ? "bg-primary" : "border-2 border-teal/70"
                    }`}
                  />
                ))}
              </ul>
              <p className="mt-3 text-[14px] font-bold text-fg uppercase">
                {taken} de {MAX_USERS} plazas ocupadas
              </p>
            </div>
          </div>

          <main>{children}</main>
        </div>
      </div>

      <footer className="bg-surface px-6 py-8 text-center text-[14px] text-fg-mute">
        Votación privada. Necesitas un código de invitación para entrar.
      </footer>
    </div>
  );
}
