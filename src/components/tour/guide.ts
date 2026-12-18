import type { IconName } from "../atelier/Studio";
export type Progress = { employeeId?: string; journey: { employee: string; id: string } | null; configured: boolean };
export type Stop = {
  key: string;
  icon: IconName;
  title: string;
  body: string;
  link: string;
  action: string;
  hint?: string;
  observe?: string;
  confirmed?: boolean;
  destination: string;
};
export function stopsFor(admin: boolean, available: string[], facts?: Progress | null): Stop[] {
  const list: Stop[] = [];
  const chosen = facts?.journey?.employee || facts?.employeeId;
  const file = chosen ? "/dashboard/employees/" + chosen : "/dashboard/employees";
  const hasFile = !!facts?.employeeId;
  if (admin)
    list.push({
      key: "company",
      destination: "settings",
      title: "Vérifiez votre entreprise",
      icon: "sliders",
      body: "Vérifiez les informations reprises du SIRET. Renseignez votre rôle et la convention collective, puis enregistrez.",
      action: "Vérifier les informations",
      link: "/dashboard/configuration/organisation",
      hint: "#functionalRole",
      confirmed: facts?.configured,
    });
  list.push({
    key: "staff",
    destination: "people",
    title: admin && !hasFile ? "Ajoutez un premier salarié" : "Retrouvez un salarié",
    icon: "users",
    body:
      admin && !hasFile
        ? "Créez une fiche ou importez votre équipe. Vous pourrez aussi passer cette étape et y revenir plus tard."
        : "Dans Salariés, recherchez une personne et ouvrez sa fiche. Vous y retrouverez ses parcours et ses informations.",
    link: admin && !hasFile ? "/dashboard/employees/new" : "/dashboard/employees",
    action: admin && !hasFile ? "Créer une fiche" : "Voir les salariés",
    confirmed: admin && hasFile,
    observe: "a[href^='/dashboard/employees/']:not([href$='/new']):not([href$='/import'])",
    hint: admin && !hasFile ? "#firstName" : "input[type=search]",
  });
  list.push({
    key: "journey",
    destination: "timeline",
    title: admin && !facts?.journey ? "Lancez un parcours" : "Suivez une étape",
    icon: "route",
    body:
      admin && !facts?.journey
        ? "Dans une fiche, choisissez « Lancer un parcours », puis l’événement et sa date. Les étapes apparaîtront dans le dossier."
        : "Ouvrez une étape dans la fiche pour retrouver son échéance et son responsable. Vous pouvez la consulter sans la valider.",
    link: facts?.journey
      ? file + "?parcours=" + facts.journey.id
      : admin && hasFile
        ? file + "#lancer-parcours"
        : "/dashboard/events",
    action: facts?.journey ? "Ouvrir le dossier" : admin && hasFile ? "Choisir un événement" : "Voir les parcours",
    confirmed: admin && !!facts?.journey,
    observe: "[data-thread]",
    hint: facts?.journey ? ".threadList" : admin && hasFile ? "#lancer-parcours" : undefined,
  });
  list.push({
    key: "day",
    destination: "day",
    title: "Choisissez votre journée",
    icon: "overview",
    body: "Sélectionnez un jour dans la semaine du tableau de bord. La liste en dessous affiche les tâches prévues à cette date.",
    link: "/dashboard",
    action: "Voir la semaine",
    hint: ".weekPicker",
    observe: ".pickDay",
  });
  if (available.includes("leave")) {
    list.push({
      key: "presence",
      destination: "calendar",
      title: "Vérifiez les présences",
      icon: "calendar",
      body: "Choisissez une date en tête du planning. En bas de la colonne, le total indique le nombre de personnes prévues. Les demandes en pointillés attendent une décision.",
      link: "/dashboard/calendar/presences",
      action: "Voir les présences",
      hint: ".dayLabels",
      observe: ".dayLabels button, .totals button",
    });
    list.push({
      key: "leave",
      destination: "leave",
      title: "Retrouvez les demandes",
      icon: "sun",
      body: "Dans Demandes, passez de « En attente » à « Toutes » pour consulter l’historique. Les pièces à contrôler sont dans Justificatifs.",
      link: "/dashboard/absences",
      action: "Voir les demandes",
      hint: ".inboxViews",
      observe: ".inboxViews button:last-child",
    });
  } else
    list.push({
      key: "month",
      destination: "calendar",
      title: "Parcourez le mois",
      icon: "calendar",
      body: "Sélectionnez une date pour consulter le détail des échéances auxquelles vous avez accès.",
      action: "Voir le mois",
      link: "/dashboard/calendar",
      hint: ".dategrid",
      observe: ".sheetDay",
    });
  if (available.includes("docs"))
    list.push({
      key: "docs",
      destination: "docs",
      title: "Recherchez un document",
      icon: "folder",
      body: "Dans Documents, sélectionnez la recherche pour retrouver un fichier partagé. Pour transmettre un document, ouvrez la fiche du salarié concerné.",
      action: "Voir les documents",
      link: "/dashboard/documents",
      hint: ".inSearch input",
      observe: ".inSearch input",
    });
  if (admin && available.includes("cabinet"))
    list.push({
      key: "cabinet",
      destination: "cabinet",
      title: "Préparez le mois avec votre cabinet",
      icon: "table",
      body: "Associez les matricules de votre équipe, puis importez les soldes du dernier relevé. Chaque version du fichier reste disponible après le téléchargement.",
      link: "/dashboard/cabinet?vue=soldes",
      action: "Renseigner les soldes",
      hint: ".cabTabs",
      observe: ".cabTabs a, .cabinetView button",
    });
  if (available.includes("pay"))
    list.push({
      key: "pay",
      destination: "pay",
      title: "Préparez les variables",
      icon: "file",
      body: "Ouvrez le mois à préparer. Vérifiez les données de chaque salarié puis exportez les variables contrôlées. La clôture reste une opération séparée.",
      action: "Voir la paie",
      link: "/dashboard/payroll",
      hint: ".payroll .sixTabs",
      observe: ".payroll .sixTabs button, .payOpen summary, .payroll .sixTabs a",
    });
  if (available.includes("portal"))
    list.push({
      key: "portal",
      destination: "portal",
      title: "Vérifiez les accès salariés",
      icon: "phone",
      body: "Consultez les accès déjà activés. Les invitations se gèrent depuis les fiches. Vous pouvez poursuivre la visite sans envoyer d’invitation.",
      link: "/dashboard/portail",
      action: "Voir les accès",
      hint: "input[type=search]",
      observe: "input, .studioSwitch summary, .vPerson",
    });
  list.push({
    key: "copilot",
    destination: "copilot",
    title: "Retrouvez une information",
    icon: "chat",
    body: "Ouvrez la discussion depuis la bulle du Copilote. En mode recherche, saisissez un nom ou une tâche pour retrouver le dossier.",
    link: "/dashboard/copilote",
    action: "Ouvrir le Copilote",
    hint: ".helpDesk input",
    observe: ".helpDesk input",
  });
  return list;
}
export function nextStep(keys: string[], value: string | null) {
  if (!value) return 0;
  const index = keys.indexOf(value);
  return index < 0 ? 0 : index + 1;
}
