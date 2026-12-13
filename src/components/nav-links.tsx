"use client";

import { Lock, Menu, Radio, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

type NavProps = {
  isAdmin: boolean;
  galaMode: "closed" | "live" | "open";
  proposalsOpen: boolean;
};

type NavLink = { href: string; label: string; locked?: boolean; live?: boolean };

function useLinks({ isAdmin, galaMode, proposalsOpen }: NavProps): NavLink[] {
  const gala: NavLink = {
    href: "/presentacion",
    label: galaMode === "live" ? "Gala en directo" : "Gala",
    locked: galaMode === "closed" && !isAdmin,
    live: galaMode === "live",
  };
  // El admin no vota: su sitio es Creación, y la votación la ve como vista previa.
  if (isAdmin) {
    return [
      { href: "/creacion", label: "Creación" },
      gala,
      { href: "/votar", label: "Votación" },
      { href: "/album", label: "Álbum" },
      { href: "/ganadores", label: "Ganadores" },
    ];
  }
  return [
    { href: "/votar", label: "Votar" },
    ...(proposalsOpen ? [{ href: "/proponer", label: "Proponer" }] : []),
    gala,
    { href: "/album", label: "Álbum" },
    { href: "/ganadores", label: "Ganadores" },
  ];
}

function LiveDot() {
  return (
    <span className="relative grid size-4 place-items-center text-primary" aria-label="(en directo)">
      <Radio size={16} strokeWidth={2.5} aria-hidden />
    </span>
  );
}

/** Enlaces del menú de escritorio: mayúsculas, subrayado naranja el activo. */
export function NavLinks(props: NavProps & { className?: string }) {
  const pathname = usePathname();
  const links = useLinks(props);

  return (
    <nav aria-label="Secciones" className={`flex gap-6 xl:gap-8 ${props.className ?? ""}`}>
      {links.map((link) => {
        const active = pathname.startsWith(link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className="group relative inline-flex items-center gap-1.5 py-2 text-[17px] font-bold whitespace-nowrap text-fg uppercase xl:text-[18px]"
          >
            {link.live && <LiveDot />}
            {link.label}
            {link.locked && (
              <Lock size={14} strokeWidth={2.5} aria-label="(bloqueada)" className="opacity-60" />
            )}
            <span
              aria-hidden
              className={`absolute inset-x-0 -bottom-0.5 h-[3px] origin-left bg-primary transition-transform duration-200 ease-(--ease-out) ${
                active ? "scale-x-100" : "scale-x-0 group-hover:scale-x-100"
              }`}
            />
          </Link>
        );
      })}
    </nav>
  );
}

/** Menú de móvil: botón hamburguesa y panel bajo la cabecera. */
export function MobileMenu(props: NavProps & { userName: string }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const links = useLinks(props);

  return (
    <>
      <button
        type="button"
        className="btn btn-ghost btn-icon lg:hidden"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="mobile-menu"
        aria-label={open ? "Cerrar menú" : "Abrir menú"}
      >
        {open ? <X size={26} aria-hidden /> : <Menu size={28} aria-hidden />}
      </button>
      {open && (
        <nav
          id="mobile-menu"
          aria-label="Secciones"
          className="mobile-menu absolute inset-x-0 top-full border-t border-slate bg-surface px-5 pt-2 pb-6 shadow-float lg:hidden"
        >
          <p className="py-3 text-[14px] text-fg-mute">{props.userName}</p>
          <ul>
            {links.map((link) => {
              const active = pathname.startsWith(link.href);
              return (
                <li key={link.href} className="border-b border-slate">
                  <Link
                    href={link.href}
                    onClick={() => setOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center justify-between py-4 text-[24px] font-extrabold uppercase ${
                      active ? "text-primary" : "text-fg"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      {link.live && <LiveDot />}
                      {link.label}
                    </span>
                    {link.locked && <Lock size={18} aria-label="(bloqueada)" className="opacity-60" />}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </>
  );
}
