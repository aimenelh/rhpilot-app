import { PilotSite } from "@/components/pilot/PilotSite";

export const metadata = {
  title: "Sécurité",
  description:
    "Comment RH Pilot protège vos données RH : cloisonnement entre organisations, hébergement dans l’Union européenne, authentification, journal des actions.",
};
const PILLARS = [
  {
    title: "Données cloisonnées",
    text: "Chaque organisation cliente est isolée : ses données ne sont jamais mêlées à celles d’une autre entreprise.",
  },
  {
    title: "Hébergement dans l’Union européenne",
    text: "Base de données Neon en Union européenne. Les fonctions applicatives Vercel sont configurées à Francfort (fra1). La liste des sous-traitants figure plus bas.",
    eu: true,
  },
  {
    title: "Authentification confiée à Clerk",
    text: "Les connexions et les mots de passe sont gérés par Clerk, un service spécialisé. RH Pilot ne stocke aucun mot de passe.",
  },
  {
    title: "Journal des actions",
    text: "Les actions importantes sont journalisées et consultables en cas de besoin.",
  },
  {
    title: "Aucune revente de données",
    text: "Les données ne sont jamais vendues à des tiers, ni utilisées pour entraîner une IA sans consentement explicite préalable.",
  },
];

const VENDORS = [
  { name: "Neon", role: "Base de données (UE)", src: "/logos/neon.png", w: 581, h: 194, dark: false },
  { name: "Clerk", role: "Authentification", src: "/logos/clerk.png", w: 580, h: 197, dark: false },
  { name: "Resend", role: "E-mails transactionnels", src: "/logos/resend.png", w: 712, h: 199, dark: true },
  { name: "Vercel", role: "Hébergement de l’application", src: "/logos/vercel.png", w: 800, h: 201, dark: false },
];

export default function Page() {
  return (
    <PilotSite section="securite">
      <div id="engagements" className="native-inner">
        <h2>Les mesures en place</h2>
        {PILLARS.map((item) => (
          <details key={item.title}>
            <summary>{item.title}</summary>
            <p>{item.text}</p>
          </details>
        ))}
        <h2 className="mt-12">Sous-traitants</h2>
        {VENDORS.map((item) => (
          <p key={item.name}>
            <b>{item.name}</b> · {item.role}
          </p>
        ))}
        <h2 className="mt-12">Vos droits sur vos données</h2>
        <p>
          <a href="/confidentialite">Consulter la politique de confidentialité</a> ou écrire à{" "}
          <a href="mailto:contact@rhpilot.fr">contact@rhpilot.fr</a>.
        </p>
      </div>
    </PilotSite>
  );
}
