"use client";
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { siteLabel, filterSite, type LocationOption } from "@/lib/workSites";
import { SiteFilter } from "./SiteFilter";
import { Face, Icon, theme } from "./Studio";
type Entry = {
  id: string;
  name: string;
  job: string;
  manager: string;
  siteId?: string;
  contract: string;
  date: string;
  track: string;
  tint: string;
  menu?: ReactNode;
};
const match = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
export function Directory({
  rows,
  sites = [],
  initialSite,
  archived = false,
  portal = false,
  query = "",
  children,
}: {
  rows: Entry[];
  sites?: LocationOption[];
  initialSite?: string;
  archived?: boolean;
  portal?: boolean;
  query?: string;
  children?: ReactNode;
}) {
  const [filter, set] = useState(query);
  const [site, pick] = useState(() => filterSite(initialSite, sites));
  const label = (r: Entry) => (sites.length && r.siteId ? siteLabel(sites, r.siteId) : "");
  const list = rows.filter(
    (r) =>
      (!site || r.siteId === site) &&
      match([r.name, r.job, r.manager, r.contract, r.track, label(r)].join(" ")).includes(match(filter.trim())),
  );
  return (
    <div className="allPeople">
      <div className="directoryTools row between">
        <label className="inSearch">
          <Icon name="search" />
          <input
            type="search"
            value={filter}
            onChange={(e) => set(e.target.value)}
            placeholder="Nom, poste, responsable…"
            id="personFilter"
            aria-label="Rechercher dans les salariés"
          />
        </label>
        {sites.length ? <SiteFilter options={sites} value={site} onChange={pick} /> : null}
        <span id="personCount" aria-live="polite">
          {list.length} salarié{list.length > 1 ? "s" : ""}
        </span>
        {children}
      </div>
      <div className="personLines">
        <div className="directoryHeader">
          <span>Salarié</span>
          <span>Responsable</span>
          <span>Contrat</span>
          <span>{archived ? "Archivé le" : "Entrée"}</span>
          <span>{portal ? "Accès" : "Parcours"}</span>
          <span />
        </div>
        {list.map((r) => {
          const info = (
            <>
              <span className="employeeFace">
                <Face id={r.id} size={51} />
                <span>
                  <b>{r.name}</b>
                  <small title={[r.job, label(r)].filter(Boolean).join(" · ")}>
                    {r.job}
                    {label(r) ? " · " + label(r) : ""}
                  </small>
                </span>
              </span>
              <span>{r.manager}</span>
              <span>{r.contract}</span>
              <span>{r.date}</span>
              <span className="tracking">{r.track}</span>
              {!r.menu ? <Icon name="right" /> : null}
            </>
          );
          const style = "directoryLine " + theme(r.tint);
          return (
            <div className="studioEntry" key={r.id}>
              {archived ? (
                <div className={style}>{info}</div>
              ) : (
                <Link
                  prefetch={false}
                  href={"/dashboard/employees/" + r.id + (portal ? "?onglet=espace" : "")}
                  className={style}
                >
                  {info}
                </Link>
              )}
              {r.menu ? <div className={archived ? "archivedOps" : "entryMenu"}>{r.menu}</div> : null}
            </div>
          );
        })}
        {!list.length ? (
          <p id="noMatch">
            {filter || site
              ? "Aucun salarié ne correspond à la recherche."
              : archived
                ? "Aucun salarié archivé."
                : "Aucun salarié enregistré."}
          </p>
        ) : null}
      </div>
    </div>
  );
}
