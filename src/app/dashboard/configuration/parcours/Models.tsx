"use client";
import { useState } from "react";
import { revertTaskTemplateOverride } from "../../settings/organizationActions";
import { nameKey } from "@/lib/workSites";
type Step = {
  id: string;
  label: string;
  offset: number;
  override?: { id: string; removed: boolean; label: string | null; offset: number | null };
};
const timing = (n: number) =>
  n === 0
    ? "Le jour de l’événement"
    : Math.abs(n) + " jour" + (Math.abs(n) > 1 ? "s" : "") + (n > 0 ? " après" : " avant");
export function Models({ models }: { models: { id: string; name: string; steps: Step[] }[] }) {
  const [query, search] = useState(""),
    [only, personalize] = useState(false),
    [confirm, ask] = useState(""),
    [note, show] = useState(""),
    [busy, setBusy] = useState(false);
  const rows = models.filter(
    (m) =>
      (!only || m.steps.some((s) => s.override)) &&
      nameKey([m.name, ...m.steps.map((s) => s.label + " " + (s.override?.label ?? ""))].join(" ")).includes(
        nameKey(query),
      ),
  );
  return (
    <>
      <div className="cfgRow cfgTools">
        <input
          type="search"
          aria-label="Rechercher un modèle ou une étape"
          placeholder="Modèle ou étape"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <label className="cfgCheck">
          <input type="checkbox" checked={only} onChange={(e) => personalize(e.target.checked)} />
          Modèles personnalisés
        </label>
        <small>
          {rows.length} modèle{rows.length > 1 ? "s" : ""}
        </small>
      </div>
      {note ? (
        <p role="status" className="cfgNotice">
          {note}
        </p>
      ) : null}
      {!rows.length ? (
        <p className="cfgEmpty">
          {only ? "Aucun modèle personnalisé pour cette sélection." : "Aucun modèle trouvé."}
        </p>
      ) : null}
      {rows.map((m) => {
        const custom = m.steps.filter((s) => s.override).length;
        const active = m.steps.filter((s) => !s.override?.removed).length;
        return (
          <details className="cfgModel" key={m.id}>
            <summary>
              <span>{m.name}</span>{" "}
              <small>
                {active} étape{active > 1 ? "s" : ""}
                {custom ? " · Personnalisé" : ""}
              </small>
            </summary>
            <ol>
              {m.steps.map((s) => {
                const o = s.override;
                return (
                  <li className="cfgRow" key={s.id}>
                    <div className="cfgGrow">
                      <b>{o?.removed ? <s>{s.label}</s> : o?.label || s.label}</b>
                      <small>{o?.removed ? "Retirée des prochains parcours" : timing(o?.offset ?? s.offset)}</small>
                      {o ? (
                        <small>
                          Modèle initial · {s.label} · {timing(s.offset)}
                        </small>
                      ) : null}
                    </div>
                    {o ? (
                      confirm === o.id ? (
                        <div className="cfgActions">
                          <button
                            className="cfgBtn primary"
                            disabled={busy}
                            onClick={async () => {
                              setBusy(true);
                              try {
                                await revertTaskTemplateOverride(o.id);
                                show("Étape rétablie pour les prochains parcours.");
                                ask("");
                              } catch {
                                show("Impossible de rétablir l’étape.");
                              } finally {
                                setBusy(false);
                              }
                            }}
                          >
                            Confirmer le retour au modèle
                          </button>
                          <button className="cfgBtn" disabled={busy} onClick={() => ask("")}>
                            Annuler
                          </button>
                        </div>
                      ) : (
                        <button className="cfgLink" onClick={() => ask(o.id)}>
                          Rétablir l’étape
                        </button>
                      )
                    ) : null}
                  </li>
                );
              })}
            </ol>
          </details>
        );
      })}
    </>
  );
}
