import type { ReactNode } from "react";
import Link from "next/link";
import { Art, Icon } from "../atelier/Studio";
import { CookiePreferencesButton } from "../CookiePreferencesButton";
import "./reading.css";

const links = [
  ["mentions-legales", "Mentions légales"],
  ["cgu", "CGU"],
  ["cgv", "CGV"],
  ["dpa", "Traitement des données"],
  ["confidentialite", "Confidentialité"],
  ["cookies", "Cookies"],
];
export function LegalDocument({
  title,
  version,
  children,
  intro,
  updated,
  missing = false,
}: {
  title: string;
  version?: string;
  children: ReactNode;
  intro?: string;
  updated?: string;
  missing?: boolean;
}) {
  return (
    <div className="pilotReading">
      <header>
        <Link href="/" aria-label="RH Pilot, accueil">
          <Art asset="/pilot/signature.svg" width={115} height={35} />
        </Link>
        <nav aria-label="Accès">
          <Link href="/sign-in">Connexion</Link>
          <Link href="/sign-up">S’inscrire</Link>
        </nav>
      </header>
      <main id="main-content">
        <div className="readingTitle">
          <h1>
            {title}
            <em>.</em>
          </h1>
          {intro ? <p>{intro}</p> : null}
          {version ? <small>Version du {version}</small> : null}
          {updated ? <small>Dernière mise à jour le {updated}</small> : null}
        </div>
        <article className={missing ? "readingMissing" : "readingText"}>{children}</article>
      </main>
      <footer>
        <Link href="/">
          <Icon name="left" />
          Retour au site
        </Link>
        <nav aria-label="Informations légales">
          {links.map(([href, label]) => (
            <Link key={href} href={"/" + href}>
              {label}
            </Link>
          ))}
          <CookiePreferencesButton />
          <Link href="/contact">Contact</Link>
        </nav>
      </footer>
    </div>
  );
}
