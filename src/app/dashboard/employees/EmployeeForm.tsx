"use client";

import { useFormState, useFormStatus } from "react-dom";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input, Label, Select, FieldHint } from "@/components/ui/Field";
import type { EmployeeFormState } from "./actions";
import { isWeekend } from "@/lib/format";
import { isProbationActive } from "@/lib/probationTracking";
import { defaultScheduleForWeeklyHours, monthlyHoursFromWeekly } from "@/lib/contractWorkTime";

type ManagerOption = { id: string; label: string };

type DefaultValues = {
  firstName: string;
  lastName: string;
  civility: string; // "" | "MME" | "M" | "AUTRE"
  professionalCategory: string; // "" | "CADRE" | "AGENT_DE_MAITRISE" | "EMPLOYE" | "OUVRIER" | "AUTRE"
  position: string;
  hireDate: string; // format YYYY-MM-DD
  contractType: string; // "" | "CDI" | "CDD" | "APPRENTISSAGE" | "PROFESSIONNALISATION"
  contractEndDate: string; // "" ou YYYY-MM-DD : pertinent pour CDD/apprentissage/professionnalisation
  weeklyHours: string; // durée contractuelle hebdomadaire
  weeklySchedule: string[]; // lundi → dimanche
  workScheduleEffectiveFrom: string; // date d'effet du temps de travail
  probationDuration: string; // "" ou un nombre en chaîne
  probationDurationUnit: string; // "" | "DAYS" | "WEEKS" | "MONTHS"
  nextMedicalVisitDate: string; // "" ou YYYY-MM-DD
  managerMembershipId: string;
  dependentChildren: string; // "" = non renseigné
};

// Durées maximales légales de la période d'essai en CDI, article
// L1221-19 du Code du travail. Ce sont des plafonds, pas des valeurs
// imposées : une convention collective peut prévoir plus court,
// jamais plus long (confirmé par la loi DDADUE du 9 mars 2023, qui a
// mis fin aux rares régimes de branche antérieurs à 2008 qui
// dépassaient encore ces plafonds).
const CDI_PROBATION_MONTHS: Record<string, number> = {
  CADRE: 4,
  AGENT_DE_MAITRISE: 3,
  EMPLOYE: 2,
  OUVRIER: 2,
};

const CATEGORY_LABELS: Record<string, string> = {
  CADRE: "cadre",
  AGENT_DE_MAITRISE: "agent de maîtrise ou technicien",
  EMPLOYE: "employé",
  OUVRIER: "ouvrier",
};

const WEEK_DAYS = ["Lun.", "Mar.", "Mer.", "Jeu.", "Ven.", "Sam.", "Dim."];

// Article L1242-10 : en CDD, un jour d'essai par semaine de contrat,
// plafonné à 2 semaines pour un contrat de 6 mois ou moins, et à 1
// mois au-delà, quelle que soit la durée totale du contrat.
function computeCddProbationDays(hireDate: string, contractEndDate: string): number | null {
  if (!hireDate || !contractEndDate) return null;
  const start = new Date(hireDate);
  const end = new Date(contractEndDate);
  const durationDays = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  if (durationDays <= 0) return null;

  if (durationDays <= 182) {
    return Math.max(1, Math.min(Math.floor(durationDays / 7), 14));
  }
  return 30;
}

function getLegalProbationSuggestion(
  contractType: string,
  professionalCategory: string,
  hireDate: string,
  contractEndDate: string,
  weeksCompany: string,
  weeksCfa: string
): { duration: string; unit: string; hint: string } | null {
  if (contractType === "CDI") {
    const months = CDI_PROBATION_MONTHS[professionalCategory];
    if (!months) return null;
    return {
      duration: String(months),
      unit: "MONTHS",
      hint: `Délai légal maximum selon le Code du travail (art. L1221-19) pour un ${CATEGORY_LABELS[professionalCategory]} en CDI : ${months} mois. Votre convention collective peut prévoir une durée plus courte, jamais plus longue. Vous pouvez modifier ce champ si besoin.`,
    };
  }
  if (contractType === "CDD") {
    const days = computeCddProbationDays(hireDate, contractEndDate);
    if (days == null) return null;
    return {
      duration: String(days),
      unit: "DAYS",
      hint: `Délai légal maximum selon le Code du travail (art. L1242-10) pour un CDD de cette durée : ${days} jour${days > 1 ? "s" : ""}. Votre convention collective peut prévoir une durée plus courte, jamais plus longue. Vous pouvez modifier ce champ si besoin.`,
    };
  }
  if (contractType === "APPRENTISSAGE") {
    const wc = parseInt(weeksCompany, 10);
    const wf = parseInt(weeksCfa, 10);
    if (Number.isNaN(wc) || Number.isNaN(wf)) return null;
    const calendarDays = computeApprenticeshipProbationDays(hireDate, wc, wf);
    if (calendarDays == null) return null;
    return {
      duration: String(calendarDays),
      unit: "DAYS",
      hint: `Estimation basée sur le rythme déclaré (${wc} semaine${wc > 1 ? "s" : ""} en entreprise / ${wf} semaine${wf > 1 ? "s" : ""} en CFA) pour atteindre 45 jours de présence effective, hors week-ends et jours fériés (art. L6222-18). Ajustez cette date directement si vous savez que le rythme réel diffère (vacances de CFA, période estivale...).`,
    };
  }
  return null;
}

function isProbationSuggestionRelevant(
  hireDate: string,
  suggestion: { duration: string; unit: string }
): boolean {
  if (!hireDate) return true;
  const parsedHireDate = new Date(`${hireDate}T00:00:00`);
  if (Number.isNaN(parsedHireDate.getTime())) return true;

  return isProbationActive({
    hireDate: parsedHireDate,
    probationDuration: Number(suggestion.duration),
    probationDurationUnit: suggestion.unit as "DAYS" | "WEEKS" | "MONTHS",
  });
}

// Article L6222-18 : période probatoire de l'apprenti fixée à 45 jours
// de présence effective en entreprise (consécutifs ou non), hors
// semaines de CFA. Calcul jour par jour à partir d'un rythme
// d'alternance déclaré (ex. 2 semaines entreprise / 1 semaine CFA),
// en semaines "glissantes" depuis la date d'embauche — on ne connaît
// pas le calendrier réel du CFA, donc pas d'alignement sur de vraies
// semaines civiles.
function getEasterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

function getFrenchPublicHolidays(year: number): Set<string> {
  const addDays = (date: Date, days: number) => {
    const d = new Date(date);
    d.setDate(d.getDate() + days);
    return d;
  };
  const toKey = (d: Date) => d.toISOString().slice(0, 10);
  const easter = getEasterSunday(year);

  return new Set(
    [
      new Date(year, 0, 1),
      new Date(year, 4, 1),
      new Date(year, 4, 8),
      new Date(year, 6, 14),
      new Date(year, 7, 15),
      new Date(year, 10, 1),
      new Date(year, 10, 11),
      new Date(year, 11, 25),
      addDays(easter, 1), // lundi de Pâques
      addDays(easter, 39), // Ascension
      addDays(easter, 50), // lundi de Pentecôte
    ].map(toKey)
  );
}

function computeApprenticeshipProbationDays(
  hireDate: string,
  weeksCompany: number,
  weeksCfa: number
): number | null {
  if (!hireDate || weeksCompany <= 0) return null;
  const cycleLength = weeksCompany + weeksCfa;
  if (cycleLength <= 0) return null;

  const start = new Date(hireDate);
  let effectiveDays = 0;
  const holidayCache: Record<number, Set<string>> = {};
  const maxIterations = 365 * 3; // garde-fou anti-boucle infinie

  for (let i = 0; i < maxIterations; i++) {
    const current = new Date(start);
    current.setDate(current.getDate() + i);

    const dayOfWeek = current.getDay(); // 0 = dimanche, 6 = samedi
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

    const weekIndexInCycle = Math.floor(i / 7) % cycleLength;
    const isCompanyWeek = weekIndexInCycle < weeksCompany;

    const year = current.getFullYear();
    if (!holidayCache[year]) holidayCache[year] = getFrenchPublicHolidays(year);
    const isHoliday = holidayCache[year].has(current.toISOString().slice(0, 10));

    if (!isWeekend && isCompanyWeek && !isHoliday) {
      effectiveDays++;
      if (effectiveDays >= 45) return i;
    }
  }
  return null;
}
function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" data-tour="submit-employee" disabled={pending}>
      {pending ? "Enregistrement..." : label}
    </Button>
  );
}

export function EmployeeForm({
  sites,
  action,
  defaultValues,
  potentialManagers,
  submitLabel,
}: {
  action: (state: EmployeeFormState, formData: FormData) => Promise<EmployeeFormState>;
  defaultValues: DefaultValues;
  potentialManagers: ManagerOption[];
  sites?: {id:string;name:string}[];
  submitLabel: string;
}) {
  const [state, formAction] = useFormState<EmployeeFormState, FormData>(action, undefined);
  const [contractType, setContractType] = useState(defaultValues.contractType);
  const [hireDate, setHireDate] = useState(defaultValues.hireDate);
  const [contractEndDate, setContractEndDate] = useState(defaultValues.contractEndDate);
  const [professionalCategory, setProfessionalCategory] = useState(defaultValues.professionalCategory);
  const [probationDuration, setProbationDuration] = useState(defaultValues.probationDuration);
  const [probationDurationUnit, setProbationDurationUnit] = useState(
    defaultValues.probationDurationUnit || "MONTHS"
  );
  // Dès que quelqu'un touche directement à la durée ou à l'unité, on
  // arrête de la recalculer automatiquement en arrière-plan — sinon
  // un ajustement manuel pour coller à une convention collective
  // serait écrasé au moindre changement de date. Une valeur déjà
  // présente à l'ouverture du formulaire (fiche existante) compte
  // aussi comme "déjà décidée par quelqu'un".
  const [probationTouched, setProbationTouched] = useState(Boolean(defaultValues.probationDuration));
  // Rythme d'alternance déclaré, uniquement pour aider au calcul —
  // volontairement non transmis avec le formulaire (pas de `name`),
  // donc rien de nouveau à stocker en base pour cette première
  // version.
  const [weeksCompany, setWeeksCompany] = useState("2");
  const [weeksCfa, setWeeksCfa] = useState("1");
  const [weeklyHours, setWeeklyHours] = useState(defaultValues.weeklyHours);
  const [weeklySchedule, setWeeklySchedule] = useState<string[]>(
    defaultValues.weeklySchedule.length === 7 ? defaultValues.weeklySchedule : ["", "", "", "", "", "", ""]
  );
  const [scheduleTouched, setScheduleTouched] = useState(defaultValues.weeklySchedule.some(Boolean));
  const [workScheduleEffectiveFrom, setWorkScheduleEffectiveFrom] = useState(defaultValues.workScheduleEffectiveFrom);

  const showContractEndDate = ["CDD", "APPRENTISSAGE", "PROFESSIONNALISATION"].includes(contractType);

  useEffect(() => {
    if (scheduleTouched) return;
    const parsed = Number(weeklyHours.replace(",", "."));
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 60) {
      setWeeklySchedule(["", "", "", "", "", "", ""]);
      return;
    }
    setWeeklySchedule(defaultScheduleForWeeklyHours(parsed).map((hours) => String(hours)));
  }, [weeklyHours, scheduleTouched]);

  useEffect(() => {
    if (probationTouched) return;
    const suggestion = getLegalProbationSuggestion(
      contractType,
      professionalCategory,
      hireDate,
      contractEndDate,
      weeksCompany,
      weeksCfa
    );
    if (suggestion && isProbationSuggestionRelevant(hireDate, suggestion)) {
      setProbationDuration(suggestion.duration);
      setProbationDurationUnit(suggestion.unit);
    } else {
      setProbationDuration("");
    }
  }, [contractType, professionalCategory, hireDate, contractEndDate, weeksCompany, weeksCfa, probationTouched]);

  const rawLegalSuggestion = getLegalProbationSuggestion(
    contractType,
    professionalCategory,
    hireDate,
    contractEndDate,
    weeksCompany,
    weeksCfa
  );
  const probationSuggestionRelevant =
    rawLegalSuggestion !== null && isProbationSuggestionRelevant(hireDate, rawLegalSuggestion);
  const legalSuggestion = probationSuggestionRelevant ? rawLegalSuggestion : null;
  const parsedWeeklyHours = Number(weeklyHours.replace(",", "."));
  const monthlyHoursPreview = Number.isFinite(parsedWeeklyHours) && parsedWeeklyHours > 0
    ? monthlyHoursFromWeekly(parsedWeeklyHours)
    : null;
  const workTimeHint = monthlyHoursPreview === null
    ? "Renseignez la durée prévue au contrat. Elle sert au calcul des absences, des congés et de la paie."
    : parsedWeeklyHours < 35
      ? `Temps partiel sur la base légale de 35 h · ${monthlyHoursPreview.toLocaleString("fr-FR")} h mensualisées.`
      : Math.abs(parsedWeeklyHours - 35) < 0.01
        ? `Temps plein 35 h · ${monthlyHoursPreview.toLocaleString("fr-FR")} h mensualisées.`
        : `${parsedWeeklyHours.toLocaleString("fr-FR")} h par semaine · l'excédent au-delà de 35 h sera repris comme heures supplémentaires structurelles en paie.`;

  function applyWeeklyPreset(value: number) {
    setWeeklyHours(String(value));
    setWeeklySchedule(defaultScheduleForWeeklyHours(value).map((hours) => String(hours)));
    setScheduleTouched(false);
  }

  return (
    <Card>
      <form action={formAction} className="flex flex-col gap-5" noValidate>
        {state?.error && (
          <p
            role="alert"
            className="rounded-lg border border-accent-rose/30 bg-accent-rose/5 px-3.5 py-2.5 text-sm text-accent-rose"
          >
            {state.error}
          </p>
        )}

        <div className="grid grid-cols-[1fr_2fr_2fr] gap-4">
          <div>
            <Label htmlFor="civility">Civilité</Label>
            <Select id="civility" name="civility" defaultValue={defaultValues.civility}>
              <option value="">Non renseigné</option>
              <option value="MME">Mme</option>
              <option value="M">M.</option>
              <option value="AUTRE">Autre</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="firstName">Prénom</Label>
            <Input id="firstName" name="firstName" defaultValue={defaultValues.firstName} required />
          </div>
          <div>
            <Label htmlFor="lastName">Nom</Label>
            <Input id="lastName" name="lastName" defaultValue={defaultValues.lastName} required />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label htmlFor="position">Poste</Label>
            <Input
              id="position"
              name="position"
              defaultValue={defaultValues.position}
              placeholder="Ex. Secrétaire médicale"
            />
          </div>
          <div>
            <Label htmlFor="professionalCategory">Catégorie professionnelle</Label>
            <Select
              id="professionalCategory"
              name="professionalCategory"
              value={professionalCategory}
              onChange={(event) => setProfessionalCategory(event.target.value)}
            >
              <option value="">Non renseigné</option>
              <option value="CADRE">Cadre</option>
              <option value="AGENT_DE_MAITRISE">Agent de maîtrise</option>
              <option value="EMPLOYE">Employé</option>
              <option value="OUVRIER">Ouvrier</option>
              <option value="AUTRE">Autre</option>
            </Select>
            {contractType === "CDI" && !professionalCategory && (
              <FieldHint>
                Renseignez la catégorie pour pré-remplir la durée légale de la période
                d&apos;essai.
              </FieldHint>
            )}
          </div>
        </div>

        <div>
          <Label htmlFor="hireDate">Date d&apos;embauche</Label>
          <Input
            id="hireDate"
            name="hireDate"
            type="date"
            value={hireDate}
            onChange={(event) => setHireDate(event.target.value)}
            required
          />
          {isWeekend(hireDate) && (
            <FieldHint>
              Cette date tombe un week-end, vérifiez qu&apos;elle correspond bien à votre
              intention.
            </FieldHint>
          )}
        </div>

        <div>
          <Label htmlFor="contractType">Type de contrat</Label>
          <Select
            id="contractType"
            name="contractType"
            value={contractType}
            onChange={(event) => setContractType(event.target.value)}
            required
          >
            <option value="">Choisir le type de contrat</option>
            <option value="CDI">CDI</option>
            <option value="CDD">CDD</option>
            <option value="APPRENTISSAGE">Contrat d&apos;apprentissage</option>
            <option value="PROFESSIONNALISATION">Contrat de professionnalisation</option>
          </Select>
        </div>

        {showContractEndDate && (
          <div>
            <Label htmlFor="contractEndDate">Date de fin de contrat</Label>
            <Input
              id="contractEndDate"
              name="contractEndDate"
              type="date"
              value={contractEndDate}
              onChange={(event) => setContractEndDate(event.target.value)}
            />
            {isWeekend(contractEndDate) && (
              <FieldHint>
                Cette date tombe un week-end, vérifiez qu&apos;elle correspond bien à votre
                intention.
              </FieldHint>
            )}
            <FieldHint>
              Vous serez prévenu à l’approche de cette date. Aucune action n’est déclenchée
              automatiquement.
            </FieldHint>
            {contractType === "CDD" && !contractEndDate && (
              <FieldHint>
                Renseignez cette date pour pré-remplir la durée légale de la période
                d&apos;essai.
              </FieldHint>
            )}
          </div>
        )}

        <section className="rounded-xl border border-surface-border bg-surface-subtle/40 p-4">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-ink">Temps de travail contractuel</h2>
            <p className="mt-1 text-xs leading-5 text-ink-faint">
              Cette durée sert au calcul des congés, des absences et de la paie. La répartition proposée peut être adaptée au planning réel du salarié.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="weeklyHours">Durée hebdomadaire</Label>
              <Input
                id="weeklyHours"
                name="weeklyHours"
                type="number"
                min={0.25}
                max={84}
                step={0.01}
                value={weeklyHours}
                onChange={(event) => setWeeklyHours(event.target.value)}
                placeholder="35"
                required
              />
              <div className="mt-2 flex flex-wrap gap-2">
                {[35, 39].map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => applyWeeklyPreset(value)}
                    className="rounded-lg border border-surface-border bg-white px-3 py-1.5 text-xs font-semibold text-ink-soft hover:border-ink-faint hover:text-ink"
                  >
                    {value} h
                  </button>
                ))}
              </div>
              <FieldHint>{workTimeHint}</FieldHint>
            </div>

            <div>
              <Label htmlFor="workScheduleEffectiveFrom">Date d&apos;effet de l&apos;horaire</Label>
              <Input
                id="workScheduleEffectiveFrom"
                name="workScheduleEffectiveFrom"
                type="date"
                value={workScheduleEffectiveFrom || hireDate}
                onChange={(event) => setWorkScheduleEffectiveFrom(event.target.value)}
                required
              />
              <FieldHint>
                À la création, il s&apos;agit en général de la date d&apos;embauche. En cas de changement d’horaire, les versions précédentes sont conservées.
              </FieldHint>
            </div>
          </div>

          <div className="mt-4">
            <p className="text-xs font-medium text-ink-soft">Répartition habituelle des heures</p>
            <div className="mt-2 grid grid-cols-7 gap-2">
              {WEEK_DAYS.map((day, index) => (
                <label key={day} className="block text-center">
                  <span className="text-[11px] font-medium text-ink-faint">{day}</span>
                  <input
                    name={`schedule.${index}`}
                    type="number"
                    min="0"
                    max="12"
                    step="0.25"
                    inputMode="decimal"
                    value={weeklySchedule[index] ?? ""}
                    onChange={(event) => {
                      setScheduleTouched(true);
                      setWeeklySchedule((current) => current.map((value, dayIndex) => dayIndex === index ? event.target.value : value));
                    }}
                    className="mt-1 w-full rounded-lg border border-surface-border bg-white px-2 py-2 text-center text-sm text-ink"
                    aria-label={`Heures travaillées le ${day}`}
                  />
                </label>
              ))}
            </div>
            <FieldHint>
              Exemple : un temps partiel lundi, mardi et jeudi peut être saisi 8 / 8 / 0 / 8 / 0 / 0 / 0. Le total doit correspondre à la durée hebdomadaire du contrat.
            </FieldHint>
          </div>
        </section>

        {contractType === "APPRENTISSAGE" && (
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="weeksCompany">Semaines en entreprise</Label>
              <Input
                id="weeksCompany"
                type="number"
                min={1}
                max={52}
                value={weeksCompany}
                onChange={(event) => setWeeksCompany(event.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="weeksCfa">Semaines en CFA</Label>
              <Input
                id="weeksCfa"
                type="number"
                min={0}
                max={52}
                value={weeksCfa}
                onChange={(event) => setWeeksCfa(event.target.value)}
              />
            </div>
            <div className="col-span-2">
              <FieldHint>
                Rythme d&apos;alternance déclaré par le CFA (ex. 2 semaines en entreprise,
                1 semaine en CFA), répété en boucle à partir de la date d&apos;embauche.
                Sert uniquement à estimer la fin de la période probatoire de 45 jours,
                aucune donnée n&apos;est conservée à part le résultat.
              </FieldHint>
            </div>
          </div>
        )}

        <div>
          <Label htmlFor="probationDuration">Durée de la période d&apos;essai</Label>
          <div className="flex gap-2">
            {/* Chaque champ dans son conteneur : le w-full de base d'Input écraserait une largeur fixe. */}
            <div className="w-28 shrink-0">
              <Input
                id="probationDuration"
                name="probationDuration"
                type="number"
                min={0}
                max={365}
                value={probationDuration}
                onChange={(event) => {
                  setProbationDuration(event.target.value);
                  setProbationTouched(true);
                }}
              />
            </div>
            <div className="min-w-0 flex-1">
              <Select
                name="probationDurationUnit"
                value={probationDurationUnit}
                onChange={(event) => {
                  setProbationDurationUnit(event.target.value);
                  setProbationTouched(true);
                }}
              >
                <option value="DAYS">Jours</option>
                <option value="WEEKS">Semaines</option>
                <option value="MONTHS">Mois</option>
              </Select>
            </div>
          </div>
          {rawLegalSuggestion && !probationSuggestionRelevant ? (
            <FieldHint>
              La date d&apos;embauche place la période d&apos;essai théorique dans le passé.
              Elle n’est donc pas pré-remplie et n’apparaîtra pas comme une alerte active.
              Vous pouvez toutefois renseigner une durée manuellement si vous souhaitez la
              conserver dans le dossier du salarié.
            </FieldHint>
          ) : legalSuggestion ? (
            <FieldHint>{legalSuggestion.hint}</FieldHint>
          ) : contractType === "PROFESSIONNALISATION" ? (
            <FieldHint>
              Ce contrat suit un régime différent du CDI et du CDD pour la période
              d’essai. La durée n’est pas pré-calculée : renseignez-la vous-même.
            </FieldHint>
          ) : (
            <FieldHint>
              Sert uniquement à pré-remplir la date proposée lors du déclenchement de
              l’événement correspondant. Elle reste modifiable.
            </FieldHint>
          )}
        </div>

        {sites?.length ? <div>
          <Label htmlFor="siteId">Site de travail</Label>
          <Select id="siteId" name="siteId" defaultValue="">
            <option value="">Sans site</option>
            {sites.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
          <FieldHint>Le rattachement démarre à la date d’entrée.</FieldHint>
        </div> : null}
        <div>
          <Label htmlFor="managerMembershipId">Responsable direct</Label>
          <Select
            id="managerMembershipId"
            name="managerMembershipId"
            defaultValue={defaultValues.managerMembershipId}
          >
            <option value="">Non défini</option>
            {potentialManagers.map((manager) => (
              <option key={manager.id} value={manager.id}>
                {manager.label}
              </option>
            ))}
          </Select>
          <FieldHint>
            Seules les personnes ayant un compte RH Pilot dans votre organisation
            peuvent être désignées comme manager direct.
          </FieldHint>
        </div>

        <div>
          <Label htmlFor="dependentChildren">Enfants à charge</Label>
          <Input
            id="dependentChildren"
            name="dependentChildren"
            type="number"
            inputMode="numeric"
            min={0}
            max={20}
            defaultValue={defaultValues.dependentChildren}
            className="max-w-[8rem]"
          />
          <FieldHint>
            Facultatif. Sert à départager les demandes de congés quand une règle de congés tient compte de la situation de famille, comme le prévoit la loi pour l&apos;ordre des départs. Laissez vide si vous ne le savez pas.
          </FieldHint>
        </div>

        <div>
          <Label htmlFor="nextMedicalVisitDate">Prochaine visite médicale</Label>
          <Input
            id="nextMedicalVisitDate"
            name="nextMedicalVisitDate"
            type="date"
            defaultValue={defaultValues.nextMedicalVisitDate}
          />
          <FieldHint>
            Renseignée généralement à la fin d&apos;un parcours "Visite médicale", mais
            modifiable directement ici à tout moment.
          </FieldHint>
        </div>

        <div className="mt-2 flex justify-end gap-3">
          <Link href="/dashboard/employees">
            <Button type="button" variant="secondary">
              Annuler
            </Button>
          </Link>
          <SubmitButton label={submitLabel} />
        </div>
      </form>
    </Card>
  );
}
