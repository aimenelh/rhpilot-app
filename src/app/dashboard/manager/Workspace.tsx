"use client";
import { useState, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SiteFilter } from "@/components/atelier/SiteFilter";
import { Face, Icon, dateText } from "@/components/atelier/Studio";
import { formatDateRange } from "@/lib/employee-space/labels";
import { changeGrant, decideLeave } from "./actions";
import type { AdminView, TeamView } from "./data";

const range = (from: string, until: string) => formatDateRange(new Date(from), new Date(until));
const day = (date: string) => dateText(date, { day: "numeric", month: "short", year: "numeric" });
function useSave() {
  const router = useRouter();
  const [waiting, setWaiting] = useState(false);
  const saving = useRef(false);
  const [note, setNote] = useState<{ error?: string; success?: string }>({});
  async function run(job: () => Promise<{ error?: string; success?: string }>, close: () => void) {
    if (saving.current) return;
    saving.current = true;
    setWaiting(true);
    setNote({});

    try {
      const reply = await job();
      setNote(reply);
      if (reply.success) close();
      if (reply.error) router.refresh();
    } catch {
      setNote({ error: "La réponse n’est pas arrivée. Actualisez la page avant de réessayer." });
    } finally {
      saving.current = false;
      setWaiting(false);
    }
  }
  return {
    waiting,
    run,
    reset: () => setNote({}),
    notice: note.error ? (
      <p className="mgrError" role="alert">
        {note.error}
      </p>
    ) : note.success ? (
      <p className="mgrSaved" role="status">
        <Icon name="check" />
        {note.success}
      </p>
    ) : null,
  };
}

function StaffList({ staff }: { staff: TeamView["staff"] }) {
  return (
    <ul className="mgrStaff">
      {staff.map((p) => (
        <li key={p.id}>
          <Face id={p.id} size={34} />
          <div>
            <b>
              {p.firstName} {p.lastName}
            </b>
            {p.position ? <small>{p.position}</small> : null}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function Delegations({ managers, today }: AdminView) {
  const [edit, setEdit] = useState<{ id: string; action: "save" | "revoke" } | null>(null);
  const [search, find] = useState("");
  const { waiting, run, reset, notice } = useSave();
  const active = managers.filter((m) => m.grant && m.grant.from <= today && today <= m.grant.until).length;
  const rows = managers.filter((m) =>
    (m.name + " " + m.email).toLocaleLowerCase("fr").includes(search.trim().toLocaleLowerCase("fr")),
  );
  return (
    <>
      <div className="officeTitle">
        <h2>Les responsables</h2>
        <Link className="textAction" href="/dashboard/team">
          Équipe RH <Icon name="arrow" />
        </Link>
      </div>
      <p className="mgrIntro">
        Un responsable peut accepter ou refuser les congés payés et RTT de son équipe. La période choisie précise
        quand il peut décider, même si les congés ont lieu plus tard.
      </p>
      <details className="mgrHelp">
        <summary>Quelles demandes restent chez les RH ?</summary>
        <p>
          Les RH gardent les justificatifs, les autres absences, les demandes soumises à une règle et celles du
          responsable lui-même. Seules les demandes envoyées par les salariés sont déléguées. Les RH peuvent
          toujours intervenir.
        </p>
        <p>
          Pour rattacher un salarié, modifiez le responsable sur sa fiche. À la fin de la période ou dès le retrait
          de l’accès, les demandes en attente restent dans Congés et absences.
        </p>
      </details>
      {managers.length ? (
        <div className="mgrTools">
          <b>
            {active} délégation{active > 1 ? "s" : ""} active{active > 1 ? "s" : ""}
          </b>
          <input
            type="search"
            aria-label="Rechercher un membre"
            placeholder="Nom ou adresse e-mail"
            value={search}
            disabled={waiting}
            onChange={(e) => {
              find(e.target.value);
              setEdit(null);
              reset();
            }}
          />
        </div>
      ) : null}
      {!managers.length ? (
        <div className="mgrEmpty">
          <h3>Aucun membre à qui déléguer</h3>
          <p>
            Invitez le responsable avec le rôle Membre, puis renseignez son nom dans les fiches des salariés
            concernés. Les administrateurs ont déjà accès aux demandes.
          </p>
          <Link className="textAction" href="/dashboard/team">
            Inviter un membre <Icon name="arrow" />
          </Link>
        </div>
      ) : !rows.length ? (
        <p>Aucun membre trouvé.</p>
      ) : null}
      {!edit ? notice : null}
      {rows.map((m) => {
        const grant = m.grant;
        const state = !grant
          ? "Chez les RH"
          : grant.from > today
            ? "Programmée"
            : grant.until < today
              ? "Terminée"
              : "Active";
        const key = { member: m.id, revision: grant?.revision ?? "" };
        const open = edit?.id === m.id;
        const start = grant && grant.until >= today ? grant.from : today;
        function show(action: "save" | "revoke") {
          setEdit({ id: m.id, action });
          reset();
        }
        return (
          <section className="mgrLine" key={m.id} aria-label={m.name}>
            <div className="mgrRow">
              <div className="mgrPerson">
                <Face id={m.id} size={40} />
                <div>
                  <h3>{m.name}</h3>
                  {m.email !== m.name ? <small>{m.email}</small> : null}
                </div>
              </div>
              <div>
                <b className={state === "Active" ? "mgrActive" : ""}>{state}</b>
                {grant ? <small>{range(grant.from, grant.until)}</small> : null}
              </div>
              <div className="mgrButtons">
                {m.staff.length ? (
                  <button
                    type="button"
                    className="mgrButton"
                    disabled={waiting}
                    aria-expanded={open && edit?.action === "save"}
                    onClick={() => show("save")}
                  >
                    {!grant ? "Déléguer" : state === "Terminée" ? "Renouveler" : "Modifier"}
                  </button>
                ) : (
                  <Link href="/dashboard/employees" className="textAction">
                    Rattacher un salarié <Icon name="arrow" />
                  </Link>
                )}
                {grant ? (
                  <button className="mgrButton mgrCancel" disabled={waiting} onClick={() => show("revoke")}>
                    {state === "Terminée" ? "Retirer la période" : "Retirer"}
                  </button>
                ) : null}
              </div>
            </div>
            {m.staff.length ? (
              <details className="mgrHelp">
                <summary>
                  {m.staff.length} salarié{m.staff.length > 1 ? "s" : ""} rattaché{m.staff.length > 1 ? "s" : ""}
                </summary>
                <StaffList staff={m.staff} />
              </details>
            ) : (
              <p>Aucun salarié rattaché. Modifiez le responsable sur la fiche du salarié.</p>
            )}
            {open ? (
              <form
                key={edit.action + (grant?.revision ?? "")}
                className="mgrForm"
                onSubmit={(e) => {
                  e.preventDefault();
                  const fields = new FormData(e.currentTarget);
                  run(
                    () =>
                      changeGrant(
                        edit.action === "revoke"
                          ? { ...key, op: "revoke" }
                          : {
                              ...key,
                              op: "save",
                              from: String(fields.get("from")),
                              until: String(fields.get("until")),
                            },
                      ),
                    () => setEdit(null),
                  );
                }}
              >
                {edit.action === "save" ? (
                  <>
                    <b>Autoriser {m.name} à accepter ou refuser les demandes</b>
                    <div className="mgrDates">
                      <label>
                        Début
                        <input type="date" name="from" defaultValue={start} required />
                      </label>
                      <label>
                        Fin incluse
                        <input
                          type="date"
                          name="until"
                          min={today}
                          defaultValue={grant && grant.until >= today ? grant.until : ""}
                          required
                        />
                      </label>
                    </div>
                    <p>
                      Les nouveaux rattachements seront inclus. La délégation expire à la fin du dernier jour, heure
                      de Paris.
                    </p>
                  </>
                ) : (
                  <b>Retirer la délégation de {m.name} ? Les décisions déjà enregistrées seront conservées.</b>
                )}
                {notice}
                <div className="mgrButtons">
                  <button className="mgrButton mgrPrimary" disabled={waiting}>
                    {waiting
                      ? "Enregistrement…"
                      : edit.action === "save"
                        ? "Enregistrer la délégation"
                        : "Confirmer le retrait"}
                  </button>
                  <button
                    type="button"
                    className="mgrButton"
                    disabled={waiting}
                    onClick={() => {
                      setEdit(null);
                      reset();
                    }}
                  >
                    Annuler
                  </button>
                </div>
              </form>
            ) : null}
          </section>
        );
      })}
    </>
  );
}

export function MyTeam({ staff: members, grant, requests: all, sites, staffSites }: TeamView) {
  const [site, pick] = useState("");
  const staff = members.filter((p) => !site || staffSites[p.id] === site);
  const requests = all.filter((q) => !site || staffSites[q.employeeId] === site);
  const [edit, setEdit] = useState<{ id: string; op: "approve" | "reject" } | null>(null);
  const { waiting, run, reset, notice } = useSave();
  return (
    <>
      <div className="officeTitle">
        <h2>Les congés de mon équipe</h2>
      </div>
      <p className="mgrIntro">
        {grant
          ? "Vous pouvez décider jusqu’au " +
            day(grant.until) +
            " inclus. Les RH traitent les demandes soumises à une règle ou accompagnées d’un justificatif."
          : "Les RH traitent les demandes. Vous n’avez pas de délégation active."}
      </p>
      {sites.length ? (
        <div className="mgrTools">
          <SiteFilter
            options={sites}
            value={site}
            onChange={(s) => {
              pick(s);
              setEdit(null);
              reset();
            }}
          />
          <small>Selon le site actuel de chaque salarié</small>
        </div>
      ) : null}
      {!requests.some((r) => r.id === edit?.id) ? notice : null}
      {grant ? (
        <div className="mgrTools">
          <b>À traiter · {requests.length}</b>
          <span>Congés payés et RTT</span>
        </div>
      ) : null}
      {grant && !requests.length ? <p className="mgrEmpty">Aucune demande à traiter pour le moment.</p> : null}
      {grant
        ? requests.map((q) => {
            const open = edit?.id === q.id;
            const choose = (op: "approve" | "reject") => {
              reset();
              setEdit({ id: q.id, op });
            };
            return (
              <section className="mgrLine" key={q.id} aria-label={q.name}>
                <div className="mgrRow">
                  <div className="mgrPerson">
                    <Face id={q.employeeId} size={40} />
                    <div>
                      <h3>{q.name}</h3>
                      <small>Demande du {day(q.requested)}</small>
                    </div>
                  </div>
                  <div>
                    <b>{q.kind}</b>
                    <small>{range(q.start, q.end)}</small>
                  </div>
                  <div className="mgrButtons">
                    <button className="mgrButton mgrPrimary" disabled={waiting} onClick={() => choose("approve")}>
                      Accepter
                    </button>
                    <button className="mgrButton" disabled={waiting} onClick={() => choose("reject")}>
                      Refuser
                    </button>
                  </div>
                </div>
                {q.overlap ? (
                  <p className="mgrWarning">
                    {q.overlap === 1 ? "Un autre membre a" : q.overlap + " autres membres ont"} déjà un congé payé
                    ou un RTT validé sur tout ou partie de cette période.
                  </p>
                ) : null}
                {open ? (
                  <form
                    className="mgrForm"
                    key={edit.op}
                    onSubmit={(e) => {
                      e.preventDefault();
                      const reason = String(new FormData(e.currentTarget).get("reason") ?? "");
                      run(
                        () =>
                          decideLeave({
                            id: q.id,
                            op: edit.op,
                            reason,
                            revision: grant.revision,
                            version: q.version,
                          }),
                        () => setEdit(null),
                      );
                    }}
                  >
                    <b>
                      {edit.op === "approve" ? "Accepter" : "Refuser"} la demande de {q.name}{" "}
                      {range(q.start, q.end)} ?
                    </b>
                    {edit.op === "reject" ? (
                      <label>
                        Motif visible par le salarié
                        <textarea name="reason" maxLength={500} required rows={3} />
                      </label>
                    ) : null}
                    {notice}
                    <div className="mgrButtons">
                      <button disabled={waiting} className="mgrButton mgrPrimary">
                        {waiting
                          ? "Enregistrement…"
                          : edit.op === "approve"
                            ? "Confirmer l’accord"
                            : "Confirmer le refus"}
                      </button>
                      <button
                        type="button"
                        className="mgrButton"
                        disabled={waiting}
                        onClick={() => {
                          setEdit(null);
                          reset();
                        }}
                      >
                        Annuler
                      </button>
                    </div>
                  </form>
                ) : null}
              </section>
            );
          })
        : null}
      <div className="mgrTools">
        <h3>Mon équipe · {staff.length}</h3>
      </div>
      <StaffList staff={staff} />
    </>
  );
}
