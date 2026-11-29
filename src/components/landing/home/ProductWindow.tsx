"use client";

import { useEffect, useMemo, useRef } from "react";
import { Bell, CalendarDays, ChevronDown, FileText, LayoutGrid, Leaf, MessageCircle, Route, ScrollText, Settings, Sparkles, Users, WalletCards } from "lucide-react";
import { Signature } from "@/components/Brand";
import { DashboardWorkspace } from "@/app/dashboard/DashboardWorkspace";
import type { DashboardTask } from "@/app/dashboard/dashboardModel";
import "@/components/AppWorkspace.css";
import "@/app/dashboard/dashboard-fil.css";
import s from "./ProductWindow.module.css";

// Le vrai tableau de bord (le composant de l'application, pas une maquette
// redessinée), rempli avec une entreprise fictive dont les dates suivent le
// jour de la visite. La barre latérale reprend celle d'AppShell, sans ses
// dépendances (session, recherche, Copilote). L'ensemble est une image : inerte,
// masqué aux lecteurs d'écran, la démonstration manipulable est sur /services.

const NAV = [
  { label: "Tableau de bord", icon: LayoutGrid, section: "Votre espace", active: true },
  { label: "Salariés", icon: Users, count: 12 },
  { label: "Parcours RH", icon: Route },
  { label: "Calendrier", icon: CalendarDays },
  { label: "Congés & absences", icon: Leaf, count: 2 },
  { label: "Règles de congés", icon: ScrollText },
  { label: "Documents", icon: FileText },
  { label: "Paie", icon: WalletCards },
  { label: "Copilote RH", icon: Sparkles, section: "Pour aller plus loin" },
  { label: "Configuration", icon: Settings },
];

const DAY = 86_400_000;

function fixtures(todayIso: string) {
  const base = new Date(todayIso);
  base.setUTCHours(10, 0, 0, 0);
  const at = (days: number) => new Date(base.getTime() + days * DAY).toISOString();
  const task = (id: string, label: string, days: number, eventId: string, eventLabel: string, employeeName: string, assignedName: string, isMine = false): DashboardTask => ({
    id,
    label,
    dueDate: at(days),
    eventId,
    eventLabel,
    employeeId: `vitrine-${eventId}`,
    employeeName,
    assignedName,
    isMine,
    canComplete: false,
    proofRequired: false,
  });
  const tasks = [
    task("v1", "Transmettre la DPAE", -1, "lea", "Embauche", "Léa Martin", "Sophie Robert"),
    task("v2", "Vérifier le délai de prévenance", -2, "karim", "Fin de période d’essai", "Karim Benali", "Claire Morel", true),
    task("v3", "Confirmer le rendez-vous", 2, "julie", "Visite médicale", "Julie Dubois", "Sophie Robert"),
    task("v4", "Préparer son premier jour", 5, "lea", "Embauche", "Léa Martin", "Thomas Morel"),
    task("v5", "Faire le point avec Karim", 6, "karim", "Fin de période d’essai", "Karim Benali", "Claire Morel", true),
    task("v6", "Accueillir Léa dans l’équipe", 5, "lea", "Embauche", "Léa Martin", "Thomas Morel"),
  ];
  tasks[2].previewStatus = "Convocation reçue";
  tasks[3].previewStatus = "3 étapes sur 5";
  tasks[4].previewStatus = "Entretien à prévoir";
  return {
    tasks,
    nextArrival: { name: "Léa Martin", date: at(5) },
    requests: [
      { id: "vr1", employeeName: "Julie Dubois", startDate: at(12), endDate: at(16), justification: false },
      { id: "vr2", employeeName: "Hugo Petit", startDate: at(-1), endDate: at(-1), justification: true },
    ],
    activity: [{ id: "va1", label: "Sophie a préparé le contrat de Léa Martin.", actor: null, date: at(-0.2) }],
  };
}

export function ProductWindow({ today }: { today: string }) {
  const frame = useRef<HTMLDivElement>(null);
  const data = useMemo(() => fixtures(today), [today]);

  // L'écran est composé à 1240 px de large, puis réduit à la largeur disponible.
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const fit = () => el.style.setProperty("--k", Math.min(1, el.clientWidth / 1240).toFixed(4));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={frame} className={s.frame} aria-hidden="true" {...({ inert: "" } as Record<string, string>)}>
      <div className={`${s.screen} app-workspace dashboard-fil-shell`}>
        <aside className={`${s.side} workspace-sidebar flex w-60 shrink-0 flex-col border-r border-surface-border bg-white px-4 py-5`}>
          <span className="workspace-brand">
            <Signature height={30} />
          </span>
          <span className="workspace-organization">
            <span>A</span>
            <div>
              <strong>Atelier & Co</strong>
              <small>Votre organisation</small>
            </div>
            <ChevronDown size={14} />
          </span>
          <nav className="workspace-nav">
            {NAV.map((item) => (
              <div key={item.label}>
                {item.section ? <p className="workspace-nav-label">{item.section}</p> : null}
                <a aria-current={item.active ? "page" : undefined}>
                  <item.icon size={20} strokeWidth={1.6} />
                  <span>{item.label}</span>
                  {item.count ? <span className="workspace-nav-badge">{item.count}</span> : null}
                </a>
              </div>
            ))}
          </nav>
          <div className="workspace-side-bottom">
            <div className="workspace-support">
              <MessageCircle size={17} />
              <strong>Besoin d’aide ?</strong>
              <p>Une question sur le logiciel ou votre suivi RH : écrivez-nous.</p>
              <a>Contacter l’équipe</a>
            </div>
          </div>
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="workspace-header flex min-h-16 items-center gap-6 border-b border-surface-border bg-white px-8">
            <div className="workspace-crumb">
              <LayoutGrid size={20} />
              <span>/</span>
              <span>Tableau de bord</span>
            </div>
            <div className="workspace-top-actions">
              <span className="workspace-preview-label">Entreprise fictive</span>
              <span className="workspace-bell">
                <Bell size={20} />
              </span>
              <span className="workspace-preview-user">CM</span>
            </div>
          </header>
          <main className="workspace-main flex-1 px-8 py-8">
            <DashboardWorkspace
              preview
              organizationName="Atelier & Co"
              teamNames={["Léa Martin", "Karim Benali", "Julie Dubois"]}
              nextArrival={data.nextArrival}
              firstName="Claire"
              today={today}
              admin
              employeeCount={12}
              tasks={data.tasks}
              requests={data.requests}
              overdueCount={2}
              soonCount={4}
              activity={data.activity}
              copilot={
                <div className="fil-preview-copilot">
                  <div>
                    <h2>Votre Copilote RH</h2>
                    <p>Questions sur vos salariés et vos échéances.</p>
                  </div>
                  <p>Il répond à partir des données de votre espace.</p>
                </div>
              }
            />
          </main>
        </div>
      </div>
    </div>
  );
}
