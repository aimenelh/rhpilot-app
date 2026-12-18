"use client";
import { useState } from "react";
import { createReminderRule, deleteReminderRule } from "../../settings/organizationActions";
type Rule = { id: string; daysBeforeDue: number; notifyAssignee: boolean; notifyManager: boolean };
function when(n: number) {
  return n === 0 ? "Le jour de l’échéance" : n === 1 ? "La veille" : n + " jours avant l’échéance";
}
function who(a: boolean, b: boolean) {
  return a && b
    ? "la personne chargée de la tâche et le responsable du salarié"
    : a
      ? "la personne chargée de la tâche"
      : "le responsable du salarié";
}
export function Reminders({ reminders }: { reminders: Rule[] }) {
  const [days, choose] = useState("7"),
    [assigned, assignee] = useState(true),
    [manager, notify] = useState(false);
  const [confirm, ask] = useState(""),
    [note, set] = useState(""),
    [error, warn] = useState(""),
    [pending, wait] = useState(false);
  const n = Number(days);
  const valid = days !== "" && Number.isInteger(n) && n >= 0 && n <= 90;
  const exists = valid && reminders.some((r) => r.daysBeforeDue === n);
  async function submit(data: FormData | string) {
    if (pending) return;
    wait(true);
    warn("");
    set("");
    try {
      if (typeof data === "string") {
        await deleteReminderRule(data);
        ask("");
        set("Rappel supprimé.");
      } else {
        await createReminderRule(data);
        set("Rappel ajouté.");
      }
    } catch {
      warn("Impossible d’enregistrer le rappel. Actualisez la page pour vérifier les rappels existants.");
    } finally {
      wait(false);
    }
  }
  return (
    <div className="cfgColumns reminders">
      <section className="cfgGroup">
        <h3>Rappels actifs · {reminders.length}</h3>
        {note ? (
          <p className="cfgNotice" role="status">
            {note}
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="cfgWarn">
            {error}
          </p>
        ) : null}
        {!reminders.length ? <p className="cfgEmpty">Aucun rappel programmé pour l’équipe.</p> : null}
        {reminders.map((r) => (
          <div key={r.id} className="cfgRow">
            <div className="cfgGrow">
              <b>{when(r.daysBeforeDue)}</b>
              <p>Prévenir {who(r.notifyAssignee, r.notifyManager)}.</p>
            </div>
            {confirm === r.id ? (
              <div className="cfgActions">
                <button disabled={pending} className="cfgBtn" onClick={() => submit(r.id)}>
                  Confirmer la suppression
                </button>
                <button className="cfgLink" onClick={() => ask("")}>
                  Annuler
                </button>
              </div>
            ) : (
              <button className="cfgLink" onClick={() => ask(r.id)}>
                Supprimer
              </button>
            )}
          </div>
        ))}
      </section>
      <section className="cfgGroup">
        <h3>Nouveau rappel</h3>
        <form
          className="cfgForm"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid && !exists && (assigned || manager)) void submit(new FormData(e.currentTarget));
          }}
        >
          <label>
            Combien de jours avant l’échéance ?
            <input
              name="daysBeforeDue"
              inputMode="numeric"
              type="number"
              min={0}
              max={90}
              required
              value={days}
              onChange={(e) => choose(e.target.value)}
            />
          </label>
          <div className="cfgActions">
            {[0, 1, 3, 7, 14].map((v) => (
              <button
                type="button"
                className="cfgBtn"
                key={v}
                onClick={() => choose(String(v))}
                aria-pressed={valid && n === v}
              >
                {v ? v + " j" : "Jour J"}
              </button>
            ))}
          </div>
          <fieldset>
            <legend>Qui prévenir ?</legend>
            <label className="cfgCheck">
              <input
                type="checkbox"
                name="notifyAssignee"
                checked={assigned}
                onChange={(e) => assignee(e.target.checked)}
              />
              La personne chargée de la tâche
            </label>
            <label className="cfgCheck">
              <input
                type="checkbox"
                name="notifyManager"
                checked={manager}
                onChange={(e) => notify(e.target.checked)}
              />
              Le responsable du salarié
            </label>
          </fieldset>
          <p className="cfgPreview" aria-live="polite">
            {!valid
              ? "Choisissez un délai de 0 à 90 jours."
              : exists
                ? "Un rappel existe déjà à cette date."
                : !assigned && !manager
                  ? "Choisissez au moins un destinataire."
                  : when(n) + ", prévenir " + who(assigned, manager) + "."}
          </p>
          <div>
            <button disabled={pending || exists || !valid || (!assigned && !manager)} className="cfgBtn primary">
              Ajouter le rappel
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
