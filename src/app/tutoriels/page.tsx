import { PilotSite } from "@/components/pilot/PilotSite";
import { TutorialGuide } from "@/components/landing/TutorialGuide";
import styles from "@/components/landing/TutorialGuide.module.css";

export const metadata = {
  title: "Tutoriels",
  description:
    "Les principales fonctions de RH Pilot en vidéo : créer son espace, ajouter un salarié, suivre les échéances, gérer les absences.",
};

export default function Page() {
  return (
    <PilotSite section="tutoriels">
      <section id="videos" className="native-inner">
        <h2>Les tutoriels en vidéo</h2>
        <p>Avec Maxime Dekens, assistant RH dans l’hôtellerie.</p>
      </section>
      <div className={styles.page}>
        <TutorialGuide />
      </div>
    </PilotSite>
  );
}
