import { MarketingHeader } from "./MarketingHeader";
import { MarketingFooter } from "./MarketingFooter";
import { ClosingCta } from "./ClosingCta";
import { SoftwareSandbox } from "./SoftwareSandbox";
import { HeroFact } from "./HeroFact";
import { PERSONNAGES } from "./personnages";
import h from "./payroll/PayrollHub.module.css";

// Page « Le logiciel » : on l'essaie avant de le lire. Les ancres #parcours,
// #salaries, #echeances, #copilote (dans la démonstration) et #demo restent
// celles du menu.

const BEYOND = [
  { title: "Les justificatifs par étape", text: "Contrat signé, accusé de DPAE, convocation : chaque étape garde son justificatif, retrouvable depuis la fiche du salarié." },
  { title: "Un résumé par e-mail", text: "Chaque jour ou chaque semaine, au choix : les actions en retard, celles du jour et celles de la semaine. Vous pouvez aussi relancer le responsable d’une tâche depuis la liste." },
  { title: "Les données reprises en paie", text: "Les salariés, leurs absences et leurs arrêts enregistrés ici sont repris dans le calcul de la paie, sur le palier Pro." },
];

export function SoftwareOverview({ today }: { today: string }) {
  return (
    <div className={h.page}>
      <MarketingHeader />
      <main id="main-content">
        <section className={h.hero} aria-labelledby="software-title">
          <div className={h.inner}>
            <div className={h.heroHead}>
              <div>
                <h1 id="software-title" className={h.title}>
                  Découvrir le logiciel
                </h1>
                <p className={h.intro}>
                  Essayez RH Pilot ici, sans créer de compte. Ajoutez une embauche, une fin de période d’essai ou une
                  visite médicale : le parcours daté apparaît dans la liste, dans l’équipe et dans le calendrier.
                </p>
              </div>
              <HeroFact peep={PERSONNAGES.carreExplique}
                className={h.heroScene}
                ask="Léa arrive dans dix jours. On prépare quoi ?"
                value="8 étapes"
                note="datées et attribuées, du contrat de travail au suivi de la visite médicale."
              />
            </div>
            <div className={h.demo} id="demo">
              <SoftwareSandbox today={today} />
            </div>
          </div>
        </section>

        <section className={h.how} aria-labelledby="software-beyond-title">
          <div className={h.inner}>
            <h2 id="software-beyond-title" className={h.h2Small}>
              Aussi dans le logiciel
            </h2>
            <div className={h.howGrid}>
              {BEYOND.map((item) => (
                <div key={item.title}>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

      </main>
      <ClosingCta />
      <MarketingFooter />
    </div>
  );
}
