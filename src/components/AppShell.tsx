"use client";

import dynamic from "next/dynamic";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useClerk, SignOutButton } from "@clerk/nextjs";
import { Art, Face, Icon, type IconName } from "./atelier/Studio";
import { Panel } from "./atelier/Panel";
import { FlashToast } from "./ui/FlashToast";
import { AppCopilote, ChatButton } from "./AppCopilote";
import { GlobalSearch } from "./GlobalSearch";
import { RhNewsToast } from "./RhNewsToast";
import type { RhNewsItem } from "@/lib/rhNews";
import { IosInstallHint } from "./IosInstallHint";
import "./pilot/site.css";
import "./pilot/workspace.css";
import "./atelier/studio.css";
import "./pilot/mobile.css";
import { NavigationProgress } from "@/components/app/NavigationProgress";

const DiscoveryTour = dynamic(() => import("./tour/DiscoveryTour").then((mod) => mod.DiscoveryTour), { ssr: false });

function useDemoCountdownLabel(target: Date | null) {
  const [label, setLabel] = useState<string | null>(null);

  useEffect(() => {
    if (!target) {
      setLabel(null);
      return;
    }

    const update = () => {
      const diffMs = target.getTime() - Date.now();
      if (diffMs <= 0) {
        setLabel("imminente");
        return;
      }
      const hours = Math.floor(diffMs / 3_600_000);
      const minutes = Math.floor((diffMs % 3_600_000) / 60_000);
      setLabel(hours > 0 ? `${hours} h ${minutes} min` : `${minutes} min`);
    };

    update();
    const interval = setInterval(update, 60_000);
    return () => clearInterval(interval);
  }, [target]);

  return label;
}

export function AppShell({
  organizationName,
  accessRole,
  payrollEnabled,
  aiEnabled = false,
  discoveryTourCompleted,
  assistantSummary,
  rhNews,

  demoExpiresAt,
  children,
  preview = false,

  hasTeam = false,
  pendingRequestsCount = 0,
}: {
  organizationName: string;
  accessRole: string;
  payrollEnabled: boolean;
  aiEnabled?: boolean;
  discoveryTourCompleted: boolean;
  assistantSummary: { userDisplayName: string; membershipId: string };
  rhNews: RhNewsItem[];
  demoExpiresAt: Date | null;
  children: React.ReactNode;
  preview?: boolean;
  hasTeam?: boolean;
  pendingRequestsCount?: number;
}) {
  const pathname = usePathname();

  const router = useRouter();
  const clerk = useClerk();
  const [panel, setPanel] = useState<"search" | "menu" | "account" | null>(null);
  const close = () => setPanel(null);
  const admin = accessRole === "OWNER" || accessRole === "ADMIN";
  const role = accessRole === "OWNER" ? "Propriétaire" : admin ? "Administrateur" : "Membre";
  const name = assistantSummary.userDisplayName;
  const expiry = useDemoCountdownLabel(demoExpiresAt);
  useEffect(() => {
    close();
    const oldLink = () => {
      if (location.hash === "#copilote") router.replace("/dashboard/copilote");
    };
    oldLink();
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && !document.querySelector("dialog[open]")) {
        e.preventDefault();
        setPanel("search");
      }
    };
    window.addEventListener("hashchange", oldLink);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("hashchange", oldLink);
    };
  }, [pathname, router]);
  type Entry = [string, string, IconName, string, boolean?];
  const entries: Entry[] = [
    ["day", "Tableau de bord", "overview", "/dashboard"],
    ["timeline", "Parcours RH", "route", "/dashboard/events"],
    ["people", "Salariés", "users", "/dashboard/employees"],
    ["calendar", "Calendrier", "calendar", "/dashboard/calendar"],
    ["manager", "Mon équipe", "users", "/dashboard/manager", !admin && hasTeam],
    ["leave", "Congés et absences", "sun", "/dashboard/absences", admin],
    ["docs", "Documents", "folder", "/dashboard/documents", admin],
    ["cabinet", "Mon cabinet", "table", "/dashboard/cabinet", admin],
    ["pay", "Variables de paie", "file", "/dashboard/payroll", admin && payrollEnabled],
    ["copilot", "Copilote RH", "chat", "/dashboard/copilote"],
    ["settings", "Configuration", "sliders", "/dashboard/configuration"],
    ["portal", "Espace salarié", "phone", "/dashboard/portail", admin],
  ];
  const secondary: Entry[] = [
    ["news", "Notifications", "bell", "/dashboard/notifications"],
    ["team", "Équipe RH", "users", "/dashboard/team", admin],
    ["rules", "Règles de congés", "book", "/dashboard/regles", admin],
    ["help", "Aide et contact", "mail", "/dashboard/help"],
  ];
  const active = (href: string) => pathname === href || (href !== "/dashboard" && pathname.startsWith(href + "/"));
  const items = entries.filter((item) => item[4] !== false);
  const main =
    pathname === "/dashboard/calendar/presences" ||
    ["/dashboard/notifications", "/dashboard/configuration/sites", "/dashboard/configuration/organisation", "/dashboard/configuration/notifications", "/dashboard/configuration/parcours"].includes(pathname) ||
    pathname === "/dashboard/payroll/dsn" ||
    pathname.startsWith("/dashboard/payroll/dsn/") ||
    /^\/dashboard\/payroll\/(?!dsn$|social-test$)[^/]+$/.test(pathname) ||
    pathname === "/dashboard/regles" ||
    pathname === "/dashboard/manager" ||
    items.some((item) => item[3] === pathname) ||
    /^\/dashboard\/employees\/(?!new$|import$|archives$)[^/]+$/.test(pathname);
  return (
    <>
      <AppCopilote key={assistantSummary.membershipId} aiEnabled={aiEnabled && !preview}>
        <div className="pilot-seven expanded live-studio">
          <a href="#workspace-main" className="skip">
            Aller au contenu
          </a>
          <div className="app-space">
            <section id="workspace">
              <div id="shell">
                <nav id="rail" className="rail" aria-label="Navigation principale">
                  <Link className="railLogo" aria-label="RH Pilot, tableau de bord" href="/dashboard">
                    <Art asset="/pilot/mark.svg" width={33} height={33} />
                    <Art className="wide" asset="/pilot/signature.svg" width={112} />
                  </Link>
                  <button className="wide company" data-op="account" onClick={() => setPanel("account")}>
                    <span>{organizationName.charAt(0)}</span>
                    <span>
                      {organizationName}
                      <small>{role}</small>
                    </span>
                    <Icon name="info" />
                  </button>
                  <div className="railTop">
                    {items.map(([id, label, icon, href]) => (
                      <Link
                        key={id}
                        className={"dest-" + id}
                        href={href}
                        data-view={id}
                        data-tip={label}
                        aria-label={label}
                        aria-current={
                          active(href) || (id === "leave" && ["/dashboard/regles", "/dashboard/manager"].includes(pathname)) ? "page" : undefined
                        }
                      >
                        <Icon name={icon} />
                        <span className="wide">{label}</span>
                        {id === "leave" && pendingRequestsCount > 0 ? (
                          <b className="wide counter">{pendingRequestsCount}</b>
                        ) : null}
                      </Link>
                    ))}
                  </div>
                  {!preview ? <ChatButton /> : null}
                  <div className="railBottom">
                    <button
                      className="extraNav"
                      data-tip="Plus"
                      aria-label="Plus de rubriques"
                      onClick={() => setPanel("menu")}
                    >
                      <Icon name="menu" />
                    </button>
                    <button
                      data-op="search"
                      data-tip="Rechercher"
                      aria-label="Rechercher"
                      onClick={() => setPanel("search")}
                    >
                      <Icon name="search" />
                      <span className="wide">Rechercher</span>
                      <kbd className="wide">Ctrl K</kbd>
                    </button>
                    <button
                      data-op="account"
                      data-tip="Mon compte"
                      aria-label="Mon compte et notifications"
                      onClick={() => setPanel("account")}
                    >
                      <Face id={assistantSummary.membershipId || "current-user"} size={33} />
                      <span className="wide">
                        {name}
                        <small>{role}</small>
                      </span>
                    </button>
                  </div>
                </nav>
                <main id="workspace-main" className="desk" tabIndex={-1}>
                  {!preview ? (
                    <Suspense fallback={null}>
                      <DiscoveryTour
                        key={assistantSummary.membershipId}
                        account={assistantSummary.membershipId}
                        company={organizationName}
                        accessRole={accessRole}
                        destinations={items}
                        completed={discoveryTourCompleted}
                      />
                    </Suspense>
                  ) : null}
                  {demoExpiresAt && expiry ? (
                    <p className="studioNotice">Données de démonstration actives · purge automatique dans {expiry}</p>
                  ) : null}
                  <div key={pathname} className={main ? "liveView" : "legacySurface"}>
                    {children}
                  </div>
                </main>
              </div>
            </section>
          </div>
          {panel ? (
            <Panel
              title={panel === "search" ? "Rechercher" : panel === "menu" ? "Rubriques" : organizationName}
              onClose={close}
            >
              {panel === "search" ? (
                <div
                  className="studioSearch"
                  onClick={(e) => {
                    if ((e.target as HTMLElement).closest("button")) close();
                  }}
                >
                  <GlobalSearch />
                </div>
              ) : (
                <>
                  <div className="studioIdentity">
                    {!preview ? (
                      <button
                        onClick={() => {
                          close();
                          clerk.openUserProfile();
                        }}
                        aria-label="Gérer mon profil"
                      >
                        <Face id={assistantSummary.membershipId || "current-user"} />
                      </button>
                    ) : null}
                    <span>
                      {name}
                      <small>{role}</small>
                    </span>
                    {!preview ? (
                      <SignOutButton redirectUrl="/sign-in">
                        <button>Déconnexion</button>
                      </SignOutButton>
                    ) : null}
                  </div>
                  <div className="studioLinks">
                    {panel === "menu" ? (
                      <button type="button" onClick={() => setPanel("search")}>
                        <Icon name="search" />
                        Rechercher
                        <Icon name="right" />
                      </button>
                    ) : null}
                    {!preview ? (
                      <button
                        type="button"
                        className="guideReplay"
                        onClick={() => {
                          close();
                          window.dispatchEvent(new Event("rhpilot:start-tour"));
                        }}
                      >
                        <Icon name="playCircle" />
                        Visite guidée <Icon name="right" />
                      </button>
                    ) : null}
                    {[...(panel === "menu" ? items : items.filter((i) => i[0] === "settings")), ...secondary]
                      .filter((i) => i[4] !== false)
                      .map(([id, label, icon, href]) => (
                        <Link key={id} href={href} onClick={close}>
                          <Icon name={icon} />
                          {label}
                          <Icon name="right" />
                        </Link>
                      ))}
                  </div>
                </>
              )}
            </Panel>
          ) : null}
        </div>
      </AppCopilote>
      <Suspense fallback={null}>
        <NavigationProgress />
      </Suspense>
      <FlashToast />
      <RhNewsToast items={rhNews} />
      <IosInstallHint />
    </>
  );
}
