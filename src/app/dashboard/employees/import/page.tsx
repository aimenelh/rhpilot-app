"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { download } from "@/lib/cabinet/download";
import { csv } from "@/lib/cabinet/format";
import { parseCsvLine } from "@/lib/employeeCsv";
import { importEmployeesCsv, type ImportState } from "../importActions";

const columns =
  "prenom,nom,date_embauche,matricule_cabinet,civilite,poste,categorie_professionnelle,type_contrat,date_fin_contrat,heures_hebdomadaires,lundi,mardi,mercredi,jeudi,vendredi,samedi,dimanche,salaire_brut_mensuel,duree_periode_essai,unite_duree,prochaine_visite_medicale";
const example = "prenom,nom,date_embauche,matricule_cabinet\nJulie,Martin,2026-01-15,EMP-024";

export default function ImportEmployeesPage() {
  const [raw, setRaw] = useState(""),
    [state, setState] = useState<ImportState>(),
    [busy, setBusy] = useState(false);
  const preview = state?.preview;
  const done = state?.success;
  function edit(text: string) {
    setRaw(text);
    setState(undefined);
  }
  function rejectedFile() {
    if (!preview) return;
    const source = raw.split(/\r?\n/).filter((l) => l.trim().length);
    const rows = [source[0], ...preview.rejected.map((i) => source[i - 1])].map((line) => {
      const parsed = parseCsvLine(line);
      return parsed.length ? parsed : [line];
    });
    download("salaries-a-corriger.csv", csv(rows, ","));
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || done) return;
    const data = new FormData();
    data.set("csvText", raw);
    if (preview && !state?.error) data.set("revision", preview.revision);
    setBusy(true);
    try {
      const answer = await importEmployeesCsv(undefined, data);
      setState(answer?.success ? { ...answer, preview } : answer);
    } catch {
      setState({ error: "Import non confirmé. Vérifiez la liste des salariés avant de recommencer." });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="max-w-3xl space-y-5 text-ink">
      <h1 className="text-2xl font-semibold">Importer mon équipe</h1>
      <p>
        Indiquez le prénom, le nom et la date d’embauche au format AAAA-MM-JJ. Ajoutez le matricule du cabinet
        si vous le connaissez.
      </p>
      <form onSubmit={submit} className="space-y-5">
        {!done ? (
          <fieldset disabled={busy} className="min-w-0 space-y-4">
            <div className="flex flex-wrap gap-3">
              <Button
                type="button"
                variant="secondary"
                onClick={() => download("modele-salaries.csv", "\uFEFF" + columns + "\r\n")}
              >
                Modèle CSV
              </Button>
              <label className="flex min-h-11 cursor-pointer items-center rounded-lg border border-surface-border px-4 font-medium focus-within:ring-2">
                Choisir un fichier
                <input
                  type="file"
                  className="sr-only"
                  accept=".csv,text/csv"
                  onChange={async (event) => {
                    const f = event.currentTarget.files?.[0];
                    event.currentTarget.value = "";
                    if (!f) return;
                    if (f.size > 500000) {
                      setState({ error: "Le fichier dépasse 500 Ko." });
                      return;
                    }
                    setBusy(true);
                    try {
                      edit(await f.text());
                    } catch {
                      setState({ error: "Fichier illisible." });
                    } finally {
                      setBusy(false);
                    }
                  }}
                />
              </label>
            </div>
            <label className="block text-sm font-medium">
              Contenu du CSV · UTF-8, séparateur virgule
              <textarea
                value={raw}
                onChange={(e) => edit(e.target.value)}
                required
                rows={5}
                placeholder={example}
                className="mt-2 block w-full rounded-lg border border-surface-border bg-white p-3 font-mono text-base"
              />
            </label>
            <details className="text-sm leading-6 text-ink-soft">
              <summary className="cursor-pointer">Comment renseigner les colonnes facultatives ?</summary>
              <p>
                Utilisez les codes MME, M ou AUTRE pour la civilité. Les contrats acceptés sont CDI, CDD,
                APPRENTISSAGE et PROFESSIONNALISATION. Les catégories sont CADRE, AGENT_DE_MAITRISE, EMPLOYE,
                OUVRIER ou AUTRE.
              </p>
              <p>
                Indiquez les heures par jour si vous connaissez le planning, la durée de l’essai en DAYS,
                WEEKS ou MONTHS et le salaire brut mensuel uniquement si nécessaire. Aucune durée de 35 h
                n’est supposée.
              </p>
            </details>
          </fieldset>
        ) : (
          <p role="status" className="font-semibold">
            {done}
          </p>
        )}
        {state?.error ? (
          <p role="alert" className="text-accent-rose">
            {state.error}
          </p>
        ) : null}
        {preview ? (
          <section aria-live="polite" className="space-y-3 border-y border-surface-border py-5 text-sm">
            {!done ? (
              <>
                <h2 className="text-lg font-semibold">Aperçu avant import</h2>
                <p className="break-words">Colonnes reconnues · {preview.columns.join(", ") || "Aucune"}</p>
                {preview.ignored.length ? (
                  <p className="break-words">Colonnes ignorées · {preview.ignored.join(", ")}</p>
                ) : null}
                <p>
                  {preview.names.length} fiche{preview.names.length > 1 ? "s" : ""} reconnue
                  {preview.names.length > 1 ? "s" : ""}. Aucune création avant confirmation.
                </p>
                <ol
                  className="max-h-60 divide-y divide-surface-border overflow-y-auto"
                  tabIndex={0}
                  aria-label="Fiches reconnues"
                >
                  {preview.names.map((p) => (
                    <li
                      className="flex flex-wrap justify-between gap-2 py-2 [overflow-wrap:anywhere]"
                      key={p.line}
                    >
                      <b>
                        {p.line} · {p.name}
                      </b>
                      <span>
                        {p.hire} · {p.reference || "Sans matricule"}
                      </span>
                    </li>
                  ))}
                </ol>
              </>
            ) : null}
            {preview.issues.length ? (
              <div className="space-y-2">
                <h3 className="font-semibold">Lignes à vérifier</h3>
                <ul className="max-h-60 space-y-2 overflow-y-auto [overflow-wrap:anywhere]" tabIndex={0}>
                  {preview.issues.map((v, i) => (
                    <li key={i}>
                      Ligne {v.line} · {v.message}
                    </li>
                  ))}
                </ul>
                {preview.rejected.length ? (
                  <>
                    <p>
                      {preview.rejected.length === 1
                        ? "La ligne écartée figure"
                        : "Les " + preview.rejected.length + " lignes écartées figurent"}{" "}
                      dans un fichier séparé. Après import des fiches valides, corrigez puis réimportez
                      uniquement les lignes écartées.
                    </p>
                    <Button type="button" variant="secondary" onClick={rejectedFile}>
                      Télécharger les lignes écartées
                    </Button>
                  </>
                ) : null}
              </div>
            ) : null}
          </section>
        ) : null}
        <div className="flex flex-wrap items-center gap-4">
          {done ? (
            <>
              <Link className="font-semibold underline" href="/dashboard/cabinet?vue=soldes">
                Vérifier les matricules et les soldes
              </Link>
              <Button type="button" variant="secondary" onClick={() => edit("")}>
                Nouvel import
              </Button>
            </>
          ) : (
            <Button type="submit" disabled={!raw.trim() || busy}>
              {busy
                ? "Vérification…"
                : preview && !state?.error
                  ? preview.names.length === 1
                    ? "Importer la fiche valide"
                    : "Importer les " + preview.names.length + " fiches valides"
                  : "Vérifier le fichier"}
            </Button>
          )}
          <Link href="/dashboard/employees" className="inline-flex min-h-11 items-center underline">
            Voir les salariés
          </Link>
        </div>
      </form>
    </div>
  );
}
