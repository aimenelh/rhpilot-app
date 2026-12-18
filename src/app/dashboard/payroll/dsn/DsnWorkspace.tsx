"use client";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { Icon, Face } from "@/components/atelier/Studio";

const views = [
  ["entreprise", "Entreprise"],
  ["salaries", "Salariés"],
  ["mois", "Mois clôturés"],
  ["signalements", "Signalements"],
  ["historique", "Historique"],
] as const;
type View = (typeof views)[number][0];

export function DsnWorkspace({
  sections,
  missing,
  total,
  organizationReady,
  months,
  monthReady,
  demo,
  year,
  norm,
}: {
  year: number;
  norm: string;
  sections: Record<View, ReactNode>;
  missing: number;
  total: number;
  organizationReady: boolean;
  months: number;
  monthReady: boolean;
  demo: boolean;
}) {
  const start: View = !organizationReady ? "entreprise" : missing || !total ? "salaries" : "mois";
  const [tab, go] = useState<View>(start);
  useEffect(() => {
    function update() {
      const hash = location.hash.slice(1);
      const found = views.find(([key]) => key === hash);
      go(found?.[0] ?? (hash === "depot" ? "mois" : start));
      if (hash === "depot")
        requestAnimationFrame(() => {
          const el = document.querySelector<HTMLDetailsElement>("#depot");
          if (el) {
            el.open = true;
            el.scrollIntoView({ block: "start" });
          }
        });
    }
    update();
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, [start]);
  return (
    <div id="board">
      <div className="office dsnOffice">
        <div className="officeTitle">
          <h2>
            DSN {tab === "signalements" ? <em>des arrêts</em> : tab === "historique" ? <em>archivées</em> : <em>{year}</em>}
          </h2>
          <span className="dsnTest">
            <Icon name="file" />
            Mode essai{tab !== "signalements" && tab !== "historique" ? " · " + norm : ""}
          </span>
        </div>
        <div className="dsnNotice">
          {demo ? (
            <p>
              <b>Entreprise de démonstration.</b> Ces fichiers contiennent des données fictives. Ne les déposez pas sur
              net-entreprises.
            </p>
          ) : (
            <p>RH Pilot prépare un fichier d’essai. Continuez à transmettre la DSN réelle avec votre outil habituel.</p>
          )}
        </div>
        <nav className="dsnSteps" aria-label="Préparation de la DSN">
          {(["entreprise", "salaries", "mois"] as const).map((id, i) => {
            const done = [organizationReady, total > 0 && !missing, monthReady][i];
            return (
              <a
                key={id}
                href={"#" + id}
                className={done ? "filled" : ""}
                aria-current={tab === id ? "step" : undefined}
                aria-controls={id}
              >
                <i>{done ? <Icon name="check" /> : i + 1}</i>
                <span>
                  <b>{["Entreprise", "Profils salariés", "Mois de paie"][i]}</b>
                  <small>
                    {
                      [
                        organizationReady ? "Renseignée" : "À compléter",
                        total ? total - missing + " sur " + total + (total - missing > 1 ? " enregistrés" : " enregistré") : "Aucun salarié",
                        months ? months + " clôturé" + (months === 1 ? "" : "s") : "Aucun mois clôturé",
                      ][i]
                    }
                  </small>
                </span>
              </a>
            );
          })}
        </nav>
        <nav className="dsnTabs dsnExtras" aria-label="Dossiers DSN">
          {views.slice(3).map(([key, label]) => (
            <a href={"#" + key} key={key} aria-current={tab === key ? "page" : undefined}>
              <Icon name={key === "historique" ? "history" : "calendar"} />
              {label}
            </a>
          ))}
        </nav>
        {views.map(([key, label]) => (
          <section hidden={tab !== key} key={key} id={key} className="dsnPage" tabIndex={-1} aria-label={label}>
            {sections[key]}
          </section>
        ))}
      </div>
    </div>
  );
}
type Person = { id: string; name: string; position: string; configured: boolean };
export function DsnPeople({ people, year }: { people: Person[]; year: number }) {
  const [query, filter] = useState("");
  const [pending, toggle] = useState(false);
  const match = (s: string) =>
    s
      .toLocaleLowerCase("fr-FR")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  const rows = people.filter(
    (p) => (!pending || !p.configured) && match(p.name + " " + p.position).includes(match(query.trim())),
  );
  if (!people.length)
    return (
      <Link className="textAction" href="/dashboard/employees/new">
        Ajouter un premier salarié <Icon name="arrow" />
      </Link>
    );
  return (
    <>
      <div className="dsnFilters">
        <label>
          <Icon name="search" />
          <input
            type="search"
            value={query}
            placeholder="Rechercher un salarié"
            aria-label="Rechercher un salarié"
            onChange={(e) => filter(e.target.value)}
          />
        </label>
        <button aria-pressed={pending} onClick={() => toggle(!pending)}>
          <Icon name={pending ? "check" : "sliders"} />
          Profils à créer · {people.filter((p) => !p.configured).length}
        </button>
      </div>
      {rows.map((p) => (
        <Link className="dsnLine" key={p.id} href={`/dashboard/payroll/dsn/employees/${p.id}?annee=${year}`}>
          <Face size={40} id={p.id} />
          <span>
            <b>{p.name}</b>
            <small>{p.position}</small>
          </span>
          <strong className={p.configured ? "ok" : ""}>
            {p.configured ? "Vérifier" : "Créer le profil"} <Icon name="right" />
          </strong>
        </Link>
      ))}
      {!rows.length ? (
        <p role="status" className="quiet">
          {query ? "Aucun salarié pour cette recherche." : "Tous les profils sont enregistrés."}
        </p>
      ) : null}
    </>
  );
}
