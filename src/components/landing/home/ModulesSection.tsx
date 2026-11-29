import Link from "next/link";
import { PERSONNAGES, type Personnage } from "../personnages";
import s from "./ModulesSection.module.css";

// Les trois modules, en colonnes : la personne concernée, ce que le module
// fait, trois étapes datées à partir du jour de la visite, et un lien.

const DAY = 86_400_000;

function dates(todayIso: string) {
  const today = new Date(todayIso);
  const label = (time: number) =>
    new Date(time).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "Europe/Paris" });
  const plus = (days: number) => label(today.getTime() + days * DAY);
  // Fin du mois en cours, ou du suivant si on y est presque.
  const end = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 0, 12));
  const payday = end.getTime() - today.getTime() < 4 * DAY ? Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 2, 0, 12) : end.getTime();
  return { plus, payday: label(payday) };
}

export function ModulesSection({ today }: { today: string }) {
  const { plus, payday } = dates(today);
  const modules = [
    {
      key: "suivi",
      peep: PERSONNAGES.arriveMarche,
      title: "Le suivi RH",
      text: "Une embauche, une fin de période d’essai, une visite médicale : chaque événement devient une liste d’étapes datées, chacune avec son responsable et ses rappels.",
      steps: [
        { label: "Préparer le contrat de travail", date: plus(3) },
        { label: "Déclarer la DPAE", date: plus(8) },
        { label: "Demander la visite médicale", date: plus(26) },
      ],
      href: "/services",
      link: "Le logiciel",
    },
    {
      key: "paie",
      peep: PERSONNAGES.chemisePois,
      title: "La paie",
      text: "Les absences et les congés saisis dans le suivi sont repris. Chaque ligne du bulletin montre sa base, son taux et sa source ; vous validez avant la publication.",
      steps: [
        { label: "Absences et congés repris" },
        { label: "Bulletins calculés et contrôlés" },
        { label: "Bulletins prêts à valider", date: payday },
      ],
      note: "En accès anticipé, sur invitation.",
      href: "/gestion-paie",
      link: "La gestion de la paie",
    },
    {
      key: "espace",
      peep: PERSONNAGES.marcheTelephone,
      title: "L’espace salarié",
      text: "Chaque salarié retrouve ses bulletins, ses congés et ses documents sur son téléphone ou son ordinateur. Les comptes salariés ne sont pas facturés.",
      steps: [
        { label: "Bulletin du mois publié", date: payday },
        { label: "Demande de congés reçue" },
        { label: "Documents de fin de contrat en ligne" },
      ],
      href: "/espace-salarie",
      link: "L’espace salarié",
    },
  ];

  return (
    <section className={s.section} aria-labelledby="modules-title" id="modules">
      <div className={s.inner}>
        <div className={s.head}>
          <h2 id="modules-title">Le suivi RH, la paie et l’espace salarié</h2>
          <p>
            Les trois modules partagent les mêmes fiches salariés. Une information saisie une fois, une date
            d’embauche ou un arrêt, sert partout.
          </p>
        </div>
        <div className={s.cols}>
          {modules.map((module) => (
            <article key={module.key} className={s.col}>
              <Peep peep={module.peep} />
              <h3>{module.title}</h3>
              <p className={s.text}>{module.text}</p>
              <ol className={s.steps}>
                {module.steps.map((step) => (
                  <li key={step.label}>
                    <span>{step.label}</span>
                    {step.date ? <time>{step.date}</time> : null}
                  </li>
                ))}
              </ol>
              {module.note ? <p className={s.note}>{module.note}</p> : null}
              <Link href={module.href} className={s.link}>
                {module.link}
              </Link>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function Peep({ peep }: { peep: Personnage }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img className={s.peep} src={peep.src} width={peep.width} height={peep.height} alt="" aria-hidden="true" loading="lazy" />
  );
}
