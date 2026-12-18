"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Face, Icon, PageTop } from "@/components/atelier/Studio";
import { Panel } from "@/components/atelier/Panel";
import { BULLETIN_VARIABLES, getBulletinVariable } from "@/lib/payroll/bulletin/variables";
import { entryTabOf, parseCellInput, cellKey } from "@/lib/payroll/entry-grid";
import type { Ledger, LedgerRow } from "@/lib/payroll/monthly-ledger";
import { ledgerAction, type Command } from "./ledgerActions";
const units = { EUR: "€", HOURS: "h", UNITS: "unités" };
type Filter = "all" | "todo" | "leave";
const catalog = BULLETIN_VARIABLES.filter((d) => entryTabOf(d.code));
const groups = [...new Set(catalog.map((d) => d.group))];
const amount = (r: LedgerRow) =>
  r.value.toLocaleString("fr-FR", { minimumFractionDigits: r.unit === "€" ? 2 : 0, maximumFractionDigits: 2 }) +
  " " +
  (r.value === 1 ? r.unit.replace("unités", "unité").replace("calendaires", "calendaire") : r.unit);

export function PayrollWorkspace({
  ledger,
  calculationBlocker,
  month,
  initial,
  missing,
}: {
  ledger: Ledger;
  calculationBlocker: string | null;
  month: string;
  initial?: string;
  missing: number;
}) {
  const { period, people, rows, revision } = ledger;
  const [filter, choose] = useState<Filter>(initial === "controle" ? "todo" : initial === "absences" ? "leave" : "all");
  const [editor, edit] = useState<LedgerRow | "new" | null>(null),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const [person, pick] = useState(""),
    [code, select] = useState(""),
    [raw, enter] = useState("");
  const router = useRouter(),
    draft = period.status === "DRAFT";
  const root = "/dashboard/payroll/" + period.id,
    grid = root + "?tab=saisie&sub=";
  const def = getBulletinVariable(code);
  const existing = editor !== "new" ? editor : null;
  const employee = people.find((p) => p.id === person);
  const duplicate = !existing && rows.find((r) => r.employeeId === person && r.code === code && !r.absenceId);
  const checked = rows.filter((r) => r.checked).length;
  const complete = rows.length > 0 && checked === rows.length;
  const exportable = complete && !ledger.outside && !ledger.unresolved;
  const visible = rows.filter((r) => filter === "all" || (filter === "todo" ? !r.checked : !!r.absenceId));
  const columns: [Filter, string][] = [
    ["all", "Variables · " + rows.length],
    ["todo", "À vérifier · " + (rows.length - checked)],
    ["leave", "Absences"],
  ];
  const linked = (r: LedgerRow) =>
    r.absenceId
      ? "/dashboard/absences?demande=" + r.absenceId
      : !entryTabOf(r.code)
        ? grid + "absences"
        : grid + entryTabOf(r.code) + "&focus=" + encodeURIComponent(cellKey(r.employeeId, r.code));
  function open(row?: LedgerRow) {
    if (row && (!row.editable || !draft)) {
      router.push(linked(row));
      return;
    }
    fail("");
    edit(row || "new");
    pick(row?.employeeId || (people.length === 1 ? people[0].id : ""));
    select(row?.code || "");
    enter(row ? String(row.value).replace(".", ",") : "");
  }
  async function run(cmd: Command) {
    if (busy) return;
    wait(true);
    fail("");
    try {
      const reply = await ledgerAction(period.id, revision, cmd);
      if ("error" in reply) {
        fail(reply.error);
        return;
      }
      if (reply.csv) {
        const url = URL.createObjectURL(new Blob([reply.csv], { type: "text/csv;charset=utf-8" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = "variables-" + period.year + "-" + String(period.month).padStart(2, "0") + ".csv";
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      } else if (cmd.kind === "save") {
        edit(null);
        choose("all");
      }
    } catch {
      fail("Impossible de confirmer l’opération. Actualisez le mois.");
    } finally {
      wait(false);
    }
  }
  const toggle = (r: LedgerRow) => run({ kind: "check", version: r.version, checked: !r.checked });
  const message = error ? (
    <p role="alert" className="ledgerError">
      {error}{" "}
      <button type="button" className="underline" onClick={() => router.refresh()}>
        Actualiser
      </button>
    </p>
  ) : null;
  return (
    <>
      <PageTop title="Variables de paie" icon="file">
        <Link className="textAction" href="/dashboard/payroll?vue=mois">
          <Icon name="history" />
          Mois
        </Link>
        {draft && people.length ? (
          <button className="add" aria-label="Ajouter une variable" onClick={() => open()}>
            <Icon name="plus" />
            <span>Ajouter une variable</span>
          </button>
        ) : null}
      </PageTop>
      <div id="board">
        <div className="office payroll">
          <div className="officeTitle">
            <h2>
              {month} <em>{period.year}</em>
            </h2>
            <button
              className="add"
              onClick={() => run({ kind: "export" })}
              disabled={busy || !exportable}
              aria-label="Exporter le CSV de contrôle"
            >
              <Icon name="download" />
              CSV de contrôle
            </button>
          </div>
          {calculationBlocker && (
            <p className="payPeriodNotice">
              <strong>Variables de paie uniquement.</strong> {calculationBlocker} Vous pouvez préparer les variables,
              les vérifier et exporter le CSV pour votre cabinet.
            </p>
          )}
          {draft ? (
            <div className="payLine">
              <div className="row between">
                <b aria-live="polite">
                  {checked} sur {rows.length} vérifiée{checked === 1 ? "" : "s"}
                </b>
                <button
                  className="textAction"
                  disabled={!rows.length || busy}
                  onClick={() => run({ kind: "all", checked: !complete })}
                >
                  <Icon name={complete ? "reset" : "tickAll"} />
                  {complete ? "Rouvrir le contrôle" : "Tout vérifier"}
                </button>
              </div>
              <div className="payTrack">
                {rows.map((r) => (
                  <button
                    key={r.id}
                    title={r.employee + " · " + r.label}
                    aria-label={"Contrôle " + r.employee + ", " + r.label}
                    aria-pressed={r.checked}
                    disabled={busy}
                    onClick={() => toggle(r)}
                  />
                ))}
              </div>
            </div>
          ) : (
            <div className="payLine row between">
              <b>{period.status === "LOCKED" ? "Mois clôturé" : "Paie calculée"}</b>
              <Link href={root} className="textAction">
                {period.status === "LOCKED" ? "Consulter les bulletins" : "Relire les bulletins"}
                <Icon name="arrow" />
              </Link>
            </div>
          )}
          <div className="tabs sixTabs studioScroll">
            {columns.map(([key, label]) => (
              <button key={key} aria-pressed={filter === key} onClick={() => choose(key)}>
                {label}
              </button>
            ))}
          </div>
          {editor ? null : message}
          {ledger.unresolved || ledger.outside ? (
            <p className="ledgerError">
              {ledger.outside ? ledger.outside + " variable(s) hors période. " : ""}
              {ledger.unresolved ? ledger.unresolved + " arrêt(s) à régulariser. " : ""}
              <Link className="underline" href={root + "?tab=controle"}>
                Voir les contrôles
              </Link>
            </p>
          ) : null}
          <div className="ledger" aria-busy={busy}>
            <div className="ledgerHead">
              <span>Salarié</span>
              <span>Variable</span>
              <span>Valeur</span>
              <span>Origine</span>
              <span>Contrôle</span>
            </div>
            {visible.map((r) => (
              <div className="ledgerRow" key={r.id}>
                <Link href={"/dashboard/employees/" + r.employeeId + "?onglet=paie"} className="vPerson">
                  <Face id={r.employeeId} size={37} />
                  <b>{r.employee}</b>
                </Link>
                <button className="vValue" onClick={() => open(r)}>
                  <b>{r.label}</b>
                  {r.memo ? <small>{r.memo}</small> : null}
                </button>
                <span className="measure">{amount(r)}</span>
                <span className="source">{r.origin}</span>
                <button
                  className="verify"
                  disabled={!draft || busy}
                  aria-label={"Vérifier " + r.label + ", " + r.employee}
                  aria-pressed={r.checked}
                  onClick={() => toggle(r)}
                >
                  <i>{r.checked ? <Icon name="tick" /> : null}</i>
                  <span>{r.checked ? "Vérifiée" : draft ? "À vérifier" : "Lecture seule"}</span>
                </button>
                <button
                  className="tool pencil"
                  aria-label={(draft && r.editable ? "Modifier " : "Consulter ") + r.label + " de " + r.employee}
                  onClick={() => open(r)}
                >
                  <Icon name={draft && r.editable ? "pen" : "right"} />
                </button>
              </div>
            ))}
            {!visible.length ? (
              <div className="quiet">
                {!people.length
                  ? "Aucun salarié sous contrat ce mois-ci."
                  : filter === "leave"
                    ? "Aucune absence validée sur ce mois."
                    : rows.length
                      ? "Toutes les variables sont vérifiées."
                      : "Aucune variable saisie pour ce mois."}
                {!people.length ? (
                  <Link className="textAction" href="/dashboard/employees">
                    Voir les salariés <Icon name="arrow" />
                  </Link>
                ) : !rows.length && draft && filter !== "leave" ? (
                  <button className="textAction" onClick={() => open()}>
                    <Icon name="plus" />
                    Saisir une première variable
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
          <div className="ledgerFooter">
            <p>
              {exportable
                ? "CSV de contrôle par ligne. Pour inclure les matricules et conserver chaque version, ouvrez Mon cabinet."
                : draft && rows.length
                  ? "Vérifiez chaque ligne pour activer le téléchargement."
                  : draft
                    ? "Les absences validées apparaissent automatiquement."
                    : "Les corrections se font depuis le mois de paie."}
            </p>
            {ledger.pending ? (
              <Link className="textAction" href="/dashboard/absences">
                {ledger.pending} demande{ledger.pending > 1 ? "s" : ""} en attente <Icon name="arrow" />
              </Link>
            ) : null}
          </div>
          <div className="monthActions">
            {missing ? (
              <Link className="textAction" href="/dashboard/payroll?vue=profils">
                {missing} profil{missing > 1 ? "s" : ""} de paie à compléter <Icon name="arrow" />
              </Link>
            ) : null}
            <Link href={grid + "variables"} className="textAction">
              <Icon name="table" />
              Saisie en tableau
            </Link>
            <Link href={grid + "mouvements"} className="textAction">
              Entrées et sorties
            </Link>
            <Link href={root + (draft ? "?tab=controle" : "")} className="add">
              {calculationBlocker ? "Voir les contrôles" : draft ? "Contrôler la paie" : "Voir les bulletins"}
              <Icon name="arrow" />
            </Link>
          </div>
          <div className="monthlyLinks">
            <Link href={"/dashboard/cabinet?mois="+period.year+"-"+String(period.month).padStart(2,"0")}>Préparer une version pour le cabinet</Link>
            <Link href="/dashboard/payroll?vue=profils">Profils de paie</Link>
            <Link href={`/dashboard/payroll/dsn?annee=${period.year}#mois`}>Espace DSN</Link>
            <span>Accès anticipé · Vérifiez les bulletins avant diffusion.</span>
          </div>
        </div>
      </div>
      {editor ? (
        <Panel
          title={existing ? "Modifier la variable" : "Ajouter une variable"}
          onClose={() => {
            if (!busy) {
              edit(null);
              fail("");
            }
          }}
        >
          <form
            className="studioForm variableForm"
            onSubmit={(e) => {
              e.preventDefault();
              if (!def || !person) return;
              const parsed = parseCellInput(raw, def.unit);
              if ("error" in parsed) {
                fail(parsed.error);
                return;
              }
              if (!parsed.value) {
                fail("Indiquez une valeur supérieure à zéro.");
                return;
              }
              void run({ kind: "save", employeeId: person, code, raw, existing: existing?.id });
            }}
          >
            <label>
              Salarié
              <select
                data-first
                required
                value={person}
                disabled={!!existing || busy}
                onChange={(e) => {
                  pick(e.target.value);
                  select("");
                  enter("");
                  fail("");
                }}
              >
                <option value="">Choisir un salarié</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Variable
              <select
                required
                value={code}
                disabled={!!existing || busy}
                onChange={(e) => {
                  select(e.target.value);
                  enter("");
                  fail("");
                }}
              >
                <option value="">Choisir une variable</option>
                {groups.map((g) => (
                  <optgroup key={g} label={g}>
                    {catalog
                      .filter((d) => d.group === g)
                      .map((d) => (
                        <option
                          value={d.code}
                          key={d.code}
                          disabled={
                            (employee?.partTime === true && d.code.startsWith("OVERTIME_")) ||
                            (employee?.partTime === false && d.code.startsWith("COMPLEMENTARY_"))
                          }
                        >
                          {d.label}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            </label>
            {duplicate ? (
              <p>
                Cette variable existe déjà.{" "}
                <button className="textAction" type="button" onClick={() => open(duplicate)}>
                  Voir la ligne <Icon name="right" />
                </button>
              </p>
            ) : def ? (
              <label>
                Valeur en {units[def.unit]}
                <input
                  required
                  inputMode="decimal"
                  value={raw}
                  disabled={busy}
                  onChange={(e) => enter(e.target.value)}
                />
                <small>{def.help}</small>
              </label>
            ) : null}
            {message}
            <div className="row between">
              <button
                className="textAction"
                type="button"
                disabled={busy}
                onClick={() => {
                  edit(null);
                  fail("");
                }}
              >
                Annuler
              </button>
              <button type="submit" className="add" disabled={!person || !!duplicate || !def || busy || !raw.trim()}>
                {busy ? "Enregistrement…" : "Enregistrer"}
              </button>
            </div>
          </form>
        </Panel>
      ) : null}
    </>
  );
}
