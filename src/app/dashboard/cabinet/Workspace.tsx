"use client";
import { useState, useRef, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Panel } from "@/components/atelier/Panel";
import { Icon, Face } from "@/components/atelier/Studio";
import { BULLETIN_VARIABLES } from "@/lib/payroll/bulletin/variables";
import { entryTabOf } from "@/lib/payroll/entry-grid";
import { fmtDays, frDay, unitName } from "@/lib/cabinet/leave";
import {
  type Person,
  type CabinetRow,
  type Worksheet,
  type ImportReview,
  balanceTemplate,
  csv,
  headers,
} from "@/lib/cabinet/format";
import { cabinetAction } from "./actions";

import { download } from "@/lib/cabinet/download";
function useCommand() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const lock = useRef(false),
    router = useRouter();
  function clear() {
    setError("");
    setMessage("");
  }
  async function run(cmd: Parameters<typeof cabinetAction>[0]) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    clear();
    try {
      const reply = await cabinetAction(cmd);
      if ("error" in reply) {
        setError(reply.error);
        return;
      }
      if (reply.csv && reply.file) download(reply.file, reply.csv);
      if (!reply.preview) {
        setMessage(reply.success);
        router.refresh();
      }
      return reply;
    } catch {
      setError("Opération non confirmée. Rechargez la page pour vérifier.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const feedback = error ? (
    <p role="alert" className="cabError">
      {error}
    </p>
  ) : message ? (
    <p role="status" className="cabSuccess">
      {message}
    </p>
  ) : null;
  return { busy, run, clear, feedback, setError };
}
const weekLabels = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
function Week({ name, start = "", legend }: { name: string; start?: string; legend: string }) {
  return (
    <fieldset>
      <legend>{legend}</legend>
      <div className="cabWeek">
        {weekLabels.map((label, i) => (
          <label key={label}>
            <input type="checkbox" name={name} value={i + 1} defaultChecked={start.includes(String(i + 1))} />
            <span>{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
const str = (f: FormData, k: string) => String(f.get(k) ?? "");
type Balance = {
  remaining: number;
  accruing: number | null;
  asOf: string;
  unit: string;
  companyWeek: string | null;
};
export function Balances({
  dossier,
  people,
  selected,
  today,
  month,
  balances,
}: {
  dossier: string;
  people: Person[];
  selected?: string;
  today: string;
  month: string;
  balances: Record<string, Balance>;
}) {
  const [mode, open] = useState<"profile" | "import" | "balance" | null>(
    people.some((p) => p.id === selected) ? "profile" : null,
  );
  const [id, select] = useState(selected ?? ""),
    [search, searchFor] = useState("");
  const [unit, setUnit] = useState(""),
    [review, setReview] = useState<ImportReview | null>(null),
    [raw, setRaw] = useState("");
  const { busy, run, clear, feedback, setError } = useCommand();
  const person = people.find((p) => p.id === id);
  const linked = people.filter((p) => p.reference),
    prior = balances[id];
  const current = people.filter((p) =>
    [p.name, p.reference, p.hint].join(" ").toLowerCase().includes(search.toLowerCase().trim()),
  );
  function show(next: typeof mode, personId = "") {
    if (busy) return;
    clear();
    select(personId);
    open(next);
    setReview(null);
    setRaw("");
    setUnit(balances[personId]?.unit ?? "");
  }
  async function verify(text: string) {
    setRaw(text);
    setReview(null);
    const answer = await run({ kind: "review", raw: text });
    if (answer?.preview) setReview(answer.preview);
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (mode === "profile" && person) {
      if (
        await run({
          kind: "link",
          employeeId: person.id,
          weekdays: form.getAll("day").join(""),
          reference: str(form, "reference"),
          updated: person.updated,
        })
      )
        open(null);
    } else if (review) {
      if (await run({ kind: "import", raw, revision: review.revision })) open(null);
    } else if (mode === "balance" && person) {
      await verify(
        csv([
          headers,
          [
            dossier,
            person.reference,
            "CP",
            str(form, "asOf"),
            unit,
            str(form, "remaining"),
            str(form, "accruing"),
            form.getAll("company").join(""),
          ],
        ]),
      );
    }
  }
  return (
    <>
      <div className="cabTools">
        <div>
          <h3>
            Matricules associés · {linked.length} sur {people.length}
          </h3>
          <p>Un salarié par matricule, même en cas d’homonymie.</p>
        </div>
        <div className="cabActions">
          {linked.length ? (
            <button onClick={() => download("modele-soldes.csv", balanceTemplate(dossier, linked))}>
              Modèle CSV <Icon name="download" />
            </button>
          ) : null}
          {linked.length ? (
            <button className="cabPrimary" onClick={() => show("import")}>
              Importer des soldes
            </button>
          ) : (
            <button className="cabPrimary" onClick={() => show("profile", people[0].id)}>
              Associer un matricule
            </button>
          )}
        </div>
      </div>
      {!mode && feedback}
      <label className="cabSearch">
        <Icon name="search" />
        <input
          type="search"
          value={search}
          onChange={(e) => searchFor(e.target.value)}
          placeholder="Nom, poste ou matricule"
          aria-label="Rechercher un salarié"
        />
      </label>
      <div className="cabList">
        {current.map((p) => {
          const b = balances[p.id];
          return (
            <div key={p.id} className="cabItem">
              <div className="cabWho">
                <Face id={p.id} size={36} />
                <div>
                  <b>{p.name}</b>
                  <small>{p.hint}</small>
                </div>
              </div>
              <button className="cabEdit" onClick={() => show("profile", p.id)}>
                {p.reference || "Associer"} <Icon name="arrow" />
              </button>
              <div>
                {b ? (
                  <>
                    <b>{fmtDays(b.remaining)}</b>
                    <small>
                      {b.unit === "OUVRES" ? "Ouvrés" : "Ouvrables"} · {frDay(b.asOf)}
                    </small>
                  </>
                ) : (
                  <span className="cabMuted">Aucun relevé du cabinet</span>
                )}
              </div>
              {p.reference ? (
                <button className="cabEdit" onClick={() => show("balance", p.id)}>
                  {b ? "Actualiser" : "Saisir le solde"} <Icon name="arrow" />
                </button>
              ) : (
                <span />
              )}
            </div>
          );
        })}
      </div>
      {!current.length && <p className="cabEmpty">Aucune fiche correspondante.</p>}
      <div className="cabTools">
        <p>
          Le portail reprend le dernier relevé daté ou le dernier bulletin RH Pilot clôturé. À date égale, le
          bulletin prévaut.
        </p>
        <Link href={"/dashboard/cabinet?vue=mois&mois=" + month} className="cabPrimary">
          Préparer le mois <Icon name="arrow" />
        </Link>
      </div>
      {mode ? (
        <Panel
          title={
            mode === "profile"
              ? "Matricule et planning"
              : mode === "balance"
                ? "Reprendre le solde"
                : "Importer les soldes"
          }
          onClose={() => show(null)}
        >
          <form className="cabForm" onSubmit={submit}>
            {person ? (
              <div>
                <strong>{person.name}</strong>
                <small>{person.hint}</small>
              </div>
            ) : null}
            {mode === "profile" && person ? (
              <>
                <label>
                  Matricule du cabinet
                  <input
                    data-first
                    name="reference"
                    required
                    maxLength={32}
                    defaultValue={person.reference}
                    placeholder="Ex. EMP-024"
                  />
                </label>
                <Week name="day" start={person.weekdays} legend="Jours travaillés par le salarié" />
                <p>
                  Ces jours servent au décompte quand la fiche ne contient pas d’horaire. En cas de doute,
                  laissez tout décoché. La demande restera à confirmer.
                </p>
                <Link href={"/dashboard/employees/" + person.id}>
                  Vérifier la fiche de {person.name} <Icon name="arrow" />
                </Link>
              </>
            ) : null}
            {mode === "balance" && person ? (
              <fieldset disabled={!!review}>
                <p>
                  Recopiez les jours restants du relevé. Les demandes antérieures ou égales à sa date sont
                  considérées comme déjà décomptées.
                </p>
                <label>
                  Date du relevé
                  <input
                    data-first
                    type="date"
                    name="asOf"
                    min={prior?.asOf ?? person.hire}
                    max={today}
                    defaultValue={prior?.asOf}
                    required
                  />
                </label>
                <label>
                  Unité
                  <select value={unit} required onChange={(e) => setUnit(e.target.value)}>
                    <option value="" disabled>
                      Unité du relevé
                    </option>
                    <option value="OUVRABLES">Jours ouvrables</option>
                    <option value="OUVRES">Jours ouvrés</option>
                  </select>
                </label>
                {unit === "OUVRES" ? (
                  <Week
                    name="company"
                    start={prior?.companyWeek ?? ""}
                    legend="Cinq jours d’ouverture de l’entreprise"
                  />
                ) : null}
                <label>
                  Congés disponibles
                  <input name="remaining" inputMode="decimal" required defaultValue={prior?.remaining} />
                </label>
                <label>
                  En cours d’acquisition (facultatif)
                  <input name="accruing" inputMode="decimal" defaultValue={prior?.accruing ?? ""} />
                </label>
              </fieldset>
            ) : null}
            {mode === "import" ? (
              <>
                <p>
                  Utilisez le modèle CSV des salariés associés. Indiquez le solde CP restant à la date du
                  relevé (AAAA-MM-JJ). Les jours antérieurs sont réputés inclus.
                </p>
                <p>
                  Indiquez OUVRES avec les cinq jours d’ouverture (12345 pour lundi à vendredi), ou OUVRABLES
                  avec la dernière colonne vide. L’acquisition est facultative.
                </p>
                <button
                  type="button"
                  className="cabEdit"
                  onClick={() => download("modele-soldes.csv", balanceTemplate(dossier, linked))}
                >
                  Télécharger le modèle <Icon name="download" />
                </button>
                <label>
                  CSV UTF-8 · 500 Ko maximum
                  <input
                    data-first
                    type="file"
                    accept=".csv,text/csv"
                    disabled={busy}
                    onChange={async (e) => {
                      const input = e.currentTarget,
                        file = input.files?.[0];
                      input.value = "";
                      setReview(null);
                      clear();
                      if (!file) return;
                      if (file.size > 500000) {
                        setError("Le fichier dépasse 500 Ko.");
                        return;
                      }
                      try {
                        await verify(await file.text());
                      } catch {
                        setError("Impossible de lire ce fichier.");
                      }
                    }}
                  />
                </label>
              </>
            ) : null}
            {review ? (
              <div className="cabReview" aria-live="polite">
                {review.errors.length ? (
                  <>
                    <strong>Import suspendu. Aucune ligne enregistrée.</strong>
                    {review.errors.slice(0, 20).map((e) => (
                      <p key={e}>{e}</p>
                    ))}
                    {review.errors.length > 20 ? <p>Et {review.errors.length - 20} autres erreurs.</p> : null}
                  </>
                ) : (
                  <>
                    <b>
                      {review.values.length} solde{review.values.length > 1 ? "s" : ""} à enregistrer ·{" "}
                      {review.unchanged} inchangé{review.unchanged > 1 ? "s" : ""}
                    </b>
                    {review.values.map((v) => (
                      <p key={v.employeeId}>
                        {v.reference} · {people.find((p) => p.id === v.employeeId)?.name}
                        <br />
                        {frDay(v.asOf)} · {fmtDays(v.remaining)} en {unitName(v.unit)}
                        {v.accruing !== null ? " · En acquisition " + fmtDays(v.accruing) : ""}
                      </p>
                    ))}
                  </>
                )}
                {mode === "balance" ? (
                  <button type="button" className="cabEdit" onClick={() => setReview(null)}>
                    Corriger la saisie
                  </button>
                ) : null}
              </div>
            ) : null}
            {feedback}
            {mode === "profile" ||
            (!review && mode === "balance") ||
            (review && !review.errors.length && review.values.length > 0) ? (
              <button type="submit" className="cabPrimary" disabled={busy}>
                {busy
                  ? "Vérification…"
                  : mode === "profile"
                    ? "Enregistrer la fiche"
                    : review
                      ? "Confirmer les soldes"
                      : "Vérifier le solde"}
              </button>
            ) : null}
          </form>
        </Panel>
      ) : null}
    </>
  );
}

const catalog = BULLETIN_VARIABLES.filter((v) => entryTabOf(v.code));
const timestamp = (value: string) =>
  new Date(value).toLocaleString("fr-FR", {
    timeZone: "Europe/Paris",
    dateStyle: "medium",
    timeStyle: "short",
  });
const stageLabel = {
  READY: "Préparé",
  DOWNLOAD: "Téléchargement demandé",
  SENT: "Remise confirmée",
  CHECKED: "Import contrôlé",
};
const amount = (r: CabinetRow) => r.amount.toLocaleString("fr-FR") + " " + r.unit;
export function MonthlyFile({
  people,
  data,
  history,
}: {
  people: Person[];
  data: Worksheet;
  history: boolean;
}) {
  const { busy, run, clear, feedback } = useCommand();
  const { month, revision, rows, changes, base, issues } = data;
  const [panel, setPanel] = useState<"line" | "remove" | "sent" | "checked" | null>(null);
  const [row, setRow] = useState<CabinetRow>(),
    [fileId, setFileId] = useState("");
  const [code, setCode] = useState("ACTIVITY_BONUS");
  const [review, setReview] = useState("");
  const file = data.history.find((f) => f.id === fileId);
  const newest = data.history[0];
  const pending = data.pending;
  const team = people.filter(
    (p) => p.hire.slice(0, 7) <= month && (!p.until || p.until.slice(0, 7) >= month),
  );
  const def = catalog.find((v) => v.code === code);
  const actions = "/dashboard/cabinet?mois=" + month + "&vue=";
  const hasRows = rows.length > 0 || changes.length > 0;
  const allow = hasRows && !issues.length;
  function edit(item?: CabinetRow) {
    setRow(item);
    setCode(item?.code ?? "ACTIVITY_BONUS");
    clear();
    setPanel("line");
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const answer = await run({
      kind: "save",
      month,
      revision,
      amount: str(form, "amount"),
      employeeId: row?.employeeId ?? str(form, "employee"),
      code,
      id: row?.sourceId,
    });
    if (answer) {
      setPanel(null);
      setReview("");
    }
  }
  async function prepare(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const destination = data.destination || str(new FormData(e.currentTarget), "destination");
    const result = await run({
      kind: "prepare",
      month,
      revision,
      destination,
      reviewed: review === revision,
      previous: newest?.version ?? 0,
    });
    if (result) setReview("");
  }
  const files = data.history.map((b, i) => (
    <div className="cabFile" key={b.id}>
      <div>
        <h3>
          V{b.version} · {b.destination}
        </h3>
        <p>
          {timestamp(b.created)} · {b.actor} · {b.count} ligne{b.count === 1 ? "" : "s"}
        </p>
        <strong>{stageLabel[b.stage]}</strong>
        {!b.current && i === 0 ? <span> · Données modifiées</span> : null}
        <details>
          <summary>Historique et empreinte</summary>
          {b.trace.map((event, j) => (
            <small key={j}>
              {timestamp(event.at)} · {event.label} · {event.by}
            </small>
          ))}
          <small>Lot {b.id}</small>
          <small>SHA-256 · {b.checksum}</small>
        </details>
      </div>
      <div className="cabActions">
        <button disabled={busy} onClick={() => run({ kind: "download", id: b.id, month })}>
          <Icon name="download" />
          CSV V{b.version}
        </button>
        {b.stage === "DOWNLOAD" && i === 0 && b.current && !issues.length ? (
          <button
            disabled={busy}
            onClick={() => {
              setFileId(b.id);
              setPanel("sent");
              clear();
            }}
            className="cabPrimary"
          >
            Confirmer la remise
          </button>
        ) : null}
        {b.stage === "SENT" ? (
          <button
            disabled={busy}
            onClick={() => {
              setFileId(b.id);
              setPanel("checked");
              clear();
            }}
            className="cabPrimary"
          >
            Confirmer l’import
          </button>
        ) : null}
      </div>
    </div>
  ));
  return (
    <>
      {data.demo ? (
        <p className="cabNotice">
          Entreprise de démonstration. Les données sont fictives. Conservez ces fichiers pour vos essais.
        </p>
      ) : null}
      {!panel && feedback}
      {history ? (
        <>
          <p className="cabDesc">
            Chaque téléchargement reprend le fichier d’origine. La remise et le contrôle de l’import sont
            confirmés manuellement par votre équipe.
          </p>
          {files.length ? (
            files
          ) : (
            <div className="cabEmpty">
              <h3>Aucun fichier préparé ce mois-ci</h3>
              <Link href={actions + "mois"}>
                Voir les variables <Icon name="arrow" />
              </Link>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="cabTools">
            <div>
              <h3>
                {rows.length
                  ? rows.length + " ligne" + (rows.length === 1 ? "" : "s") + " à vérifier"
                  : "Préparez vos variables"}
              </h3>
              <p>
                Les absences validées sont reprises automatiquement. Seules les lignes du mois figurent dans
                le CSV.
              </p>
              {data.payroll ? (
                <p>
                  Les variables de paie interne sont reprises ici. Modifiez-les dans leur registre d’origine.
                </p>
              ) : null}
            </div>
            {team.length ? (
              <button className="cabPrimary" onClick={() => edit()}>
                <Icon name="plus" />
                Ajouter une variable
              </button>
            ) : (
              <Link href="/dashboard/employees">Vérifier mes salariés</Link>
            )}
          </div>
          {issues.length || pending ? (
            <section className="cabNotice">
              {issues.length ? <h3>À corriger avant de préparer le fichier</h3> : null}
              {issues.map((v, i) => (
                <Link key={i} href={v.href}>
                  {v.message} <Icon name="arrow" />
                </Link>
              ))}
              {pending ? (
                <Link href="/dashboard/absences">
                  {pending} demande{pending === 1 ? " en attente exclue" : "s en attente exclues"} du fichier{" "}
                  <Icon name="arrow" />
                </Link>
              ) : null}
            </section>
          ) : null}
          <div className="cabList" id="lignes">
            {rows.map((r) => (
              <div key={r.source + "-" + r.sourceId} className="cabItem cabRow">
                <div className="cabWho">
                  <Face id={r.employeeId} size={36} />
                  <div>
                    <b>{r.employee}</b>
                    <small>{r.reference || "Matricule manquant"}</small>
                  </div>
                </div>
                <div>
                  {r.label}
                  <small>
                    {r.start
                      ? frDay(r.start) + " – " + frDay(r.end)
                      : r.source === "Paie"
                        ? "Variables de paie"
                        : "Saisie pour le cabinet"}
                  </small>
                </div>
                <b>{amount(r)}</b>
                {r.source === "Cabinet" ? (
                  <button className="cabEdit" onClick={() => edit(r)}>
                    Modifier <Icon name="arrow" />
                  </button>
                ) : (
                  <Link
                    className="cabEdit"
                    href={
                      r.source === "Paie"
                        ? "/dashboard/payroll?periode=" + encodeURIComponent(data.periodId ?? "")
                        : "/dashboard/absences?demande=" + encodeURIComponent(r.sourceId)
                    }
                  >
                    Voir la source <Icon name="arrow" />
                  </Link>
                )}
              </div>
            ))}
          </div>
          {!hasRows ? (
            <section className="cabEmpty">
              <h3>Rien à transmettre pour ce mois</h3>
              <p>Ajoutez une prime ou des heures, ou vérifiez les demandes en attente.</p>
              <Link href="/dashboard/absences">
                Voir les demandes <Icon name="arrow" />
              </Link>
            </section>
          ) : null}
          {base !== null ? (
            <div className="cabCompare">
              <h3>Depuis la remise V{base}</h3>
              {!changes.length ? <p>Aucun changement.</p> : null}
              {changes.map(({ before, after }, i) => {
                const line = after ?? before!;
                return (
                  <div key={i}>
                    <strong>{!before ? "Ajout" : !after ? "Retrait" : "Correction"}</strong>
                    <span>
                      {line.employee} · {line.label}
                      <small>
                        {before
                          ? before.reference +
                            " · " +
                            amount(before) +
                            (before.start ? " · " + frDay(before.start) + " – " + frDay(before.end) : "")
                          : ""}
                        {before && after ? " → " : ""}
                        {after
                          ? after.reference +
                            " · " +
                            amount(after) +
                            (after.start ? " · " + frDay(after.start) + " – " + frDay(after.end) : "")
                          : ""}
                      </small>
                    </span>
                  </div>
                );
              })}
              {changes.length ? (
                <p>
                  Le CSV contient le mois complet. Signalez les retraits au cabinet et convenez du
                  remplacement de la version précédente pour éviter un double paiement.
                </p>
              ) : null}
            </div>
          ) : null}
          {hasRows && !newest?.current ? (
            <form onSubmit={prepare} className="cabPrepare">
              <h3>Préparer la version {(newest?.version ?? 0) + 1}</h3>
              <p>
                Format RH Pilot à vérifier avec votre cabinet. Le fichier est conservé ici. Aucun envoi
                automatique.
              </p>
              {data.destination ? (
                <p>
                  Dossier · <b>{data.destination}</b>
                </p>
              ) : (
                <label>
                  Nom du dossier chez le cabinet
                  <input
                    name="destination"
                    placeholder="Nom ou référence du dossier"
                    maxLength={80}
                    required
                  />
                </label>
              )}
              <label className="cabConfirm">
                <input
                  type="checkbox"
                  required
                  disabled={!allow}
                  checked={review === revision}
                  onChange={(e) => setReview(e.target.checked ? revision : "")}
                />
                <span>
                  J’ai vérifié les lignes, les unités et les matricules
                  {pending ? " ainsi que les demandes exclues" : ""}.
                </span>
              </label>
              {!allow ? <p>Corrigez les points signalés au-dessus des lignes.</p> : null}
              <button className="cabPrimary" type="submit" disabled={!allow || review !== revision || busy}>
                {busy ? "Préparation…" : "Préparer le fichier"} <Icon name="arrow" />
              </button>
            </form>
          ) : null}
          {newest ? (
            <section className="cabLatest">
              <h3>Dernière version conservée</h3>
              {files[0]}
              <Link href={actions + "historique"}>
                Voir les remises <Icon name="arrow" />
              </Link>
            </section>
          ) : null}
        </>
      )}
      {panel ? (
        <Panel
          title={
            panel === "line"
              ? row
                ? "Modifier la variable"
                : "Ajouter une variable"
              : panel === "remove"
                ? "Retirer la variable"
                : panel === "sent"
                  ? "Confirmer la remise"
                  : "Confirmer le contrôle"
          }
          onClose={() => {
            if (!busy) {
              clear();
              setPanel(null);
            }
          }}
        >
          {panel === "line" ? (
            <form className="cabForm" onSubmit={save}>
              {row ? (
                <strong>
                  {row.employee} · {row.reference}
                </strong>
              ) : (
                <label>
                  Salarié
                  <select data-first name="employee" required defaultValue="">
                    <option value="" disabled>
                      Choisir une fiche
                    </option>
                    {team.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} · {p.reference || p.hint}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                Variable
                <select value={code} disabled={!!row} onChange={(e) => setCode(e.target.value)}>
                  {catalog.map((v) => (
                    <option key={v.code} value={v.code}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {def?.unit === "EUR" ? "Montant (€)" : def?.unit === "HOURS" ? "Nombre d’heures" : "Quantité"}
                <input
                  name="amount"
                  required
                  inputMode="decimal"
                  defaultValue={row?.amount}
                  placeholder="0,00"
                />
              </label>
              <p>Cette saisie concerne uniquement le fichier du cabinet. Elle ne modifie aucun bulletin.</p>
              {feedback}
              <button className="cabPrimary" type="submit" disabled={busy}>
                {row ? "Enregistrer la correction" : "Ajouter au mois"}
              </button>
              {row ? (
                <button type="button" className="cabEdit" disabled={busy} onClick={() => setPanel("remove")}>
                  <Icon name="bin" />
                  Retirer la variable
                </button>
              ) : null}
            </form>
          ) : (
            <div className="cabForm">
              {panel === "remove" && row ? (
                <p>
                  Retirer {row.label.toLowerCase()} de {amount(row)} pour {row.employee} ? Les fichiers
                  antérieurs sont conservés.
                </p>
              ) : (
                <>
                  <b>
                    V{file?.version} · {file?.destination} · {month}
                  </b>
                  <p>
                    {panel === "sent"
                      ? "Confirmez cette étape uniquement après avoir remis ce fichier à votre cabinet par votre canal habituel."
                      : "Confirmez que vous avez rapproché les lignes et les montants importés avec votre cabinet."}{" "}
                    Cette action sera datée et enregistrée à votre nom.
                  </p>
                </>
              )}
              {feedback}
              <button
                className="cabPrimary"
                disabled={busy}
                onClick={async () => {
                  if (panel === "remove" && !row) return;
                  const result = await run(
                    panel === "remove"
                      ? { kind: "remove", month, id: row!.sourceId, revision }
                      : { kind: panel, month, id: fileId },
                  );
                  if (result) {
                    setReview("");
                    setPanel(null);
                  }
                }}
              >
                {panel === "remove" ? "Retirer cette ligne" : "Je confirme"}
              </button>
            </div>
          )}
        </Panel>
      ) : null}
    </>
  );
}
