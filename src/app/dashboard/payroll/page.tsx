import {Icon,PageTop,Face} from "@/components/atelier/Studio";
import {cellKey,tabCodes} from "@/lib/payroll/entry-grid";
import Link from "next/link";
import { revalidatePath } from "next/cache";
import { ChevronRight, FileText } from "lucide-react";
import { prisma } from "@/lib/prisma";

import PayrollReopenInlineButton from "./PayrollReopenInlineButton";
import { DemoPayrollSetupButton } from "./DemoPayrollSetupButton";
import { getPayrollMemberships } from "@/lib/payrollAccess";

export const metadata = { title: "Paie" };

const MONTHS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
const PAYROLL_STATUS_LABELS: Record<string, string> = {
  DRAFT: "Saisie",
  CALCULATED: "À valider",
  REVIEW: "À valider",
  VALIDATED: "À valider",
  LOCKED: "Clôturé",
};

async function createPayrollPeriod(formData: FormData) {
  "use server";
  const { memberships } = await getPayrollMemberships();
  const membership = memberships[0];
  if (!membership) throw new Error("Organisation introuvable.");
  if (membership.accessRole !== "OWNER") throw new Error("Le module Paie est actuellement réservé à l'aperçu propriétaire.");

  const year = Number(formData.get("year"));
  const month = Number(formData.get("month"));
  if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new Error("Année de paie invalide.");
  if (!Number.isInteger(month) || month < 1 || month > 12) throw new Error("Mois de paie invalide.");

  await prisma.payrollPeriod.upsert({
    where: { organizationId_year_month: { organizationId: membership.organizationId, year, month } },
    create: { id: crypto.randomUUID(), organizationId: membership.organizationId, year, month, status: "DRAFT" },
    update: {},
  });

  revalidatePath("/dashboard/payroll");
}

async function savePayrollProfile(formData: FormData) {
  "use server";
  const { memberships } = await getPayrollMemberships();
  const membership = memberships[0];
  if (!membership) throw new Error("Organisation introuvable.");
  if (membership.accessRole !== "OWNER") throw new Error("Le module Paie est actuellement réservé à l'aperçu propriétaire.");

  const employeeId = String(formData.get("employeeId") || "");
  const salaryEuros = Number(formData.get("salaryEuros"));
  const monthlyHours = Number(formData.get("monthlyHours") || "151.67");
  if (!employeeId || !Number.isFinite(salaryEuros) || salaryEuros < 0) throw new Error("Salaire mensuel invalide.");
  if (!Number.isFinite(monthlyHours) || monthlyHours <= 0) throw new Error("Nombre d'heures mensuelles invalide.");

  const employee = await prisma.employee.findFirst({
    where: { id: employeeId, organizationId: membership.organizationId, deletedAt: null },
    select: { id: true },
  });
  if (!employee) throw new Error("Salarié introuvable dans votre organisation.");

  const effectiveFrom = new Date();
  effectiveFrom.setHours(0, 0, 0, 0);
  await prisma.payrollProfile.updateMany({
    where: { organizationId: membership.organizationId, employeeId: employee.id, effectiveUntil: null, effectiveFrom: { lt: effectiveFrom } },
    data: { effectiveUntil: effectiveFrom, updatedAt: new Date() },
  });
  await prisma.payrollProfile.upsert({
    where: { organizationId_employeeId_effectiveFrom: { organizationId: membership.organizationId, employeeId: employee.id, effectiveFrom } },
    create: { id: crypto.randomUUID(), organizationId: membership.organizationId, employeeId: employee.id, payFrequency: "MONTHLY", currency: "EUR", baseSalaryCents: Math.round(salaryEuros * 100), monthlyHours, effectiveFrom },
    update: { baseSalaryCents: Math.round(salaryEuros * 100), monthlyHours, updatedAt: new Date() },
  });
  revalidatePath("/dashboard/payroll");
}

function formatEuros(cents: number | null) {
  if (cents === null) return "Non renseigné";
  return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(cents / 100);
}

function statusClasses(status: string) {
  if (status === "LOCKED") return "bg-accent-teal/10 text-accent-teal";
  if (status === "VALIDATED" || status === "REVIEW") return "bg-accent-amber/10 text-accent-amber";
  if (status === "CALCULATED") return "bg-surface-subtle text-ink-soft";
  return "bg-surface-subtle text-ink-soft";
}

export default async function PayrollPage({searchParams}:{searchParams:{vue?:string}}) {
  const { memberships } = await getPayrollMemberships();
  const membership = memberships[0];
  if (!membership) return null;

  const [periods, employees, profileRows] = await Promise.all([
    prisma.payrollPeriod.findMany({ where: { organizationId: membership.organizationId }, select: { id: true, year: true, month: true, status: true }, orderBy: [{ year: "desc" }, { month: "desc" }], take: 12 }),
    prisma.employee.findMany({ where: { organizationId: membership.organizationId, deletedAt: null }, select: { id: true, firstName: true, lastName: true, position: true, isDemoData: true }, orderBy: [{ lastName: "asc" }, { firstName: "asc" }] }),
    prisma.payrollProfile.findMany({ where: { organizationId: membership.organizationId, OR: [{ effectiveUntil: null }, { effectiveUntil: { gte: new Date() } }] }, select: { employeeId: true, baseSalaryCents: true, monthlyHours: true, effectiveFrom: true }, orderBy: [{ employeeId: "asc" }, { effectiveFrom: "desc" }] }),
  ]);

  const profileByEmployee = new Map<string, (typeof profileRows)[number]>();
  for (const profile of profileRows) if (!profileByEmployee.has(profile.employeeId)) profileByEmployee.set(profile.employeeId, profile);
  const configuredCount = employees.filter((employee) => profileByEmployee.has(employee.id)).length;
  const demoOnly = employees.length > 0 && employees.every((employee) => employee.isDemoData);
  const demoEmployees = employees.filter((employee) => employee.isDemoData);
  const realEmployees = employees.filter((employee) => !employee.isDemoData);
  const now = new Date();
  const activePeriod = periods.find((period) => period.status !== "LOCKED") ?? null;

  // Avancement du mois en cours : salariés sous contrat et saisies vérifiées.
  let activeEmployeeCount = 0;
  let reviewedCount = 0;
  let reviewed=new Set<string>();
  let activeIds=new Set<string>();
  if (activePeriod) {
    const start = new Date(Date.UTC(activePeriod.year, activePeriod.month - 1, 1));
    const end = new Date(Date.UTC(activePeriod.year, activePeriod.month, 0, 23, 59, 59, 999));
    const activeEmployees = await prisma.employee.findMany({ where: { organizationId: membership.organizationId, deletedAt: null, hireDate: { lte: end }, OR: [{ contractEndDate: null }, { contractEndDate: { gte: start } }] }, select: { id: true } });
    activeEmployeeCount = activeEmployees.length;
    const reviews = await prisma.$queryRaw<Array<{ employeeId: string }>>`SELECT "employeeId" FROM "payroll_entry_reviews" WHERE "organizationId" = ${membership.organizationId} AND "payrollPeriodId" = ${activePeriod.id}`.catch(() => [] as Array<{ employeeId: string }>);
    const ids = new Set(activeEmployees.map((employee) => employee.id));
    activeIds=ids;
    reviewed=new Set(reviews.filter(review=>ids.has(review.employeeId)).map(review=>review.employeeId));
    reviewedCount=reviewed.size;
  }
  const activeLine = !activePeriod
    ? ""
    : activePeriod.status === "DRAFT"
      ? `Saisie en cours · ${reviewedCount}/${activeEmployeeCount} salarié${activeEmployeeCount > 1 ? "s" : ""} vérifié${reviewedCount > 1 ? "s" : ""}`
      : "Paie calculée : bulletins à relire et à valider";

 const draft=activePeriod?.status==="DRAFT";
 const periodHref=activePeriod?"/dashboard/payroll/"+activePeriod.id:"/dashboard/payroll";
 const variables=activePeriod?await prisma.payrollVariable.findMany({where:{organizationId:membership.organizationId,payrollPeriodId:activePeriod.id,employeeId:{in:[...activeIds]}},select:{id:true,employeeId:true,code:true,label:true,amount:true,unit:true,source:true},orderBy:[{employeeId:"asc"},{code:"asc"}]}):[];
 const pending=variables.filter(v=>!reviewed.has(v.employeeId));
 const people=new Map(employees.map(e=>[e.id,e]));
 const rows=searchParams.vue==="controle"?pending:variables;
 const hours=tabCodes("heures");
 return <><PageTop title="Variables de paie" icon="file"><Link className="textAction" href="/dashboard/payroll/dsn">Espace DSN</Link>{activePeriod?<Link href={periodHref+"?tab=saisie&sub=variables"} className="add" aria-label="Saisie des variables"><Icon name={draft?"plus":"file"}/><span>{draft?"Ajouter une variable":"Consulter les variables"}</span></Link>:null}</PageTop>
 <div id="board"><div className="office payroll"><div className="officeTitle"><h2>{activePeriod?<>{MONTHS[activePeriod.month-1]} <em>{activePeriod.year}</em></>:"Ouvrir un mois"}</h2>{activePeriod?<Link className="add" href={periodHref}>Continuer la paie <Icon name="arrow"/></Link>:null}</div>
 {activePeriod?<><div className="payLine"><div className="row between"><b>{activeLine}</b><Link href={periodHref+"?tab=controle"} className="textAction"><Icon name="tickAll"/>Contrôle</Link></div>
 {draft?<div className="payTrack" aria-label={reviewedCount+" salariés vérifiés sur "+activeEmployeeCount}>{[...activeIds].sort((a,b)=>Number(reviewed.has(b))-Number(reviewed.has(a))).map(id=><i key={id} className={reviewed.has(id)?"verified":""}/>)}</div>:null}</div>
 <div className="tabs sixTabs studioScroll"><Link href="/dashboard/payroll" className="studioTab" aria-current={searchParams.vue!=="controle"?"page":undefined}>Variables · {variables.length}</Link>
 <Link href="/dashboard/payroll?vue=controle" className="studioTab" aria-current={searchParams.vue==="controle"?"page":undefined}>À vérifier · {pending.length}</Link>
 <Link className="studioTab" href={periodHref+"?tab=saisie&sub=absences"}>Absences</Link><Link className="studioTab" href={periodHref+"?tab=saisie&sub=heures"}>Heures</Link></div>
 <div className="ledger"><div className="ledgerHead"><span>Salarié</span><span>Variable</span><span>Valeur</span><span>Origine</span><span>Contrôle</span></div>
 {rows.map(v=>{
 const person=people.get(v.employeeId);if(!person)return null;
 const checked=reviewed.has(v.employeeId),href=periodHref+"?tab=saisie&sub="+(hours.includes(v.code)?"heures":"variables")+"&focus="+encodeURIComponent(cellKey(v.employeeId,v.code));
 return <div key={v.id} className="ledgerRow"><Link className="vPerson" href={"/dashboard/employees/"+person.id+"?onglet=paie"}><Face id={person.id} size={37}/><b>{person.firstName} {person.lastName}</b></Link>
 <Link className="vValue" href={href}><b>{v.label}</b><small>{v.code}</small></Link><span className="measure">{Number(v.amount).toLocaleString("fr-FR",{maximumFractionDigits:2})} {v.unit==="EUR"?"€":v.unit}</span>
 <span className="source">{v.source==="MANUAL"?"Saisie":v.source}</span><Link className={"verify"+(checked?" verified":"")} href={href}><i>{checked?<Icon name="tick"/>:null}</i><span>{checked?"Vérifiée":"À vérifier"}</span></Link>
 <Link href={href} className="tool pencil" aria-label={"Ouvrir "+v.label}><Icon name={draft?"pen":"right"}/></Link></div>
 })}
 {!rows.length?<p className="quiet">{searchParams.vue==="controle"?"Aucune variable à vérifier.":"Aucune variable saisie pour ce mois."}</p>:null}</div></>:null}
 <div className="studioNative">
 {configuredCount<employees.length?<p>{employees.length-configuredCount} profils de paie à compléter</p>:null}
 {membership.accessRole==="OWNER"?<details className="studioSetup" open={!activePeriod}><summary>Ouvrir un mois</summary>
           <form action={createPayrollPeriod} className="mt-4 max-w-md grid grid-cols-[1fr_100px] gap-2">
            <select name="month" defaultValue={String(now.getMonth() + 1)} className="rounded-lg border border-surface-border bg-white px-3 py-2.5 text-sm text-ink outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/10">{MONTHS.map((month, index) => <option key={month} value={index + 1}>{month}</option>)}</select>
            <input name="year" type="number" defaultValue={now.getFullYear()} min="2000" max="2100" className="rounded-lg border border-surface-border px-3 py-2.5 text-sm text-ink outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/10" />
            <button type="submit" className="col-span-2 rounded-lg bg-ink px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/90">Ouvrir le mois</button>
          </form>
 </details>:null}
       {demoOnly ? (
        <section className="mt-5 flex flex-col gap-3 rounded-xl border border-surface-border bg-surface-subtle/40 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-ink">Entreprise de démonstration</p>
            <p className="mt-1 text-xs leading-5 text-ink-faint">Salaires, cumuls depuis janvier, organismes et numéros fictifs : vous pouvez calculer, clôturer et générer la DSN du mois pour essayer tout le parcours. Cette DSN ne peut pas être déposée sur net-entreprises.</p>
          </div>
          <DemoPayrollSetupButton hasPayroll={periods.length > 0} />
        </section>
      ) : demoEmployees.length > 0 ? (
        <section className="mt-5 rounded-xl border border-surface-border bg-surface-subtle/40 px-5 py-4">
          <p className="text-sm font-medium text-ink">Paie de démonstration indisponible</p>
          <p className="mt-1 max-w-3xl text-xs leading-5 text-ink-faint">Votre organisation mélange des salariés fictifs et des salariés réels ({realEmployees.map((employee) => `${employee.firstName} ${employee.lastName}`.trim()).join(", ")}). Pour essayer la paie avec les salariés fictifs, archivez les salariés réels ; pour démarrer votre vraie paie, archivez plutôt les salariés fictifs.</p>
        </section>
      ) : null}

      <section className="mt-6 overflow-hidden rounded-2xl border border-surface-border bg-white">
        <div className="flex flex-col gap-2 border-b border-surface-border px-5 py-5 sm:flex-row sm:items-end sm:justify-between">
          <div><h2 className="text-lg font-semibold text-ink">Historique</h2></div>
          <span className="text-xs font-medium text-ink-faint">{periods.length} mois</span>
        </div>
        <div className="divide-y divide-surface-border">
          {periods.length === 0 ? <div className="px-5 py-10 text-center"><FileText className="mx-auto text-ink-faint" size={22} /><p className="mt-2 text-sm font-medium text-ink">Aucun mois ouvert</p></div> : null}
          {periods.map((period) => (
            <div key={period.id} className="flex flex-col gap-3 px-5 py-4 transition hover:bg-surface-subtle/35 sm:flex-row sm:items-center sm:justify-between">
              <Link href={`/dashboard/payroll/${period.id}`} className="group flex min-w-0 flex-1 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-subtle text-sm font-semibold text-ink">{String(period.month).padStart(2, "0")}</span>
                <div className="min-w-0"><p className="truncate font-medium text-ink">{MONTHS[period.month - 1]} {period.year}</p></div>
                <ChevronRight size={16} className="ml-1 text-ink-faint transition group-hover:translate-x-0.5 group-hover:text-ink" />
              </Link>
              <div className="flex items-center gap-3">
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusClasses(period.status)}`}>{PAYROLL_STATUS_LABELS[period.status] ?? period.status}</span>
                {period.status === "LOCKED" ? <PayrollReopenInlineButton periodId={period.id} /> : null}
              </div>
            </div>
          ))}
        </div>
      </section>

      <details className="group mt-6 overflow-hidden rounded-2xl border border-surface-border bg-white">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-5 marker:hidden">
          <div><h2 className="text-lg font-semibold text-ink">Profils de paie</h2><p className="mt-1 text-sm text-ink-soft">Salaire et horaire de chaque salarié. Le détail (horaire hebdomadaire, reprise des compteurs) se règle dans la fiche salarié.</p></div>
          <div className="flex items-center gap-3"><span className="rounded-full bg-surface-subtle px-3 py-1 text-xs font-semibold text-ink-soft">{configuredCount}/{employees.length}</span><ChevronRight size={18} className="text-ink-faint transition group-open:rotate-90" /></div>
        </summary>
        <div className="border-t border-surface-border">
          {employees.length === 0 ? <p className="px-5 py-8 text-sm text-ink-soft">Ajoutez d'abord vos salariés pour commencer la configuration paie.</p> : null}
          <div className="divide-y divide-surface-border">
            {employees.map((employee) => {
              const profile = profileByEmployee.get(employee.id);
              return (
                <div key={employee.id} className="grid gap-4 px-5 py-4 xl:grid-cols-[minmax(220px,1fr)_auto] xl:items-center">
                  <div className="min-w-0">
                    <p className="font-medium text-ink">{employee.firstName} {employee.lastName}</p>
                    <p className="mt-0.5 text-xs text-ink-faint">{employee.position || "Poste non renseigné"} · {formatEuros(profile?.baseSalaryCents ?? null)} · {profile?.monthlyHours?.toString() ?? "Heures non renseignées"} h</p>
                  </div>
                  <form action={savePayrollProfile} className="grid gap-2 sm:grid-cols-[180px_120px_auto]">
                    <input type="hidden" name="employeeId" value={employee.id} />
                    <input name="salaryEuros" type="number" min="0" step="0.01" placeholder="Salaire brut mensuel" required className="rounded-lg border border-surface-border px-3 py-2 text-sm text-ink outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/10" />
                    <input name="monthlyHours" type="number" min="1" step="0.01" defaultValue="151.67" className="rounded-lg border border-surface-border px-3 py-2 text-sm text-ink outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/10" aria-label="Heures mensuelles" />
                    <button type="submit" className="rounded-lg border border-surface-border bg-white px-3 py-2 text-sm font-medium text-ink hover:bg-surface-subtle">Enregistrer</button>
                  </form>
                </div>
              );
            })}
          </div>
        </div>
      </details>
    </div></div></div></>
}
