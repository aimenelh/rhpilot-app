import Link from "next/link";
import { requireEmployeeSession } from "@/lib/employee-space/session";
import { leaveView } from "@/lib/cabinet/leave-server";
import { fmtDays, frDay } from "@/lib/cabinet/leave";
import { LeaveSummary } from "@/components/espace/LeaveSummary";
import { ABSENCE_STATUS_LABELS } from "@/lib/employee-space/labels";

export const dynamic = "force-dynamic";
export const metadata = { title: "Mes congés" };

export default async function EspaceLeavePage() {
  const { account } = await requireEmployeeSession();
  const view = await leaveView(account.organizationId, account.employeeId);
  return (
    <div className="space-y-5">
      <h1 className="text-[22px] font-semibold text-ink">Mes congés payés</h1>
      <section className="rounded-2xl border border-surface-border bg-white p-5">
        <LeaveSummary view={view} detail />
      </section>
      <Link
        href="/espace/absences"
        className="flex min-h-[48px] items-center justify-center rounded-xl bg-brand-primary px-4 text-[15px] font-semibold text-white hover:opacity-90"
      >
        Poser des congés
      </Link>
      {view.rows.length > 0 && (
        <section>
          <h2 className="mb-2 px-1 text-sm font-semibold text-ink-soft">
            {view.reference ? "Demandes après le relevé" : "Demandes en cours et à venir"}
          </h2>
          <div className="divide-y divide-surface-border rounded-2xl border border-surface-border bg-white">
            {view.rows.map((row) => (
              <div
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm text-ink"
              >
                <div>
                  <p className="font-semibold">
                    {frDay(row.start)} – {frDay(row.end)}
                  </p>
                  <p>
                    {ABSENCE_STATUS_LABELS[row.status] ?? row.status}
                    {row.back ? " · Reprise le " + frDay(row.back) : ""}
                  </p>
                </div>
                <span className="font-semibold">{fmtDays(row.days)}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs leading-5 text-ink-soft">
            Seuls les jours postérieurs au relevé sont déduits. La projection inclut les demandes en attente,
            qui peuvent encore être refusées.
          </p>
        </section>
      )}
    </div>
  );
}
