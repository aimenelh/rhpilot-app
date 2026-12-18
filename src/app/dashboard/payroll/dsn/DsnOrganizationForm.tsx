"use client";

import { dsnDeclaresApeCodes, dsnNormForMonth } from "@/lib/payroll/dsn-norm";
import { useFormState, useFormStatus } from "react-dom";
import { saveDsnOrganizationSettings, type DsnFormState } from "./dsnActions";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="rounded-lg bg-brand-primary px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50">
      {pending ? "Enregistrement…" : "Enregistrer la configuration DSN"}
    </button>
  );
}

export default function DsnOrganizationForm({ initial, year }: { year: number; initial: { contactName: string; contactEmail: string; contactPhone: string; declaredContactType: string; enterpriseApenCode: string; urssafSiret: string; retirementSiret: string; paymentBic: string; paymentAccountConfigured: boolean; subrogationBic: string; subrogationAccountConfigured: boolean; sepaMandatesConfirmed: boolean } }) {
  const [state, action] = useFormState<DsnFormState, FormData>(saveDsnOrganizationSettings, undefined);
  return (
    <form action={action} className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      <input type="hidden" name="dsnYear" value={year} />
      <h3 className="dsnGroup">Contact DSN</h3>
      <label className="text-sm text-ink-soft">Nom du contact DSN<input name="contactName" required defaultValue={initial.contactName} className="mt-1.5 w-full rounded-lg border border-surface-border px-3 py-2.5 text-sm text-ink" /></label>
      <label className="text-sm text-ink-soft">E-mail du contact<input name="contactEmail" type="email" required defaultValue={initial.contactEmail} className="mt-1.5 w-full rounded-lg border border-surface-border px-3 py-2.5 text-sm text-ink" /></label>
      <label className="text-sm text-ink-soft">Téléphone du contact<input name="contactPhone" required defaultValue={initial.contactPhone} className="mt-1.5 w-full rounded-lg border border-surface-border px-3 py-2.5 text-sm text-ink" /></label>
      <label className="text-sm text-ink-soft">Type de contact · S20.G00.07.004
        <select name="declaredContactType" required defaultValue={initial.declaredContactType} className="mt-1.5 w-full rounded-lg border border-surface-border bg-white px-3 py-2.5 text-sm text-ink">
          <option value="">Sélectionner</option><option value="04">04 : Recouvrement Sécurité sociale / chômage / AGS</option><option value="05">05 : Recouvrement retraite complémentaire et autres</option><option value="08">08 : Contact général hors typologies 01 à 07 et 09</option><option value="01">01 : Indemnités journalières</option><option value="02">02 : Fins de contrat France Travail</option><option value="06">06 : Identification des salariés (NIR)</option><option value="07">07 : Identification établissement (SIRET)</option><option value="15">15 : Congés payés</option><option value="16">16 : Formation professionnelle</option>
        </select>
        <span className="mt-1 block text-xs leading-5 text-ink-faint">Pour un contact paie/charges sociales classique, le type 04 est généralement le plus proche. Le choix reste sous votre responsabilité déclarative.</span>
      </label>
      <h3 className="dsnGroup">Organismes</h3>
      {dsnDeclaresApeCodes(dsnNormForMonth(year)) ? (
        <label className="text-sm text-ink-soft">
          Code APEN · S21.G00.06.003
          <input name="enterpriseApenCode" required defaultValue={initial.enterpriseApenCode} placeholder="6201Z" maxLength={5} className="mt-1.5 w-full rounded-lg border border-surface-border px-3 py-2.5 text-sm uppercase text-ink" />
          <span className="mt-1 block text-xs leading-5 text-ink-faint">
            Code de l’entreprise. Pour décembre 2026, vérifiez la nomenclature acceptée par votre version de Dsn-Val.
          </span>
        </label>
      ) : (
        <p>La norme {dsnNormForMonth(year)} ne demande plus le code APEN. Celui des anciens mois est conservé.</p>
      )}
      <label className="text-sm text-ink-soft">SIRET de votre Urssaf<input name="urssafSiret" defaultValue={initial.urssafSiret} inputMode="numeric" maxLength={14} className="mt-1.5 w-full rounded-lg border border-surface-border px-3 py-2.5 text-sm text-ink" /><span className="mt-1 block text-xs text-ink-faint">Recopiez l'identifiant de votre notification d'affiliation.</span></label>
      <label className="text-sm text-ink-soft">SIRET de la caisse de retraite<input name="retirementSiret" defaultValue={initial.retirementSiret} inputMode="numeric" maxLength={14} className="mt-1.5 w-full rounded-lg border border-surface-border px-3 py-2.5 text-sm text-ink" /><span className="mt-1 block text-xs text-ink-faint">Identifiant de paiement Agirc-Arrco fourni par la caisse, distinct du code du groupe.</span></label>
      <h3 className="dsnGroup">Prélèvement</h3>
      <label className="text-sm text-ink-soft">IBAN du compte de prélèvement<input name="paymentIban" autoComplete="off" placeholder={initial.paymentAccountConfigured ? "Compte enregistré · laisser vide pour le conserver" : "FR…"} maxLength={40} className="mt-1.5 w-full rounded-lg border border-surface-border px-3 py-2.5 text-sm text-ink" /><span className="mt-1 block text-xs text-ink-faint">Le numéro est chiffré et ne sera pas réaffiché.</span></label>
      <label className="text-sm text-ink-soft">BIC<input name="paymentBic" defaultValue={initial.paymentBic} autoComplete="off" maxLength={11} className="mt-1.5 w-full rounded-lg border border-surface-border px-3 py-2.5 text-sm text-ink" /></label>
      <div className="md:col-span-2 lg:col-span-3 rounded-xl border border-surface-border bg-surface-subtle/40 p-4">
        <p className="text-sm font-semibold text-ink">Compte de réception des IJSS subrogées</p>
        <p className="mt-1 text-xs leading-5 text-ink-faint">À renseigner si l'entreprise pratique la subrogation. Ce compte peut être différent du compte de prélèvement des organismes.</p>
        <div className="mt-3 grid gap-4 md:grid-cols-2">
          <label className="text-sm text-ink-soft">IBAN de réception des IJSS<input name="subrogationIban" autoComplete="off" placeholder={initial.subrogationAccountConfigured ? "Compte enregistré · laisser vide pour le conserver" : "FR…"} maxLength={40} className="mt-1.5 w-full rounded-lg border border-surface-border px-3 py-2.5 text-sm text-ink" /><span className="mt-1 block text-xs text-ink-faint">Le numéro est chiffré et ne sera pas réaffiché.</span></label>
          <label className="text-sm text-ink-soft">BIC de réception<input name="subrogationBic" defaultValue={initial.subrogationBic} autoComplete="off" maxLength={11} className="mt-1.5 w-full rounded-lg border border-surface-border px-3 py-2.5 text-sm text-ink" /></label>
        </div>
      </div>
      <label className="md:col-span-2 lg:col-span-3 flex items-start gap-2 text-sm text-ink-soft"><input type="checkbox" name="sepaMandatesConfirmed" value="1" defaultChecked={initial.sepaMandatesConfirmed} className="mt-1" />Les mandats SEPA pour ce compte sont enregistrés auprès de l'Urssaf, de la caisse de retraite et de la DGFiP. Le fichier de test ne déclenche aucun prélèvement.</label>
      <div className="md:col-span-2 lg:col-span-3 flex flex-wrap items-center gap-3"><SubmitButton /><p className="text-xs text-ink-faint">Pendant la phase pilote, RH Pilot produit uniquement des fichiers d'essai.</p></div>
      {state?.error ? <p className="md:col-span-2 lg:col-span-3 rounded-lg bg-accent-amber/10 px-3 py-2 text-sm text-accent-amber" role="alert">{state.error}</p> : null}
      {state?.success ? <p className="md:col-span-2 lg:col-span-3 rounded-lg bg-surface-subtle px-3 py-2 text-sm text-ink-soft" role="status">{state.success}</p> : null}
    </form>
  );
}
