import Link from "next/link";
import { Icon, dateText, longDay, weekName } from "@/components/atelier/Studio";
import { addDays, asDay } from "@/lib/pilotPlanning";
import { ABSENCE_STATUS_LABELS, ABSENCE_TYPE_LABELS, formatDateRange } from "@/lib/employee-space/labels";
import type { LeaveView } from "@/lib/cabinet/leave";
import { LeaveSummary } from "./LeaveSummary";
type Request = {
  id: string;
  startDate: Date;
  endDate: Date;
  type: string;
  status: string;
  returnDate?: Date | null;
  returnReasonCode?: string | null;
};
export function EmployeeSummary({
  firstName,
  today,
  from,
  until,
  closed,
  requests,
  upcoming,
  latest,
}: {
  firstName: string;
  today: string;
  from: string;
  until: string | null;
  closed: boolean;
  requests: Request[];
  upcoming: Request[];
  latest: LeaveView;
}) {
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(today, i),
      date = asDay(d);
    const available = d >= from && (!until || d <= until);
    const q = available
      ? upcoming.find(
          (a) =>
            a.startDate <= date &&
            a.endDate >= date &&
            !(a.returnDate && a.returnReasonCode !== "02" && a.returnDate > a.startDate && a.returnDate <= date),
        )
      : undefined;
    return { d, q, available };
  });
  const detail = (id: string) =>
    "/espace/absences?demande=" + encodeURIComponent(id) + "#demande-" + encodeURIComponent(id);
  const end = addDays(today, 6);
  const range =
    dateText(today, { day: "numeric", month: today.slice(0, 7) === end.slice(0, 7) ? undefined : "short" }) +
    " – " +
    dateText(end);
  return (
    <>
      <div className="staffHello">
        <h1>
          Bonjour <em>{firstName}.</em>
        </h1>
        {!closed ? (
          <Link href="/espace/absences" className="staffAction">
            <Icon name="plus" />
            Demander un congé
          </Link>
        ) : null}
      </div>
      {!closed ? (
        <section className="staffWeek" aria-label="Les sept prochains jours">
          <div>
            <b>{range}</b>
            <span>Choisir une date</span>
          </div>
          <div className="staffStrip">
            {week.map(({ d, q, available }, i) => {
              const info = (
                <>
                  <small>{weekName(d)}</small>
                  <b>{Number(d.slice(8))}</b>
                </>
              );
              if (!available)
                return (
                  <span key={d} aria-label={longDay(d) + " hors contrat"}>
                    {info}
                  </span>
                );
              return (
                <Link
                  key={d}
                  prefetch={false}
                  aria-current={i === 0 ? "date" : undefined}
                  aria-label={
                    longDay(d) + (q ? " · " + (ABSENCE_STATUS_LABELS[q.status] || q.status) : " · Demander un congé")
                  }
                  className={q ? (q.status === "VALIDATED" ? "yes" : "wait") : ""}
                  href={q ? detail(q.id) : "/espace/absences?jour=" + d}
                >
                  {info}
                </Link>
              );
            })}
          </div>
          {week.some(({ q }) => q) ? (
            <p className="staffLegend">
              {week.some(({ q }) => q?.status === "VALIDATED") ? <span>Validé</span> : null}
              {week.some(({ q }) => q && q.status !== "VALIDATED") ? <span className="wait">En attente</span> : null}
            </p>
          ) : null}
        </section>
      ) : null}
      <div className="staffColumns">
        <section>
          <div className="staffSectionTitle">
            <h2>Mes soldes</h2>
          </div>
          <LeaveSummary view={latest}/>
          <Link href="/espace/conges" className="staffLink">
            Détail de mes congés <Icon name="arrow" />
          </Link>
        </section>
        <section>
          <div className="staffSectionTitle">
            <h2>Mes demandes</h2>
            <Link className="staffLink" href="/espace/absences">
              Tout voir <Icon name="arrow" />
            </Link>
          </div>
          {requests.map((q) => (
            <Link className="staffRequest" key={q.id} href={detail(q.id)}>
              <span>
                <b>{ABSENCE_TYPE_LABELS[q.type] || q.type}</b>
                <small>{formatDateRange(q.startDate, q.endDate)}</small>
              </span>
              <strong className={q.status === "VALIDATED" ? "yes" : q.status === "REJECTED" ? "no" : ""}>
                {ABSENCE_STATUS_LABELS[q.status] || q.status}
              </strong>
            </Link>
          ))}
          {!requests.length ? <p className="staffEmpty">Aucune demande en cours.</p> : null}
        </section>
      </div>
    </>
  );
}
