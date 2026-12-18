"use client";
import { useState, useRef } from "react";
import Link from "next/link";
import { Face, Icon, dateText } from "@/components/atelier/Studio";
import { Panel } from "@/components/atelier/Panel";
import { locationOn, nameKey, siteLabel, NO_SITE } from "@/lib/workSites";
import { changeSites } from "./actions";
import type { SiteCommand, SiteView, SiteRecord, StaffItem } from "./data";

type Dialog =
  | { kind: "edit"; site?: SiteRecord }
  | { kind: "move"; members: StaffItem[] }
  | { kind: "status"; site: SiteRecord }
  | { kind: "cancel"; p: StaffItem; date: string };
const date = (d: string) => dateText(d, { day: "numeric", month: "short", year: "numeric" });
const count = (n: number) => n + " salarié" + (n > 1 ? "s" : "");
const keyOf = ({ id, stamp }: StaffItem) => ({ id, stamp });

export function Sites({ sites, staff, today, person }: SiteView & { person?: string }) {
  const initial = staff.find((p) => p.id === person);
  const [view, setView] = useState(initial ? "people" : "sites");
  const [dialog, open] = useState<Dialog | null>(initial ? { kind: "move", members: [initial] } : null);
  const [destination, setDestination] = useState("");
  const [filter, choose] = useState(""),
    [q, search] = useState(""),
    [selected, select] = useState<string[]>([]);
  const [notice, show] = useState(""),
    [error, warn] = useState(""),
    [busy, wait] = useState(false),
    lock = useRef(false);
  const [from, setFrom] = useState(() => (initial && initial.from > today ? initial.from : today));
  const active = sites.filter((s) => !s.archived),
    archived = sites.filter((s) => s.archived);
  const current = (p: StaffItem) => locationOn(p.moves, today);
  const title = (id: string | null) => siteLabel(sites, id ?? NO_SITE);
  const without = staff.filter((p) => current(p) === NO_SITE).length;
  const visible = staff.filter(
    (p) => (!filter || current(p) === filter) && nameKey(p.name + " " + (p.position ?? "")).includes(nameKey(q)),
  );
  const picked = staff.filter((p) => selected.includes(p.id));
  const upcoming = staff
    .flatMap((p) => p.moves.filter((m) => m.from > today).map((m) => ({ p, m })))
    .sort((a, b) => a.m.from.localeCompare(b.m.from));
  function nav(tab: string, site = "", to = "") {
    setDestination(to);
    setView(tab);
    choose(site);
    select([]);
    search("");
    show("");
  }
  function edit(next: Dialog | null) {
    if (lock.current) return;
    warn("");
    show("");
    if (next?.kind === "move") setFrom(next.members.reduce((d, p) => (p.from > d ? p.from : d), today));
    open(next);
  }
  async function save(cmd: SiteCommand) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    warn("");
    try {
      const result = await changeSites(cmd);
      if (result.error) {
        warn(result.error);
        return;
      }
      open(null);
      select([]);
      setDestination("");
      show(result.success ?? "");
      if (cmd.op === "save") setView("sites");
      if (cmd.op === "assign" && cmd.date > today) setView("future");
    } catch {
      warn("Vérifiez votre connexion, puis actualisez la page.");
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  const buttons = (label: string) => (
    <div className="cfgActions">
      <button type="submit" className="cfgBtn primary" disabled={busy}>
        {busy ? "Enregistrement…" : label}
      </button>
      <button type="button" className="cfgBtn" disabled={busy} onClick={() => edit(null)}>
        Annuler
      </button>
    </div>
  );
  function siteRow(s: SiteRecord) {
    const n = staff.filter((p) => current(p) === s.id).length;
    const address = [s.address, [s.postcode, s.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");
    return (
      <div key={s.id} className="cfgRow">
        <div className="cfgGrow">
          <h3>{s.name}</h3>
          {address ? <p>{address}</p> : null}
          {s.siret ? <small>SIRET {s.siret}</small> : null}
        </div>
        {!s.archived ? (
          <>
            {n ? (
              <button className="cfgLink" onClick={() => nav("people", s.id)}>
                {count(n)} <Icon name="right" />
              </button>
            ) : staff.length ? (
              <button className="cfgLink" onClick={() => nav("people", "", s.id)}>
                Rattacher des salariés <Icon name="right" />
              </button>
            ) : (
              <Link className="cfgLink" href="/dashboard/employees/new">
                Ajouter un salarié <Icon name="right" />
              </Link>
            )}
            <Link className="cfgBtn" href={"/dashboard/calendar/presences?site=" + s.id}>
              <Icon name="calendar" /> Planning
            </Link>
            <button className="cfgBtn" onClick={() => edit({ kind: "edit", site: s })}>
              Modifier
            </button>
          </>
        ) : null}
        <button className="cfgLink" onClick={() => edit({ kind: "status", site: s })}>
          {s.archived ? "Restaurer" : "Archiver"}
        </button>
      </div>
    );
  }
  const target = dialog?.kind === "edit" ? dialog.site : undefined;
  const all = visible.length > 0 && visible.every((p) => selected.includes(p.id));
  return (
    <>
      <div className="officeTitle">
        <h2>Mes sites</h2>
        <button className="cfgBtn primary" onClick={() => edit({ kind: "edit" })}>
          <Icon name="plus" />
          Ajouter un site
        </button>
      </div>
      <p className="cfgLead">
        Regroupez les salariés par lieu de travail pour consulter le planning de chaque site. La paie et les
        déclarations restent communes à l’entreprise.
      </p>
      <nav className="cfgTabs" aria-label="Gestion des sites">
        {[
          ["sites", "Sites", active.length],
          ["people", "Salariés", staff.length],
          ["future", "À venir", upcoming.length],
        ].map(([key, label, total]) => (
          <button key={key} aria-pressed={view === key} onClick={() => nav(String(key))}>
            {label} · {total}
          </button>
        ))}
      </nav>
      {notice ? (
        <p role="status" className="cfgNotice">
          {notice}
        </p>
      ) : null}
      {view === "sites" ? (
        <>
          {!active.length ? (
            <div className="cfgEmpty">
              <Icon name="home" />
              <h3>Où travaille votre équipe ?</h3>
              <p>
                Commencez par un nom, par exemple « Montpellier Centre ». Vous pourrez ensuite rattacher plusieurs
                salariés en une fois.
              </p>
              <button className="cfgLink" onClick={() => edit({ kind: "edit" })}>
                Créer le premier site <Icon name="arrow" />
              </button>
            </div>
          ) : null}
          {active.length && without ? (
            <button className="cfgLink cfgNudge" onClick={() => nav("people", NO_SITE)}>
              {count(without)} sans site · Choisir les rattachements <Icon name="arrow" />
            </button>
          ) : null}
          {active.map(siteRow)}
          {archived.length ? (
            <details>
              <summary>Sites archivés ({archived.length})</summary>
              {archived.map(siteRow)}
            </details>
          ) : null}
        </>
      ) : view === "people" ? (
        <>
          {destination && active.some((s) => s.id === destination) ? (
            <p role="status" className="cfgNotice">
              Choisissez les salariés à rattacher au site « {title(destination)} ».
            </p>
          ) : null}
          <div className="cfgRow cfgTools">
            <input
              type="search"
              aria-label="Rechercher un salarié"
              placeholder="Nom ou poste"
              value={q}
              onChange={(e) => {
                search(e.target.value);
                select([]);
              }}
            />
            <select
              aria-label="Site actuel"
              value={filter}
              onChange={(e) => {
                choose(e.target.value);
                select([]);
              }}
            >
              <option value="">Tous les sites</option>
              <option value={NO_SITE}>Sans site</option>
              {active.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          {visible.length ? (
            <div className="cfgRow cfgBulk">
              <label className="cfgCheck cfgGrow">
                <input type="checkbox" checked={all} onChange={() => select(all ? [] : visible.map((p) => p.id))} />
                Tout sélectionner ({visible.length})
              </label>
              {picked.length ? (
                <button className="cfgBtn primary" onClick={() => edit({ kind: "move", members: picked })}>
                  Rattacher ({picked.length})
                </button>
              ) : null}
            </div>
          ) : (
            <p className="cfgEmpty">
              {staff.length ? "Aucun salarié pour cette sélection." : "Aucun salarié enregistré."}
            </p>
          )}
          {visible.map((p) => (
            <div key={p.id} className="cfgRow">
              <label className="cfgCheck cfgGrow">
                <input
                  type="checkbox"
                  checked={selected.includes(p.id)}
                  onChange={() =>
                    select(selected.includes(p.id) ? selected.filter((id) => p.id !== id) : [...selected, p.id])
                  }
                />
                <Face id={p.id} size={38} />
                <span>
                  <b>{p.name}</b>
                  <small>{p.position}</small>
                </span>
              </label>
              <span>{title(current(p))}</span>
              <button className="cfgLink" onClick={() => edit({ kind: "move", members: [p] })}>
                {current(p) === NO_SITE ? "Rattacher" : "Changer de site"}
              </button>
            </div>
          ))}
        </>
      ) : (
        <>
          {!upcoming.length ? (
            <p className="cfgEmpty">
              Aucun changement prévu. Dans Salariés, choisissez une date à venir pour programmer un transfert.
            </p>
          ) : null}
          {upcoming.map(({ p, m }) => (
            <div className="cfgRow" key={p.id + m.from}>
              <div className="cfgGrow">
                <b>{p.name}</b>
                <p>
                  {title(m.siteId)} · {date(m.from)}
                </p>
              </div>
              <button className="cfgLink" onClick={() => edit({ kind: "cancel", p, date: m.from })}>
                Annuler ce changement
              </button>
            </div>
          ))}
        </>
      )}
      {dialog ? (
        <Panel
          title={
            dialog.kind === "edit"
              ? target
                ? "Modifier le site"
                : "Ajouter un site"
              : dialog.kind === "move"
                ? "Rattachement au site"
                : dialog.kind === "cancel"
                  ? "Annuler le changement"
                  : dialog.site.archived
                    ? "Restaurer le site"
                    : "Archiver le site"
          }
          onClose={() => edit(null)}
        >
          <form
            className="cfgForm"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const val = (k: string) => String(f.get(k) ?? "");
              if (dialog.kind === "edit")
                void save({
                  op: "save",
                  name: val("name"),
                  address: val("address"),
                  postcode: val("postcode"),
                  city: val("city"),
                  siret: val("siret"),
                  id: target?.id,
                  revision: target?.revision,
                });
              if (dialog.kind === "move")
                void save({
                  op: "assign",
                  date: from,
                  siteId: val("site") === NO_SITE ? null : val("site"),
                  people: dialog.members.map(keyOf),
                });
              if (dialog.kind === "status")
                void save({
                  op: dialog.site.archived ? "restore" : "archive",
                  id: dialog.site.id,
                  revision: dialog.site.revision,
                });
              if (dialog.kind === "cancel")
                void save({ op: "cancel", date: dialog.date, siteId: null, people: [keyOf(dialog.p)] });
            }}
          >
            {dialog.kind === "edit" ? (
              <>
                <label>
                  Nom du site
                  <input
                    data-first
                    name="name"
                    required
                    maxLength={100}
                    defaultValue={target?.name}
                    placeholder="Montpellier Centre"
                  />
                </label>
                <label>
                  Adresse (facultatif)
                  <input name="address" maxLength={180} defaultValue={target?.address ?? ""} />
                </label>
                <div className="cfgPair">
                  <label>
                    Code postal
                    <input
                      name="postcode"
                      inputMode="numeric"
                      pattern="[0-9]{5}"
                      maxLength={5}
                      defaultValue={target?.postcode ?? ""}
                    />
                  </label>
                  <label>
                    Ville
                    <input name="city" maxLength={90} defaultValue={target?.city ?? ""} />
                  </label>
                </div>
                <label>
                  SIRET du site (facultatif)
                  <input name="siret" inputMode="numeric" maxLength={20} defaultValue={target?.siret ?? ""} />
                </label>
                <p>Le SIRET sert de repère. Il ne modifie pas les données des bulletins.</p>
              </>
            ) : dialog.kind === "move" ? (
              <>
                <b>{dialog.members.length === 1 ? dialog.members[0].name : count(dialog.members.length)}</b>
                {dialog.members.length === 1 ? (
                  <p>Site actuel · {title(current(dialog.members[0]))}</p>
                ) : (
                  <details>
                    <summary>Voir la sélection</summary>
                    {dialog.members.map((p) => (
                      <p key={p.id}>
                        {p.name} · {title(current(p))}
                      </p>
                    ))}
                  </details>
                )}
                <label>
                  Nouveau rattachement
                  <select
                    data-first
                    required
                    name="site"
                    defaultValue={active.some((s) => s.id === destination) ? destination : ""}
                  >
                    <option value="" disabled>
                      Choisir un site
                    </option>
                    {active.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                    <option value={NO_SITE}>Sans site</option>
                  </select>
                </label>
                {!active.length ? (
                  <button className="cfgLink" type="button" onClick={() => edit({ kind: "edit" })}>
                    Créer un site
                  </button>
                ) : null}
                <label>
                  À partir du
                  <input
                    required
                    type="date"
                    value={from}
                    min={dialog.members.reduce((d, p) => (p.from > d ? p.from : d), "1900-01-01")}
                    max="2199-12-31"
                    onChange={(e) => setFrom(e.target.value)}
                  />
                </label>
                <p>Le planning suivra ce choix jusqu’au prochain changement prévu.</p>
                {dialog.members.some((p) => p.moves.some((m) => m.from === from)) ? (
                  <p className="cfgWarn">Un rattachement existe déjà à cette date. Il sera remplacé.</p>
                ) : null}
                {dialog.members.length === 1 && dialog.members[0].moves.length ? (
                  <details>
                    <summary>Historique et changements prévus</summary>
                    {dialog.members[0].moves.map((m) => (
                      <p key={m.from}>
                        {date(m.from)} · {title(m.siteId)}
                      </p>
                    ))}
                  </details>
                ) : null}
              </>
            ) : dialog.kind === "status" ? (
              <p>
                {dialog.site.archived ? "Rendre de nouveau disponible" : "Archiver"} <b>{dialog.site.name}</b> ?
                L’historique des rattachements sera conservé.
              </p>
            ) : (
              <p>
                Annuler le changement de {dialog.p.name} prévu le {date(dialog.date)} ? Le rattachement précédent
                restera en vigueur.
              </p>
            )}
            {error ? (
              <p role="alert" className="cfgWarn">
                {error}
              </p>
            ) : null}
            {buttons(
              dialog.kind === "edit"
                ? target
                  ? "Enregistrer"
                  : "Créer le site"
                : dialog.kind === "move"
                  ? from > today
                    ? "Programmer"
                    : "Enregistrer"
                  : dialog.kind === "cancel"
                    ? "Confirmer l’annulation"
                    : dialog.site.archived
                      ? "Restaurer"
                      : "Archiver",
            )}
          </form>
        </Panel>
      ) : null}
    </>
  );
}
