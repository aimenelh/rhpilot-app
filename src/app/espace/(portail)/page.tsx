import {colors,Icon,artIndex,PortalArt} from "@/components/atelier/Studio";
import {latestBalances} from "@/lib/employee-space/latestBalances";
import {ABSENCE_STATUS_LABELS,ABSENCE_TYPE_LABELS,requestsClosedReason,formatDateRange,ofMonthLabel} from "@/lib/employee-space/labels";
import {prisma} from "@/lib/prisma";
import Link from "next/link";
import { requireEmployeeSession } from "@/lib/employee-space/session";
import { lastEmployeeDownloads, listVaultDocuments } from "@/lib/employee-space/vault";
import { formatLongDate, monthLabel } from "@/lib/employee-space/labels";
import { DocumentRow } from "@/components/espace/DocumentRow";
import { employeeArchiveParts } from "@/lib/employee-space/archive-server";
import { Download } from "lucide-react";

export const dynamic = "force-dynamic";
export const metadata = { title: "Mes bulletins" };

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export default async function EspacePayslipsPage({ searchParams }: { searchParams: { bienvenue?: string } }) {
  const { account } = await requireEmployeeSession();
  const [documents, downloads, archiveParts,latest,requests] = await Promise.all([
    listVaultDocuments(account.organizationId, account.employeeId),
    lastEmployeeDownloads(account.organizationId, account.employeeId),
    employeeArchiveParts(account.organizationId, account.employeeId),
    latestBalances(account.organizationId,account.employeeId),
    prisma.absence.findMany({where:{organizationId:account.organizationId,employeeId:account.employeeId},select:{id:true,startDate:true,endDate:true,type:true,status:true},orderBy:{createdAt:"desc"},take:3}),
  ]);
  const payslips = documents.filter((document) => document.kind === "PAYSLIP");
  const years = [...new Set(payslips.map((document) => document.periodYear ?? 0))].sort((a, b) => b - a);
  const otherCount = documents.length - payslips.length;

  return (
    <div className="space-y-5">
 <div className="pilot-seven expanded live-studio employeeHome"><div className={"office portal "+colors[artIndex(account.employeeId)%colors.length]}>
 <div className="welcome"><svg className="dossierLine" aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 1000 65"><path stroke="var(--bar)" fill="none" pathLength="1" strokeWidth="2.35" d="M-3 20C70 21 79 58 200 47S503 41 652 43C720 44 728 13 700 13S693 64 810 42Q927 19 1003 41"/></svg><div><h2>Bonjour {account.firstName}<em>.</em></h2><p>{account.organizationName}</p>
 {!requestsClosedReason(account)?<Link className="button" href="/espace/absences"><Icon name="plus"/>Demander un congé</Link>:null}</div><PortalArt id={account.employeeId}/></div>
 <div className="pocket"><section><div className="row between"><h3>Mes soldes</h3>{latest?<span>{ofMonthLabel(latest.year,latest.month)}</span>:null}</div>
 {latest?([["Congés à prendre",latest.balances.previousAcquired,latest.balances.previousTaken],["En cours d’acquisition",latest.balances.currentAcquired,latest.balances.currentTaken]] as const).map(([label,total,used])=><div className="counterLine" key={label}><div className="row between"><b>{label}</b><span><strong>{(total-used).toLocaleString("fr-FR",{maximumFractionDigits:2})}</strong> j</span></div><div className="marks" aria-hidden="true">{Array.from({length:Math.min(60,Math.max(0,Math.ceil(total)))},(_,i)=><i key={i} className={i<total-used?"available":"spent"}/>)}</div></div>):<p className="quiet">Le solde sera disponible après la première paie clôturée.</p>}
 <Link className="textAction" href="/espace/conges">Consulter mes congés <Icon name="arrow"/></Link></section>
 <section><div className="row between"><h3>Mes demandes</h3><Link className="textAction" href="/espace/absences">Tout voir</Link></div>
 {requests.map(q=><Link className="quickRow" key={q.id} href="/espace/absences"><span><b>{ABSENCE_TYPE_LABELS[q.type]||q.type}</b><small>{formatDateRange(q.startDate,q.endDate)} · {ABSENCE_STATUS_LABELS[q.status]||q.status}</small></span><Icon name="right"/></Link>)}
 {!requests.length?<p className="quiet">Aucune demande en cours.</p>:null}</section></div></div></div>
      {searchParams.bienvenue ? (
        <div className="rounded-2xl border border-accent-teal/30 bg-accent-teal/5 px-4 py-3.5 text-[15px] leading-6 text-ink">
          Vos bulletins arriveront ici chaque mois, et vous recevrez un e-mail à chaque nouveau document.
        </div>
      ) : null}

      <div>
        <h1 className="text-[22px] font-semibold text-ink">Mes bulletins</h1>
        <p className="mt-1 text-sm text-ink-soft">Touchez un bulletin pour l&apos;ouvrir. Vous pouvez l&apos;enregistrer sur votre téléphone ou votre ordinateur pour en garder une copie.</p>
      </div>

      {account.paperPayslipSince ? (
        <div className="rounded-2xl border border-surface-border bg-white px-4 py-3.5 text-sm leading-6 text-ink-soft">
          Vous recevez vos bulletins sur papier depuis le {formatLongDate(account.paperPayslipSince)}. Les bulletins déjà publiés restent consultables ici. <Link href="/espace/preferences" className="font-semibold text-brand-primary hover:underline">Modifier</Link>
        </div>
      ) : null}

      {payslips.length === 0 ? (
        <div className="rounded-2xl border border-surface-border bg-white px-5 py-10 text-center">
          <p className="text-[15px] font-semibold text-ink">Aucun bulletin pour l&apos;instant</p>
          <p className="mx-auto mt-1 max-w-sm text-sm leading-6 text-ink-soft">Vous recevrez un e-mail dès que {account.organizationName} publiera votre prochain bulletin.</p>
        </div>
      ) : (
        years.map((year) => (
          <section key={year}>
            <h2 className="mb-2 px-1 text-sm font-semibold text-ink-faint">{year}</h2>
            <div className="divide-y divide-surface-border overflow-hidden rounded-2xl border border-surface-border bg-white">
              {payslips.filter((document) => (document.periodYear ?? 0) === year).map((document) => (
                <DocumentRow key={document.id} id={document.id} title={capitalize(monthLabel(document.periodYear ?? year, document.periodMonth ?? 1))} publishedAt={document.publishedAt} isNew={!downloads.has(document.id)} />
              ))}
            </div>
          </section>
        ))
      )}

      {archiveParts.length > 0 ? (
        <section className="rounded-2xl border border-surface-border bg-white px-4 py-4 sm:px-5">
          <p className="text-[15px] font-semibold text-ink">Tout télécharger</p>
          <p className="mt-1 text-sm leading-6 text-ink-soft">Tous vos bulletins et documents en un seul fichier ZIP, à garder sur votre ordinateur ou dans votre propre espace de stockage.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {archiveParts.map((part) => (
              <a key={part.index} href={`/api/espace/archive?partie=${part.index}`} className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-surface-border px-4 text-[15px] font-semibold text-ink hover:bg-surface-subtle">
                <Download size={17} /> {archiveParts.length === 1 ? "Télécharger l'archive" : `Partie ${part.index} (${part.label})`}
              </a>
            ))}
          </div>
        </section>
      ) : null}

      {otherCount > 0 ? (
        <Link href="/espace/documents" className="block rounded-2xl border border-surface-border bg-white px-4 py-3.5 text-sm font-semibold text-ink hover:bg-surface-subtle/60">
          {otherCount === 1 ? "1 autre document disponible" : `${otherCount} autres documents disponibles`} dans Documents
        </Link>
      ) : null}
    </div>
  );
}
