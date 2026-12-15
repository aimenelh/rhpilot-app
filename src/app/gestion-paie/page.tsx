import { PilotSite } from "@/components/pilot/PilotSite";
import { LivePayslip } from "@/components/landing/payroll/LivePayslip";
import { PayrollMonth } from "@/components/landing/payroll/PayrollHub";
import { computePayslipDemo, DEFAULT_DEMO_INPUT } from "@/components/landing/payroll/payslipDemo";
import s from "@/components/landing/payroll/PayrollHub.module.css";

export const metadata = {
  title: "Gestion de la paie",
  description:
    "Calculez un bulletin en direct avec le moteur de RH Pilot : cotisations ligne par ligne, net social, coût employeur, règles et sources officielles.",
};

export default function Page() {
  const initial = computePayslipDemo(DEFAULT_DEMO_INPUT);
  return (
    <PilotSite section="gestion-paie">
      <div className={s.page}>
        <section id="bulletin" className="native-inner">
          <h2>Simuler un bulletin</h2>
          <p>
            Exemple fictif. Le calcul de paie est en accès anticipé sur invitation. La DSN est produite en fichier
            d’essai, à déposer en mode test sur net-entreprises.
          </p>
          <div className={s.demo}>
            <LivePayslip initial={initial} />
          </div>
        </section>
        <PayrollMonth />
      </div>
    </PilotSite>
  );
}
