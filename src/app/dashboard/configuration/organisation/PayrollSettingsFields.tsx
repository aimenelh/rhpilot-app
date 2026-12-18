"use client";
import { useState } from "react";
import { MaintenanceSettingsFields } from "./MaintenanceSettingsFields";
import type { SickPayRule } from "@/lib/payroll/bulletin/params";

import { FieldHint, Input, Select } from "@/components/ui/Field";

export type PayrollSettingsValues = {
  /** Effectif saisi par l'entreprise (vide : calcul automatique). */
  sickPayRule?: SickPayRule;
  workAccidentPayRule?: SickPayRule;
  payrollHeadcount: string;
  automaticHeadcount: string;
  /** Taux saisi par l'entreprise (vide : barème Urssaf). */
  mobilityRate: string;
  mobilityAutomatic: { rate: string; detail: string | null; checkedAt: string | null } | null;
  mobilityCommuneKnown: boolean;
  paidLeaveMethod: "OUVRABLES" | "OUVRES";
  paidLeaveWorkingDays: boolean[] | null;
  ijssSubrogation: boolean;
  workedSolidarityDay: boolean;
  mealVoucherFaceValue: string;
  mealVoucherEmployerShare: string;
  transportEmployerShare: string;
  prevoyance: Record<
    "cadre" | "nonCadre",
    Record<"employeeT1" | "employerT1" | "employeeT2" | "employerT2", string>
  >;
};

function RateInput({ name, defaultValue, label }: { name: string; defaultValue: string; label: string }) {
  return (
    <label className="block text-xs font-medium text-ink-soft">
      {label}
      <Input
        name={name}
        type="number"
        min="0"
        max="20"
        step="0.001"
        inputMode="decimal"
        defaultValue={defaultValue}
        placeholder="0"
        className="mt-1"
      />
    </label>
  );
}

export function PayrollSettingsFields({
  values: v,
  section,
  atmp,
}: {
  values: PayrollSettingsValues;
  section: string;
  atmp: string;
}) {
  const [method, setMethod] = useState(v.paidLeaveMethod);
  const [days, setDays] = useState(() => v.paidLeaveWorkingDays ?? [true, true, true, true, true, false, false]);
  if (section === "conges")
    return (
      <>
        <label>
          Comment comptez-vous les jours de congé ?
          <Select
            name="paidLeaveMethod"
            value={method}
            onChange={(e) => setMethod(e.target.value === "OUVRES" ? "OUVRES" : "OUVRABLES")}
          >
            <option value="OUVRABLES">Jours ouvrables · 30 par an</option>
            <option value="OUVRES">Jours ouvrés · 25 par an</option>
          </Select>
        </label>
        {method === "OUVRES" ? (
          <fieldset>
            <legend>Jours comptés pour les congés</legend>
            <p>Choisissez cinq jours pour l’entreprise. Ce calendrier s’applique aussi aux temps partiels.</p>
            <div className="cfgWeek">
              {["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"].map((label, i) => (
                <label className="cfgCheck" key={label}>
                  <input
                    type="checkbox"
                    checked={!!days[i]}
                    value="1"
                    name={"paidLeaveWorkingDays." + i}
                    onChange={(e) => setDays(days.map((b, k) => (k === i ? e.target.checked : b)))}
                  />
                  {label}
                </label>
              ))}
            </div>
            <small aria-live="polite">{days.filter(Boolean).length} jours sélectionnés sur 5</small>
          </fieldset>
        ) : (
          <p>Le calendrier de cinq jours est utilisé uniquement pour le décompte en jours ouvrés.</p>
        )}
        <label>
          Lundi de Pentecôte
          <Select name="workedSolidarityDay" defaultValue={v.workedSolidarityDay ? "1" : "0"}>
            <option value="0">Jour férié non travaillé</option>
            <option value="1">Travaillé pour la journée de solidarité</option>
          </Select>
        </label>
      </>
    );
  if (section === "avantages")
    return (
      <>
        <label>
          Part de l’abonnement de transport remboursée (%)
          <Input
            name="transportEmployerShare"
            type="number"
            min="50"
            max="100"
            step="0.01"
            required
            defaultValue={v.transportEmployerShare}
          />
        </label>
        <fieldset>
          <legend>Titres-restaurant</legend>
          <p>Si vous n’en proposez pas, laissez les deux champs vides.</p>
          <div className="cfgPair">
            <label>
              Valeur d’un titre (€)
              <Input
                name="mealVoucherFaceValue"
                type="number"
                placeholder="10"
                inputMode="decimal"
                min="0.01"
                max="100"
                step="0.01"
                defaultValue={v.mealVoucherFaceValue}
              />
            </label>
            <label>
              Part de l’entreprise (%)
              <Input
                name="mealVoucherEmployerShare"
                type="number"
                min="50"
                max="60"
                step="0.01"
                placeholder="50"
                defaultValue={v.mealVoucherEmployerShare}
              />
            </label>
          </div>
        </fieldset>
      </>
    );
  if (section === "cotisations")
    return (
      <>
        <label>
          Taux accidents du travail et maladies professionnelles (%)
          <Input
            type="number"
            name="atmpRate"
            min="0"
            max="100"
            inputMode="decimal"
            step="0.0001"
            defaultValue={atmp}
            placeholder="Ex. 0,90"
          />
        </label>
        <p>
          Reprenez le taux AT/MP de votre notification annuelle sur{" "}
          <a target="_blank" rel="noreferrer" href="https://www.net-entreprises.fr/">
            Net-entreprises
          </a>
          .
        </p>
        <label>
          Effectif retenu pour les cotisations
          <Input
            name="payrollHeadcount"
            type="number"
            min="0"
            step="0.01"
            defaultValue={v.payrollHeadcount}
            placeholder={"Calcul automatique · " + v.automaticHeadcount}
          />
        </label>
        <p>
          RH Pilot calcule un effectif de {v.automaticHeadcount} ce mois-ci. Saisissez une valeur uniquement si
          l’Urssaf retient un autre effectif.
        </p>
        <label>
          Versement mobilité (%)
          <Input
            name="mobilityRate"
            type="number"
            min="0"
            max="3.2"
            step="0.001"
            defaultValue={v.mobilityRate}
            placeholder={v.mobilityAutomatic ? v.mobilityAutomatic.rate + " % (automatique)" : "Calcul automatique"}
          />
        </label>
        <p>
          {v.mobilityCommuneKnown
            ? "Laissez vide pour utiliser le barème de la commune."
            : "Renseignez la commune dans l’adresse pour utiliser le barème automatique."}
        </p>
        {v.mobilityAutomatic?.detail ? (
          <details>
            <summary>Origine du taux</summary>
            <p>
              {v.mobilityAutomatic.detail} {v.mobilityAutomatic.checkedAt}
            </p>
          </details>
        ) : null}
      </>
    );
  if (section === "arrets")
    return (
      <>
        <label>
          Qui reçoit les indemnités journalières de la CPAM ?
          <Select name="ijssSubrogation" defaultValue={v.ijssSubrogation ? "1" : "0"}>
            <option value="1">L’entreprise (subrogation)</option>
            <option value="0">Le salarié directement</option>
          </Select>
        </label>
        <MaintenanceSettingsFields kind="sickPayRule" rule={v.sickPayRule} />
        <MaintenanceSettingsFields kind="workAccidentPayRule" rule={v.workAccidentPayRule} />
      </>
    );
  if (section === "prevoyance")
    return (
      <>
        <p>
          Reprenez les pourcentages de votre contrat. La première tranche va jusqu’au plafond de la Sécurité
          sociale, la seconde correspond à la part au-dessus.
        </p>
        {(["cadre", "nonCadre"] as const).map((k) => (
          <fieldset key={k}>
            <legend>{k === "cadre" ? "Cadres" : "Non-cadres"}</legend>
            {(["T1", "T2"] as const).map((t) => (
              <div key={t} className="cfgPair">
                <RateInput
                  name={"prevoyance." + k + ".employee" + t}
                  label={"Salarié · tranche " + t[1] + " (%)"}
                  defaultValue={v.prevoyance[k][`employee${t}`]}
                />
                <RateInput
                  name={"prevoyance." + k + ".employer" + t}
                  label={"Entreprise · tranche " + t[1] + " (%)"}
                  defaultValue={v.prevoyance[k][`employer${t}`]}
                />
              </div>
            ))}
            {k === "cadre" ? (
              <FieldHint>
                Pour les cadres, RH Pilot applique au minimum 1,50 % à la part de l’entreprise sur la première
                tranche.
              </FieldHint>
            ) : null}
          </fieldset>
        ))}
      </>
    );
  return null;
}
