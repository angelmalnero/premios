"use client";

import { Lock } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLinks({
  isAdmin,
  presentationUnlocked,
  className = "",
}: {
  isAdmin: boolean;
  presentationUnlocked: boolean;
  className?: string;
}) {
  const pathname = usePathname();
  const links = [
    { href: "/votar", label: "Votar" },
    {
      href: "/presentacion",
      label: "Presentación",
      locked: !presentationUnlocked,
    },
    ...(isAdmin ? [{ href: "/creacion", label: "Creación" }] : []),
  ];

  return (
    <nav aria-label="Secciones" className={`flex gap-1 ${className}`}>
      {links.map((link) => {
        const active = pathname.startsWith(link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={`btn btn-sm shrink-0 text-[14px] ${
              active ? "btn-dark" : "btn-ghost"
            }`}
          >
            {link.label}
            {link.locked && (
              <Lock
                size={13}
                strokeWidth={2.5}
                aria-label="(bloqueada)"
                className="opacity-60"
              />
            )}
          </Link>
        );
      })}
    </nav>
  );
}
