"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/atelier/Studio";

const ITEMS = [
  { href: "/espace", label: "Accueil", icon: "home" },
  { href: "/espace/conges", label: "Congés", icon: "sun" },
  { href: "/espace/absences", label: "Absences", icon: "calendar" },
  { href: "/espace/documents", label: "Documents", icon: "folder" },
] as const;

function isActive(pathname: string, href: string) {
  return href === "/espace" ? pathname === "/espace" : pathname.startsWith(href);
}

/** Onglets en haut sur ordinateur, barre fixe en bas sur téléphone. */
export function EspaceNav() {
  const pathname = usePathname() ?? "/espace";
  return (
    <nav className="staffNav" aria-label="Espace salarié">
      <div>
        {ITEMS.map((item) => (
          <Link href={item.href} key={item.href} aria-current={isActive(pathname, item.href) ? "page" : undefined}>
            <Icon name={item.icon} />
            {item.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
