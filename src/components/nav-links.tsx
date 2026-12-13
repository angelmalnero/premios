"use client";

import { Lock, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

type NavProps = {
  isAdmin: boolean;
  presentationUnlocked: boolean;
};

function useLinks({ isAdmin, presentationUnlocked }: NavProps) {
  return [
    { href: "/votar", label: "Votar" },
    { href: "/album", label: "Álbum" },
    {
      href: "/presentacion",
      label: "Presentación",
      locked: !presentationUnlocked,
    },
    ...(isAdmin ? [{ href: "/creacion", label: "Creación" }] : []),
  ];
}

/** Enlaces del menú de escritorio: mayúsculas, subrayado naranja el activo. */
export function NavLinks(props: NavProps & { className?: string }) {
  const pathname = usePathname();
  const links = useLinks(props);

  return (
    <nav aria-label="Secciones" className={`flex gap-8 ${props.className ?? ""}`}>
      {links.map((link) => {
        const active = pathname.startsWith(link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className="group relative inline-flex items-center gap-1.5 py-2 text-[18px] font-bold text-fg uppercase"
          >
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
        className="btn btn-ghost btn-icon md:hidden"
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
          className="mobile-menu absolute inset-x-0 top-full border-t border-slate bg-surface px-5 pt-2 pb-6 shadow-float md:hidden"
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
                    {link.label}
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
