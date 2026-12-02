// Contenu du « téléphone de Claire » : la gérante fictive d'Atelier & Co, la même
// entreprise que le tableau de bord de la page d'accueil (Léa, Karim, Julie, Hugo,
// Thomas). Les dates suivent le jour de la visite, pour que la semaine décrite soit
// toujours la semaine en cours.

const DAY = 86_400_000;
const TZ = "Europe/Paris";

function shift(todayIso: string, days: number): Date {
  return new Date(new Date(todayIso).getTime() + days * DAY);
}
const first = (text: string) => text.replace(/(^|\s)1 (?=[a-zéû])/g, "$11er ");
const dayMonth = (date: Date) => first(date.toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: TZ }));
const weekdayDay = (date: Date) => first(date.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", timeZone: TZ }));
const weekday = (date: Date) => date.toLocaleDateString("fr-FR", { weekday: "long", timeZone: TZ });
const isoWeekday = (date: Date) => {
  const name = date.toLocaleDateString("en-GB", { weekday: "short", timeZone: TZ });
  return ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(name) + 1;
};

/** Premier jour, à partir de `from`, qui tombe le jour de semaine voulu (1 = lundi). */
function nextWeekday(todayIso: string, from: number, target: number): Date {
  for (let offset = from; offset < from + 7; offset += 1) {
    const date = shift(todayIso, offset);
    if (isoWeekday(date) === target) return date;
  }
  return shift(todayIso, from);
}

/** « du 21 au 25 décembre » ou « du 29 décembre au 2 janvier ». */
function range(start: Date, end: Date): string {
  const sameMonth = start.toLocaleDateString("fr-FR", { month: "long", timeZone: TZ }) === end.toLocaleDateString("fr-FR", { month: "long", timeZone: TZ });
  const startDay = start.toLocaleDateString("fr-FR", { day: "numeric", timeZone: TZ });
  return sameMonth ? `du ${startDay === "1" ? "1er" : startDay} au ${dayMonth(end)}` : `du ${dayMonth(start)} au ${dayMonth(end)}`;
}

export type Bubble = { from: "me" | "them"; text: string; author?: string };
export type Conversation = {
  id: string;
  name: string;
  initials: string;
  preview: string;
  time: string;
  unread: boolean;
  group?: boolean;
  typing?: boolean;
  thread: Array<{ divider: string } | Bubble>;
};
export type Mail = { id: string; from: string; subject: string; preview: string; time: string; unread: boolean; body: string[]; attachments?: string[] };
export type Note = { id: string; title: string; time: string; preview: string; lines: Array<{ text: string; done?: boolean; heading?: boolean }> };
export type LockNotification = { app: "messages" | "mail" | "calendar" | "phone"; title: string; text: string; time: string; target: { app: "messages" | "mail" | "notes"; id?: string } };
export type CaseId = "julie" | "karim" | "lea" | "hugo" | "paie";
export type PilotItem = { id: CaseId; kind: string; who: string; when: string; detail: string; action?: { label: string; done: string } };
export type Photo = { src: string; label: string; when: string };
/** Ce qui arrive pendant la visite, en secondes depuis l'ouverture de la page. */
export type LiveEvent =
  | { at: number; kind: "message"; conversation: string; title: string; text: string }
  | { at: number; kind: "mail"; mail: Mail }
  | { at: number; kind: "call"; caller: string; lines: string[]; voicemail: string }
  | { at: number; kind: "battery" };

export function buildStory(todayIso: string) {
  const today = shift(todayIso, 0);
  const leaveStart = nextWeekday(todayIso, 18, 1);
  const leaveEnd = shift(leaveStart.toISOString(), 4);
  const leave = range(leaveStart, leaveEnd);
  const hugoOff = range(leaveStart, shift(leaveStart.toISOString(), 1)).replace(/^du /, "").replace(" au ", " et le ");
  const dayNum = (date: Date) => date.toLocaleDateString("fr-FR", { day: "numeric", timeZone: TZ });
  const trialEnd = shift(todayIso, 9);
  const trialMeeting = shift(todayIso, 6);
  const arrival = nextWeekday(todayIso, 8, 1);
  const prepDeadline = shift(todayIso, 5);
  const visitDeadline = shift(todayIso, 12);
  const thursday = nextWeekday(todayIso, 1, 4);
  const payMonth = (today.getUTCDate() >= 20 ? today : shift(todayIso, -20)).toLocaleDateString("fr-FR", { month: "long", timeZone: TZ });
  const yesterday = "Hier";
  const dayBefore = weekday(shift(todayIso, -2));
  const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

  const conversations: Conversation[] = [
    {
      id: "julie",
      name: "Julie Dubois",
      initials: "JD",
      preview: `Du coup je peux poser ${leave} ? Je dois réserver le train`,
      time: "08:47",
      unread: true,
      typing: true,
      thread: [
        { divider: `${cap(dayBefore)} 17:32` },
        { from: "them", text: `Bonjour Claire ! Je voudrais poser mes congés ${leave}, c'est possible ?` },
        { from: "me", text: "Je regarde avec le planning et je te dis 👍" },
        { divider: `${yesterday} 18:05` },
        { from: "them", text: "Petite relance pour mes congés 😅" },
        { divider: "Aujourd'hui 08:47" },
        { from: "them", text: `Du coup je peux poser ${leave} ? Je dois réserver le train` },
        { from: "them", text: "Hugo m'a dit qu'il était peut-être absent aussi cette semaine-là ?" },
      ],
    },
    {
      id: "karim",
      name: "Karim Benali",
      initials: "KB",
      preview: "Du coup ma période d'essai c'est fini ou pas ? 😬",
      time: "08:31",
      unread: true,
      thread: [
        { divider: `${cap(dayBefore)} 12:10` },
        { from: "them", text: "Bonjour Claire, petite question : ma période d'essai se termine quand exactement ?" },
        { from: "me", text: "Je vérifie le contrat et je te redis !" },
        { divider: "Aujourd'hui 08:31" },
        { from: "them", text: "Du coup ma période d'essai c'est fini ou pas ? 😬" },
        { from: "them", text: "Ma banque me demande une attestation pour le prêt" },
      ],
    },
    {
      id: "thomas",
      name: "Thomas · atelier",
      initials: "T",
      preview: "Il me manque toujours son badge et son casier",
      time: "07:58",
      unread: true,
      thread: [
        { divider: `${yesterday} 16:44` },
        { from: "them", text: `Léa arrive bien ${weekdayDay(arrival)} ?` },
        { from: "me", text: "Oui ! Tu peux préparer son poste ?" },
        { from: "them", text: "Ok. Elle a fait sa visite médicale ? Et la mutuelle, c'est toi ?" },
        { from: "me", text: "Euh... je regarde" },
        { divider: "Aujourd'hui 07:58" },
        { from: "them", text: "Il me manque toujours son badge et son casier" },
        { from: "them", text: "Et on la met avec qui la première semaine ?" },
      ],
    },
    {
      id: "sophie",
      name: "Sophie · cabinet Morel",
      initials: "SM",
      preview: `Il me faut les variables avant ${weekdayDay(thursday)} 🙏`,
      time: "07:40",
      unread: true,
      thread: [
        { divider: "Aujourd'hui 07:40" },
        { from: "them", text: "Bonjour Claire, je lance les paies cette semaine." },
        { from: "them", text: `Il me faut les variables avant ${weekdayDay(thursday)} 🙏 Heures sup, absences, primes. Je vous ai renvoyé le mail.` },
      ],
    },
    {
      id: "equipe",
      name: "Atelier & Co 🛠️",
      initials: "A&",
      group: true,
      preview: "Hugo : Qui ferme ce soir ? Moi je pars à 16h (rdv médecin)",
      time: yesterday,
      unread: false,
      thread: [
        { divider: `${yesterday} 14:02` },
        { from: "them", author: "Hugo", text: "Qui ferme ce soir ? Moi je pars à 16h (rdv médecin)" },
        { from: "them", author: "Julie", text: "Pas moi, je suis en RTT demain donc je pars tôt" },
        { from: "them", author: "Karim", text: "Je peux fermer" },
        { from: "them", author: "Hugo", text: "Claire c'est noté quelque part mon rdv ?" },
      ],
    },
    {
      id: "hugo",
      name: "Hugo Petit",
      initials: "HP",
      preview: "J'ai reçu un courrier de la médecine du travail, je dois y aller ?",
      time: yesterday,
      unread: false,
      thread: [
        { divider: `${yesterday} 09:15` },
        { from: "them", text: "J'ai reçu un courrier de la médecine du travail, je dois y aller ? C'est sur mes heures ?" },
        { from: "me", text: "Oui c'est obligatoire, je te dis pour les heures" },
      ],
    },
    {
      id: "maman",
      name: "Maman",
      initials: "M",
      preview: "Tu passes dimanche ? Tu as l'air fatiguée en ce moment",
      time: dayBefore,
      unread: false,
      thread: [
        { divider: `${cap(dayBefore)} 20:41` },
        { from: "them", text: "Tu passes dimanche ? Tu as l'air fatiguée en ce moment" },
        { from: "me", text: "Grosse période au boulot, je te dis demain 😘" },
      ],
    },
  ];

  const mails: Mail[] = [
    {
      id: "morel",
      from: "Sophie Morel · Cabinet Morel",
      subject: `Variables de paie de ${payMonth}`,
      preview: "Bonjour Claire, pour lancer les bulletins j'ai besoin des heures supplémentaires, des absences et des primes du mois…",
      time: "07:39",
      unread: true,
      body: [
        "Bonjour Claire,",
        `Pour lancer les bulletins de ${payMonth}, j'ai besoin des éléments suivants avant ${weekdayDay(thursday)} : heures supplémentaires par salarié, absences (dates et motif), primes éventuelles, et la date d'arrivée de la nouvelle salariée.`,
        "Sans réponse, je reprendrai les éléments du mois dernier.",
        "Belle journée,\nSophie",
      ],
    },
    {
      id: "spst",
      from: "Service de prévention et de santé au travail",
      subject: "Relance : visite d'information et de prévention",
      preview: `Nous n'avons pas reçu de confirmation pour la visite de M. Hugo Petit…`,
      time: "Hier",
      unread: true,
      body: [
        "Madame,",
        `Nous n'avons pas reçu de confirmation pour la visite d'information et de prévention de M. Hugo Petit. Elle doit être organisée avant le ${dayMonth(visitDeadline)}.`,
        "Merci de nous indiquer un créneau.",
      ],
    },
    {
      id: "lea",
      from: "Léa Martin",
      subject: "Mes documents pour mon arrivée",
      preview: "Bonjour Claire, voici mon RIB, ma carte Vitale et mon diplôme. Je n'ai pas reçu le contrat…",
      time: "Hier",
      unread: true,
      body: [
        "Bonjour Claire,",
        `Voici mon RIB, ma carte Vitale et mon diplôme pour mon arrivée ${weekdayDay(arrival)}.`,
        "Je n'ai pas encore reçu le contrat à signer, est-ce normal ?",
        "À très vite,\nLéa",
      ],
      attachments: ["RIB_Lea_Martin.pdf", "Carte_vitale.jpg", "Diplome.pdf"],
    },
    {
      id: "mutuelle",
      from: "Votre mutuelle d'entreprise",
      subject: "Affiliation d'un nouveau salarié : pièces manquantes",
      preview: "Le bulletin d'affiliation de votre salarié est incomplet…",
      time: dayBefore,
      unread: false,
      body: ["Bonjour,", "Le bulletin d'affiliation de votre salarié est incomplet. Merci de nous retourner la pièce manquante sous 15 jours."],
    },
    {
      id: "fournitures",
      from: "Fournitures Pro",
      subject: "-20 % sur les consommables cette semaine",
      preview: "Profitez de nos offres de fin d'année sur les gants, les lames et les abrasifs…",
      time: dayBefore,
      unread: false,
      body: ["Profitez de nos offres de fin d'année sur les gants, les lames et les abrasifs."],
    },
  ];

  const notes: Note[] = [
    {
      id: "rh",
      title: "À faire RH ⚠️",
      time: "07:52",
      preview: `Fin d'essai Karim : le ${dayNum(trialEnd)} ou le ${dayNum(shift(todayIso, 12))} ??`,
      lines: [
        { text: "À faire RH ⚠️", heading: true },
        { text: `Fin d'essai Karim : le ${dayNum(trialEnd)} ou le ${dayNum(shift(todayIso, 12))} ?? (renouvelable ? vérifier contrat)` },
        { text: `Congés Julie ${leave} : vérifier planning (Hugo aussi ?)` },
        { text: "Visite médicale Hugo : appeler la médecine du travail" },
        { text: `Arrivée Léa ${weekdayDay(arrival)} : contrat, DPAE !!, badge, casier, mutuelle` },
        { text: "Déclaration préalable à l'embauche : fait ? ou pas ?" },
        { text: "Variables pour Sophie : HS de Thomas (combien ??)" },
        { text: "Registre du personnel à jour", done: true },
        { text: "Entretien annuel Julie : reporté (3e fois)" },
        { text: "Racheter du café", done: true },
      ],
    },
    {
      id: "planning",
      title: "Planning congés (à recopier dans l'Excel)",
      time: yesterday,
      preview: `Julie ? / Hugo ${dayNum(leaveStart)}-${dayNum(shift(leaveStart.toISOString(), 2))} ? / Thomas ferme…`,
      lines: [
        { text: "Planning congés (à recopier dans l'Excel)", heading: true },
        { text: `Julie : ${leave} ? (pas encore dit oui)` },
        { text: `Hugo : ${dayNum(leaveStart)}-${dayNum(shift(leaveStart.toISOString(), 2))} ? il m'a dit à l'oral` },
        { text: "Thomas : ferme la dernière semaine, à confirmer" },
        { text: "Karim : rien posé, lui demander" },
        { text: "Version Excel : planning_conges_v3_FINAL (2).xlsx" },
      ],
    },
    {
      id: "courses",
      title: "Courses",
      time: dayBefore,
      preview: "Pain, lait, piles pour la pointeuse",
      lines: [{ text: "Courses", heading: true }, { text: "Pain" }, { text: "Lait" }, { text: "Piles pour la pointeuse" }, { text: "Cadeau anniversaire Maman" }],
    },
  ];

  const notifications: LockNotification[] = [
    { app: "messages", title: "Julie Dubois", text: `Du coup je peux poser ${leave} ? Je dois réserver le train`, time: "maintenant", target: { app: "messages", id: "julie" } },
    { app: "mail", title: "Cabinet Morel", text: `Variables de paie de ${payMonth} : il me les faut avant ${weekday(thursday)}`, time: "7 min", target: { app: "mail", id: "morel" } },
    { app: "messages", title: "Karim Benali", text: "Du coup ma période d'essai c'est fini ou pas ? 😬", time: "16 min", target: { app: "messages", id: "karim" } },
    { app: "calendar", title: "Rappel", text: "Visite médicale Hugo ?? relancer la médecine du travail", time: "9:00", target: { app: "notes", id: "rh" } },
    { app: "messages", title: "Thomas · atelier", text: "Il me manque toujours son badge et son casier", time: "49 min", target: { app: "messages", id: "thomas" } },
  ];

  const pilot: PilotItem[] = [
    { id: "julie", kind: "Demande de congés", who: "Julie Dubois", when: cap(leave), detail: `Hugo est aussi absent le ${hugoOff}. L'atelier reste à 10 sur 12.`, action: { label: "Valider", done: "Validée. Julie la voit dans son espace salarié." } },
    { id: "karim", kind: "Fin de période d'essai", who: "Karim Benali", when: `Le ${dayMonth(trialEnd)}`, detail: `Point avec lui prévu le ${dayMonth(trialMeeting)}. Rappel envoyé.` },
    { id: "lea", kind: "Arrivée", who: "Léa Martin", when: cap(weekdayDay(arrival)), detail: `5 étapes sur 8 faites. Thomas prépare son poste avant le ${dayMonth(prepDeadline)}.` },
    { id: "hugo", kind: "Visite d'information et de prévention", who: "Hugo Petit", when: `Avant le ${dayMonth(visitDeadline)}`, detail: "La médecine du travail attend un créneau.", action: { label: "Noter le rendez-vous", done: "Noté. Hugo a reçu la date." } },
    { id: "paie", kind: `Paie de ${payMonth}`, who: "12 bulletins", when: "Calculés", detail: "Heures supplémentaires et absences du mois déjà reprises.", action: { label: "Vérifier", done: "Vérifiés. Prêts à être publiés." } },
  ];

  const photos: Photo[] = [
    { src: "/telephone/galerie/capture-tableur.jpg", label: "Capture d'écran", when: "Aujourd'hui 08:12" },
    { src: "/telephone/galerie/photo-postits.jpg", label: "Photo", when: "Aujourd'hui 07:55" },
    { src: "/telephone/galerie/photo-contrat.jpg", label: "Photo", when: `${yesterday} 18:41` },
    { src: "/telephone/galerie/capture-article.jpg", label: "Capture d'écran", when: `${yesterday} 12:17` },
    { src: "/telephone/galerie/photo-planning.jpg", label: "Photo", when: `${cap(dayBefore)} 19:03` },
    { src: "/telephone/galerie/photo-chien.jpg", label: "Photo", when: `${cap(dayBefore)} 08:30` },
  ];

  const events: LiveEvent[] = [
    { at: 8, kind: "message", conversation: "julie", title: "Julie Dubois", text: "Tu as vu mon message ? 🙏" },
    {
      at: 19,
      kind: "call",
      caller: "Cabinet Morel",
      lines: ["Allô, Claire ?", "Oui, c’est Sophie, du cabinet.", "Je vous appelle pour les éléments de paie… Il me les faudrait avant jeudi, vous pensez pouvoir me les envoyer ?", "Allô ? Claire, vous m’entendez ?", "Ah… je vous entends pas. Bon, je vous renvoie un mail."],
      voicemail: `« Claire, c'est Sophie. Je viens d'essayer de vous appeler. Il me faut les heures sup et les absences avant ${weekdayDay(thursday)} midi, sinon je lance les bulletins avec les chiffres du mois dernier et on régularisera le mois prochain. Et dites-moi la date d'arrivée de la nouvelle salariée, je ne l'ai pas. Merci ! »`,
    },
    { at: 54, kind: "battery" },
    {
      at: 58,
      kind: "mail",
      mail: {
        id: "spst-2",
        from: "Service de prévention et de santé au travail",
        subject: "Dernière relance : visite de M. Hugo Petit",
        preview: "Sans réponse de votre part, nous ne pourrons pas garantir un créneau avant l'échéance…",
        time: "maintenant",
        unread: true,
        body: ["Madame,", `Sans réponse de votre part, nous ne pourrons pas garantir un créneau avant le ${dayMonth(visitDeadline)}. Pour rappel, la visite d'information et de prévention est une obligation de l'employeur.`, "Le service de prévention et de santé au travail"],
      },
    },
    { at: 76, kind: "message", conversation: "karim", title: "Karim Benali", text: "Je peux passer te voir ce midi ? C'est pour l'attestation de la banque" },
    { at: 98, kind: "message", conversation: "thomas", title: "Thomas · atelier", text: `Léa demande où elle peut se garer ${weekday(arrival)} 😅` },
  ];

  return {
    photos,
    events,
    dateLabel: today.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: TZ }),
    weekdayLabel: today.toLocaleDateString("fr-FR", { weekday: "long", timeZone: TZ }),
    dayNumber: today.toLocaleDateString("fr-FR", { day: "numeric", timeZone: TZ }),
    conversations,
    mails,
    notes,
    notifications,
    pilot,
  };
}

export type Story = ReturnType<typeof buildStory>;
