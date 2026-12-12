import { LogOut } from "lucide-react";
import Link from "next/link";
import { logout } from "@/app/actions/auth";
import { Avatar } from "@/components/avatar";
import { BrandMark } from "@/components/brand-mark";
import { Countdown } from "@/components/countdown";
import { NavLinks } from "@/components/nav-links";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/data";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  const settings = await getSettings();
  const isAdmin = user.role === "admin";

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-hairline-soft bg-canvas/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-3 px-4 sm:px-6">
          <Link
            href="/"
            className="flex min-w-0 items-center gap-2.5 rounded-full pr-2"
          >
            <BrandMark />
            <span className="truncate font-condensed text-[22px] font-extrabold tracking-[-0.02em] text-ink">
              {settings.eventName}
            </span>
          </Link>

          <NavLinks
            isAdmin={isAdmin}
            presentationUnlocked={settings.presentationUnlocked}
            className="ml-4 hidden md:flex"
          />

          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            <span className="hidden sm:inline-flex">
              <Countdown closesAt={settings.closesAt?.toISOString() ?? null} />
            </span>
            <span
              className="ml-1 flex items-center gap-2"
              title={`${user.displayName} (@${user.username})`}
            >
              <Avatar name={user.displayName} imageId={null} size={36} />
              <span className="hidden text-[14px] font-semibold text-ink lg:inline">
                {user.displayName}
                {isAdmin && (
                  <span className="ml-1.5 font-normal text-mute">admin</span>
                )}
              </span>
            </span>
            <form action={logout}>
              <button
                type="submit"
                className="btn btn-ghost btn-icon"
                aria-label="Cerrar sesión"
                title="Cerrar sesión"
              >
                <LogOut size={18} aria-hidden />
              </button>
            </form>
          </div>
        </div>

        <NavLinks
          isAdmin={isAdmin}
          presentationUnlocked={settings.presentationUnlocked}
          className="overflow-x-auto px-3 pb-3 md:hidden"
        />
      </header>

      <main className="flex-1">{children}</main>
    </>
  );
}
