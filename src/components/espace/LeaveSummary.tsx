import { durationLabel, fmtDays, frDay, unitName, type LeaveView } from "@/lib/cabinet/leave";

export function LeaveSummary({ view, detail = false }: { view: Omit<LeaveView, "rows">; detail?: boolean }) {
  const { reference, confirmed, pending, available, estimate } = view;
  return (
    <div className="space-y-3 text-sm leading-5 text-ink">
      {reference ? (
        <>
          <p className="text-sm text-ink-soft">
            {reference.source === "CABINET" ? "Solde du cabinet" : "Bulletin RH Pilot"} du{" "}
            {frDay(reference.asOf)} · {unitName(view.method)}
          </p>
          {detail && reference.earned !== undefined && reference.taken !== undefined ? (
            <p>
              Congés acquis · {fmtDays(reference.earned)}, dont {fmtDays(reference.taken)} déjà pris à la date
              du bulletin.
            </p>
          ) : null}
          <dl className="space-y-1.5 tabular-nums">
            <div className="flex justify-between gap-2">
              <dt>Solde à cette date</dt>
              <dd>{fmtDays(reference.remaining)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt>Validés depuis</dt>
              <dd>{fmtDays(confirmed)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt>En attente</dt>
              <dd>{fmtDays(pending)}</dd>
            </div>
            <div className="flex justify-between gap-2 border-t border-surface-border pt-2 font-semibold">
              <dt>{estimate ? "Avant cette demande" : "Solde prévisionnel"}</dt>
              <dd>{fmtDays(available)}</dd>
            </div>
          </dl>
          {pending !== null && pending > 0 ? (
            <p className="text-ink-soft">Ce solde suppose que les demandes en attente seront acceptées.</p>
          ) : null}
          {detail ? (
            <p className="text-ink-soft">
              En cours d’acquisition ·{" "}
              {reference.accruing === null ? "Non communiqué" : fmtDays(reference.accruing)}. Ces jours sont
              comptés séparément.
            </p>
          ) : null}
        </>
      ) : (
        <p className="text-ink-soft">
          Solde non communiqué. Votre employeur peut importer le relevé du cabinet ou clôturer la paie dans RH
          Pilot. Un PDF seul ne met pas le compteur à jour.
        </p>
      )}
      {estimate ? (
        <div className="space-y-1 border-t border-surface-border pt-2">
          {estimate.requested !== null ? (
            <p>
              Cette demande · <strong>{durationLabel(estimate.requested, view.method)}</strong>
            </p>
          ) : null}
          {estimate.back ? <p>Reprise prévue le {frDay(estimate.back)}</p> : null}
          {estimate.after !== null ? (
            <p className="font-semibold">
              {estimate.after < 0 ? "Dépassement estimé" : "Reste estimé après accord"} ·{" "}
              {fmtDays(Math.abs(estimate.after))}
            </p>
          ) : null}
          {estimate.issue || estimate.reason ? <p>{estimate.issue || estimate.reason}</p> : null}
        </div>
      ) : available === null && reference ? (
        <p>Le décompte de certaines dates reste à confirmer par les RH.</p>
      ) : null}
    </div>
  );
}
