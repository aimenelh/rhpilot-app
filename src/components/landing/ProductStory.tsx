import Link from "next/link";
import { renderNotificationEmail, withEmailBranding } from "@/lib/email";
import { formatRelativeDueDate } from "@/lib/urgency";
import s from "./ProductStory.module.css";

// Deux moments du quotidien, montrés avec les vrais rendus du logiciel :
// l'e-mail de résumé tel que le reçoit un responsable (même gabarit que
// l'envoi réel, lib/email), puis une réponse du Copilote. Les dates suivent le
// jour de la visite ; l'entreprise et les salariés sont fictifs.

const DAY = 86_400_000;

function digestEmail(todayIso: string) {
  const today = new Date(todayIso);
  const at = (days: number) => new Date(today.getTime() + days * DAY);
  const item = (label: string, days: number) => ({ label, meta: formatRelativeDueDate(at(days), today), url: "#" });
  const sections = [
    { title: "En retard", items: [item("Transmettre la DPAE (Léa Martin)", -1)] },
    { title: "Aujourd'hui", items: [item("Confirmer le rendez-vous de visite médicale (Julie Dubois)", 0)] },
    {
      title: "Cette semaine",
      items: [item("Préparer le premier jour (Léa Martin)", 4), item("Entretien de fin de période d’essai (Karim Benali)", 6)],
    },
  ];
  const html = renderNotificationEmail({
    greeting: "Bonjour Claire,",
    intro: "Voici votre résumé hebdomadaire des actions de l’organisation en retard ou à échéance proche :",
    summary: { overdueCount: 1, todayCount: 1, thisWeekCount: 2 },
    sections,
    ctaLabel: "Ouvrir RH Pilot",
    ctaUrl: "#",
  });
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><base target="_blank"><style>body{margin:0;background:#fff}a{pointer-events:none}</style></head><body>${withEmailBranding(html)}</body></html>`;
}

function trialEnds(todayIso: string) {
  const today = new Date(todayIso);
  const label = (days: number) =>
    new Date(today.getTime() + days * DAY).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "Europe/Paris" });
  return [
    { name: "Karim Benali", job: "Technicien", end: label(9), next: "Entretien à prévoir" },
    { name: "Nicolas Fabre", job: "Développeur", end: label(16), next: "Délai de prévenance vérifié" },
    { name: "Julien Marchand", job: "Commercial", end: label(23), next: "Bilan à préparer" },
  ];
}

export function ProductStory({ today }: { today: string }) {
  const rows = trialEnds(today);
  return (
    <section className={s.tour} id="product-story" aria-labelledby="product-story-title">
      <div className={s.inner}>
        <h2 id="product-story-title" className={s.heading}>
          Le logiciel au quotidien
        </h2>

        <article className={s.row}>
          <div className={s.text}>
            <h3>Un résumé par e-mail</h3>
            <p>
              Chaque responsable reçoit ses actions en retard et celles à venir, chaque jour ou chaque semaine,
              selon son choix. L’historique des envois indique qui a été relancé, et quand.
            </p>
            <p className={s.fine}>Ci-contre, l’e-mail tel qu’il arrive dans la messagerie.</p>
          </div>
          <figure className={s.mail}>
            <div className={s.mailHead}>
              <p>
                <span>De</span> RH Pilot
              </p>
              <p>
                <span>Objet</span> RH Pilot : 4 actions à surveiller
              </p>
            </div>
            <iframe className={s.mailBody} title="Exemple de résumé hebdomadaire envoyé par RH Pilot" srcDoc={digestEmail(today)} loading="lazy" tabIndex={-1} />
          </figure>
        </article>

        <article className={s.row} id="copilote">
          <div className={s.text}>
            <h3>Le Copilote RH</h3>
            <p>
              Une question sur vos salariés ou vos échéances, posée avec vos mots : le Copilote répond à partir
              des fiches et des parcours de votre espace, et propose la suite, un rappel ou un bilan.
            </p>
            <p className={s.fine}>Il ne lit que les données de votre organisation, et ne décide de rien à votre place.</p>
          </div>
          <figure className={s.answer}>
            <p className={s.question}>Qui termine sa période d’essai dans le mois ?</p>
            <p className={s.reply}>Trois salariés, dans l’ordre des échéances :</p>
            <table className={s.table}>
              <thead>
                <tr>
                  <th scope="col">Salarié</th>
                  <th scope="col">Fin d’essai</th>
                  <th scope="col">Dans son parcours</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.name}>
                    <td>
                      {row.name}
                      <small>{row.job}</small>
                    </td>
                    <td>{row.end}</td>
                    <td>{row.next}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className={s.actions}>
              <span>Programmer un rappel</span>
              <span>Ouvrir le dossier de Karim</span>
            </p>
          </figure>
        </article>

        <p className={s.more}>
          <Link href="/services#demo">Essayer le logiciel sans compte</Link>
        </p>
      </div>
    </section>
  );
}
