// Site RH Pilot. Rendering the public pages on the server and mounting the fictitious
// company in the browser use the same markup. No database or authenticated actions here.
export function pilotExperience(host, section, template = "") {
  const life = host && new AbortController();
  const disposables = [];
  const originalTitle = host ? document.title : "";
  const listen = (target, type, fn, opts = {}) => {
    if (!host || !target) return;
    const options = typeof opts === "boolean" ? { capture: opts } : opts;
    target.addEventListener(type, fn, { ...options, signal: options.signal || life.signal });
  };
  const win = host && window,
    doc = host && document;
  const observe = (node, fn) => {
    const r = new ResizeObserver(fn);
    r.observe(node);
    disposables.push(() => r.disconnect());
  };
  const rafs = new Set();
  const frameNext = (fn) => {
    const id = window.requestAnimationFrame((t) => {
      rafs.delete(id);
      if (!life.signal.aborted) fn(t);
    });
    rafs.add(id);
    return id;
  };

  // icons.js
  const icons = {
    down: "M6 9l6 6 6-6",
    left: "M15 5l-7 7 7 7",
    right: "M9 5l7 7-7 7",
    plus: "M12 5v14M5 12h14",
    cross: "M5 5l14 14M5 19 19 5",
    check: "M4 12l5 5L20 6",
    menu: "M3 6h18M3 12h18M3 18h18",
    route:
      "M8 5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM8 5h8.5a3.5 3.5 0 0 1 0 7h-9a3.5 3.5 0 0 0 0 7H16M21 19a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z",
    users: "M14 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM2 21v-1a6 5 0 0 1 6-5h3a6 5 0 0 1 6 5v1M17 4q6 4 0 8M19 15q3 1 3 6",
    playCircle: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM10 8l6 4-6 4Z",
    play: "M7 4l12 8-12 8Z",
    pause: "M8 5v14M16 5v14",
    search: "M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5",
    overview: "M3 4a1 1 0 0 1 1-1h5a1 1 0 0 1 1 1v5H3ZM14 3h7v10h-7ZM3 13h7v8H3ZM14 17h7v4h-7Z",
    home: "M3 10l9-7 9 7v10a1 1 0 0 1-1 1h-6v-8h-4v8H4a1 1 0 0 1-1-1Z",
    calendar:
      "M6 5h12a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3ZM8 3v4M16 3v4M3 10h18M8 15h.1M12 15h.1M16 15h.1",
    sun: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 1v2.5M12 20.5V23M1 12h2.5M20.5 12H23M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2",
    phone: "M8 2h8q3 0 3 3v14q0 3-3 3H8q-3 0-3-3V5q0-3 3-3ZM10 18h4",
    reset: "M4 4v6h6M4 10a8.5 8.5 0 1 1 1 7",
    expand: "M9 3H3v6M15 3h6v6M21 15v6h-6M3 15v6h6",
    collapse: "M3 9h6V3M21 9h-6V3M15 21v-6h6M9 21v-6H3",
    timeline: "M4 5h8v3H4ZM9 11h11v3H9ZM6 17h8v3H6Z",
    table: "M5 3.5h14q2 0 2 2v13q0 2-2 2H5q-2 0-2-2v-13q0-2 2-2ZM3 9h18M10 9v11M3 15h18",
    list: "M4 6h.1M4 12h.1M4 18h.1M9 6h12M9 12h12M9 18h12",
    sliders:
      "M3 6h5M13 6h8M3 17h10M18 17h3M13 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z",
    file: "M6 2h8l5 5v13q0 2-2 2H6q-2 0-2-2V4q0-2 2-2ZM13 2v6h6M8 13h7M8 17h5",
    clock: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3 2",
    flag: "M5 22V4q3-3 8-1t7-1v11q-3 3-8 1t-7 1",
    chat: "M20 6v8a3 3 0 0 1-3 3H9l-5 4V6a3 3 0 0 1 3-3h10q3 0 3 3ZM8 8h8M8 12h5",
    computer: "M4 16V5q0-1 1-1h14q1 0 1 1v11M2 16h20v2q0 2-2 2H4q-2 0-2-2Z",
    heart: "M2 12h5l2-4 4 9 2-5h7M4 9q0-5 4-5 2 0 4 2 2-2 4-2 4 0 4 5M6 15l6 6 6-6",
    key: "M21 8a5 5 0 0 1-7 4.6L6 21H3v-4l8-8A5 5 0 1 1 21 8zM17.5 6.5h.2",
    drag: "M9 5v.1M15 5v.1M9 12v.1M15 12v.1M9 19v.1M15 19v.1",
    pen: "M3 21l5-1 13-13-4-4L4 16ZM14 6l4 4",
    book: "M2 4q6-2 10 1 4-3 10-1v15q-6-2-10 1-4-3-10-1ZM12 5v15",
    mail: "M5 4H19q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2ZM3 6l9 7 9-7",
    undo: "M9 4 3 10l6 6M4 10h10q7 0 7 7v2",
    battery: "M3 7h15v10H3ZM21 10v4M6 10h9v4H6Z",
    info: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 11v5m0-9v.15",
    tick: "M4 12l5 5 11-11",
    playSolid: "M7 4l12 8-12 8Z",
    bell: "M9 20q3 4 6 0M3 17q2-3 2-8a7 7 0 0 1 14 0q0 5 2 8Z",
  };
  function icon(name, extra = "") {
    return `<svg class="ico ${extra}" aria-hidden="true" viewBox="0 0 24 24" fill="${name === "playSolid" ? "currentColor" : "none"}" stroke="currentColor" stroke-width="${name === "drag" ? 3.15 : 1.75}" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`;
  }
  if (host) host.querySelectorAll("[data-icon]").forEach((n) => (n.outerHTML = icon(n.dataset.icon)));

  // seven/work.js

  const $ = (sel) => host?.querySelector(sel);
  const $$ = (sel) => Array.from(host.querySelectorAll(sel));
  const motionOK = () => !matchMedia("(prefers-reduced-motion: reduce)").matches;
  const small = () => matchMedia("(max-width:740px)").matches;
  const narrow = () => matchMedia("(max-width:1060px)").matches;
  const esc = (text) =>
    String(text).replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );
  const DAYS = [1, 2, 3, 4, 7, 8, 9, 10, 11, 14, 15, 16, 17, 18, 21, 22, 23, 24, 28, 29, 30, 31];
  const NOW = 15,
    HOME = 9;
  const dayName = (d) => ["Dim.", "Lun.", "Mar.", "Mer.", "Jeu.", "Ven.", "Sam."][new Date(2026, 11, d).getDay()];
  const shift = (day, places) => DAYS[DAYS.indexOf(day) + places];
  const pretty = (d) => dayName(d).toLowerCase() + " " + d + " déc.";
  const short = (d) => d + " déc.";
  const ROSTER = [
    ["Léa Martin", "lunettes-explique", 2.08, 49, 1, "#ffded3"],
    ["Karim Benali", "chemise-pois", 1.88, 51, 0, "#e1ddfa"],
    ["Julie Dubois", "marche-telephone", 1.68, 60, 1, "#c7e9dd"],
    ["Hugo Garcia", "casquette-bras-croises", 1.88, 62, 1, "#d7e8fc"],
    ["Inès Morel", "arrive-marche", 1.44, 60, 10, "#ffe6b4"],
    ["Claire Laurent", "carre-explique", 1.99, 48, 1, "#ffd9c8"],
    ["Thomas Petit", "chapeau-explique", 1.95, 46, 2, "#d1e6fa"],
    ["Ana Lopes", "chignon-pointe", 1.81, 39, 1, "#f3dffe"],
  ];
  const agents = ROSTER.splice(5),
    owners = [5000, 5001, 5002];
  const staffItem = (i) => (+i >= 5000 ? agents[+i - 5000] : ROSTER[+i]);
  function portrait(i, size = 34) {
    const [, asset, scale, x, y, color] = staffItem(i);
    return `<span class="portrait" aria-hidden="true" style="--s:${size}px;background-color:${color}"><img alt="" draggable="false" style="width:${scale * 100}%;left:${50 - x * scale}%;top:${-y}%" src="/illustrations/personnages/${asset}.svg"></span>`;
  }
  const worker = (id) => staffItem(id)[0];
  const first = (id) => worker(id).split(" ")[0];
  const profiles = [
    ["Chargée de clientèle", "Relation client", "CDI", "21 décembre 2026"],
    ["Technicien", "Maintenance", "CDI", "24 septembre 2026"],
    ["Commerciale", "Ventes", "CDI", "6 janvier 2025"],
    ["Designer", "Création", "CDD", "5 octobre 2026"],
    ["Comptable", "Finance", "CDI", "2 mars 2023"],
  ];
  const themes = [
    ["Embauche", "Arrivée", "flag", "coral"],
    ["Période d’essai", "Fin d’essai", "flag", "lilac"],
    ["Congés payés", "Congés payés", "sun", "pine"],
    ["Suivi médical", "Visite", "heart", "sky"],
    ["Formation", "Formation", "book", "amber"],
  ];
  // Each milestone has a business-day position. Completed steps remain fixed.
  const step = (label, title, day, symbol, owner = 5000, done = false, pin = false, span = 1) => ({
    label,
    title,
    day,
    symbol,
    owner,
    done,
    pin,
    span,
  });
  const makeData = () => [
    {
      id: 0,
      person: 0,
      type: 0,
      steps: [
        step("Contrat", "Faire signer le contrat", 14, "file", 5000, true),
        step("Matériel", "Préparer l’ordinateur", 16, "computer", 5001),
        step("Accès", "Créer les accès de Léa", 18, "key", 5001),
        step("Arrivée", "Accueillir Léa dans l’équipe", 21, "flag", 5000, false, true),
      ],
    },
    {
      id: 1,
      person: 1,
      type: 1,
      steps: [
        step("Bilan", "Préparer le bilan de Karim", 15, "file", 5002),
        step("Entretien", "Faire le point avec Karim", 21, "chat", 5002),
        step("Fin d’essai", "Clôturer le suivi de l’essai", 24, "flag", 5000, false, true),
      ],
    },
    {
      id: 2,
      person: 2,
      type: 2,
      steps: [
        step("Demande", "Recevoir la demande de Julie", 14, "mail", 5000, true),
        step("Validation", "Valider la demande de congés", 16, "check", 5000),
        step("Congés payés", "Début des congés de Julie", 21, "sun", 5000, false, true, 4),
      ],
    },
    {
      id: 3,
      person: 3,
      type: 3,
      steps: [
        step("Convocation", "Transmettre la convocation", 15, "mail", 5000),
        step("Visite", "Confirmer la visite médicale", 17, "heart", 5000, false, true),
        step("Attestation", "Classer l’attestation de visite", 22, "file", 5000),
      ],
    },
    {
      id: 4,
      person: 4,
      type: 4,
      steps: [
        step("Accord", "Obtenir l’accord de financement", 14, "file", 5002, true),
        step("Inscription", "Inscrire Inès à la formation", 18, "pen", 5000),
        step("Formation", "Confirmer la participation", 22, "book", 5002, false, true, 2),
      ],
    },
  ];
  let data = makeData(),
    view = "timeline",
    start = HOME,
    selection = "all",
    drawer = null,
    expanded = false,
    undoData = null,
    noticeTimer,
    guide = null,
    filterDay = 0,
    interacted = false;
  let lastFocused = null;
  const get = (id) => data.find((x) => x.id === +id);
  const milestone = (p) => p.steps.find((t) => t.pin);
  const progress = (p) => p.steps.filter((t) => t.done).length;
  const ordered = (p) => p.steps.map((t, i) => ({ t, i })).sort((a, b) => a.t.day - b.t.day);
  const nameOf = (p) => (leafPlan(p) ? leaveKinds[requestOf(p).kind] : themes[p.type][0]);
  const latest = (p) => Math.max(...p.steps.map((t) => shift(t.day, t.span - 1)));
  const approved = () => get(2).steps[1].done;
  const currentRows = () =>
    data
      .filter(activePlan)
      .filter(
        (p) =>
          selection === "all" ||
          (selection === "mine"
            ? p.steps.some((t) => t.owner === 5000 && !t.done)
            : selection === "open"
              ? p.steps.some((t) => !t.done)
              : p.person === Number(selection)),
      );
  const canShift = (p) => p.type === 0 || p.type === 4;
  const allFields = () =>
    currentRows()
      .flatMap((p) => ordered(p).map(({ t, i }) => ({ p, t, i })))
      .sort((a, b) => a.t.day - b.t.day);
  function message(text, reversible = false) {
    clearTimeout(noticeTimer);
    const live = $(".announce");
    live.innerHTML = `<span>${esc(text)}</span>${reversible ? '<button data-op="undo">Annuler</button>' : ""}`;
    noticeTimer = setTimeout(() => live.replaceChildren(), 6500);
  }
  function clearMessage() {
    clearTimeout(noticeTimer);
    $(".announce").replaceChildren();
  }
  // Consecutive date edits form one undo chain. A new office action starts its own history.
  const earlierDates = [],
    laterDates = [];
  function snapshot(move = null) {
    return {
      move,
      book: reuseCompany(),
      data: structuredClone(data),
      start,
      selection,
      logEntries: [...logEntries],
      journey,
      dayPicked,
      assignee,
    };
  }
  function keepUndo(move = null) {
    if (guide) return;
    if (move && undoData?.move) {
      earlierDates.push(undoData);
      if (earlierDates.length > 19) earlierDates.shift();
    } else earlierDates.length = 0;
    laterDates.length = 0;
    undoData = snapshot(move);
  }
  function moveControls() {
    if (guide || (!undoData?.move && !laterDates.length)) return "";
    function button(state, redo) {
      const op = redo ? "redo" : "undo",
        verb = redo ? "Rétablir" : "Annuler";
      const m = state?.move;
      const label =
        verb +
        " le déplacement" +
        (m ? " · " + worker(get(m.id).person) + " · " + short(m.from) + " → " + short(m.to) : "");
      return `<button type="button" class="tool" aria-label="${esc(label)}" title="${esc(label)}" aria-keyshortcuts="Control+${redo ? "Shift+" : ""}Z Meta+${redo ? "Shift+" : ""}Z" data-op="${op}" ${m ? "" : "disabled"}>${icon("undo")}</button>`;
    }
    return `<div class="dateHistory row">${button(undoData, false)}${button(laterDates.at(-1), true)}</div>`;
  }
  function restoreDate(redo = false) {
    const state = redo ? laterDates.at(-1) : undoData;
    if (guide || !state?.move) return;
    const m = state.move,
      p = get(m.id);
    if (!p) return;
    const before = document.activeElement;
    if (redo) {
      if (undoData?.move) earlierDates.push(undoData);
      undoData = snapshot(m);
      laterDates.pop();
    } else {
      laterDates.push(snapshot(m));
      undoData = earlierDates.pop() || null;
    }
    // Only rewind this journey's dates, never an employee's open filters or selected account.
    const saved = state.data.find((a) => a.id === m.id);
    p.steps.forEach((t, i) => (t.day = saved.steps[i].day));
    logEntries = state.logEntries;
    journey = state.journey;
    const d = milestone(p).day;
    if (!DAYS.slice(start, start + 9).includes(d)) start = state.start;
    if (dossier?.id === m.id) dossier.preview = d;
    render();
    const where =
      dossier || drawer
        ? null
        : before?.closest?.(".dateHistory")
          ? $('.dateHistory [data-op="' + (redo ? "redo" : "undo") + '"]:enabled') || $(".dateHistory button:enabled")
          : $('[data-move="' + m.id + '"]');
    where?.focus({ preventScroll: true });
    message((redo ? "Déplacement rétabli" : "Déplacement annulé") + " · " + first(p.person) + " · " + short(d));
  }
  function redo() {
    restoreDate(true);
  }
  function undo() {
    if (!undoData || guide) return;
    if (undoData.move) {
      restoreDate(false);
      return;
    }
    ({ book, data, start, selection, logEntries, journey, dayPicked, assignee } = undoData);
    undoData = null;
    syncRoster();
    if (docWho !== "all" && !profiles[+docWho]) docWho = "all";
    if (dossier) {
      const p = get(dossier.id);
      if (!p) {
        returnFromFile();
        message("Création annulée.");
        return;
      }
      if (!p.steps[dossier.i]) initDossier(p);
      dossier.preview = milestone(p).day;
    }
    if (drawer && !get(drawer.id)) drawer = null;
    render();
    message("Modification annulée.");
  }
  function changed(text) {
    saveChanges();
    if (dossier) dossier.preview = milestone(get(dossier.id)).day;
    const prior = document.activeElement;
    render();
    message(text, true);
    rememberElement(prior)?.focus({ preventScroll: true });
  }
  function toggle(id, i) {
    const p = get(id),
      t = p.steps[i];
    if (leafPlan(p)) {
      const q = requestOf(p);
      if (!activePlan(p)) {
        showRequest(q.key);
        return;
      }
      if (t.label === "Validation") {
        decide(q.key, t.done ? "wait" : "yes");
        return;
      }
      if (t.pin && q.state !== "yes") {
        showRequest(q.key);
        return;
      }
    }
    keepUndo();
    t.done = !t.done;
    changed(t.done ? "Étape terminée." : "Étape rouverte.");
  }
  // The preview, date picker, keyboard and final commit all consult the same constraints.
  function checkMove(p, to) {
    const key = milestone(p);
    if (!canShift(p) || key.done || key.fixed) return { reason: "Cette date est fixe." };
    if (!DAYS.includes(to)) return { reason: "Cette date sort du mois affiché." };
    const absence =
      !guide &&
      p.type === 0 &&
      book.requests.find((q) => q.person === p.person && ["yes", "wait"].includes(q.state) && q.a < to);
    if (absence)
      return {
        reason:
          "Une absence " +
          (absence.state === "yes" ? "validée" : "demandée") +
          " commence le " +
          short(absence.a) +
          " avant cette arrivée.",
      };
    const offset = DAYS.indexOf(to) - DAYS.indexOf(key.day);
    const days = p.steps.map((t) => (t.done || t.fixed ? t.day : shift(t.day, offset)));
    const used = new Set();
    let prior = 0;
    for (const [i, t] of p.steps.entries()) {
      const d = days[i],
        last = shift(d, t.span - 1);
      if (!d || !last) return { reason: "« " + t.label + " » sortirait du mois de décembre." };
      if (!t.done && !t.fixed && d < NOW) return { reason: "« " + t.label + " » passerait avant le " + short(NOW) };
      if (!t.independent) {
        if (prior >= d) return { reason: "« " + t.label + " » doit suivre l’étape précédente." };
        prior = last;
      }
      for (let n = 0; n < t.span; n++) {
        const day = shift(d, n);
        if (used.has(day)) return { reason: "Deux étapes tomberaient le " + short(day) };
        used.add(day);
      }
    }
    return { days };
  }
  function movePlan(p, to) {
    return checkMove(p, to).days || null;
  }
  function relatedChanges(p, days) {
    return p.steps.flatMap((t, i) =>
      !t.pin && t.day !== days[i] ? [{ label: t.label, from: t.day, to: days[i] }] : [],
    );
  }
  function dragTarget(d, x, y) {
    // A one-day event lands under the pointer. A longer event keeps its grabbed day.
    if (Math.abs(y - d.center) > d.halfHeight || x < d.left || x >= d.right) return null;
    const column = Math.floor((x - d.left) / d.col) - (d.grip || 0);
    if (column < 0 || column > 8) return null;
    return DAYS[start + column];
  }
  function moveSummary(p, to, plan) {
    const key = milestone(p);
    const when = key.span > 1 ? "du " + to + " au " + short(shift(to, key.span - 1)) : "le " + short(to);
    const n = relatedChanges(p, plan).length;
    return key.label + " " + when + (n ? " · " + n + (n === 1 ? " étape déplacée" : " étapes déplacées") : "");
  }
  function reschedule(p, to, record = true) {
    const plan = movePlan(p, to);
    if (!plan || to === milestone(p).day) return;
    const info = moveSummary(p, to, plan);
    if (record) keepUndo({ id: p.id, from: milestone(p).day, to });
    p.steps.forEach((t, i) => {
      t.day = plan[i];
    });
    interacted = true;
    if (record) saveChanges();
    if (dossier) dossier.preview = to;
    if (!DAYS.slice(start, start + 9).includes(to))
      start = Math.max(0, Math.min(DAYS.length - 9, DAYS.indexOf(to) - 5));
    render();
    if (record) message(info, true);
  }
  function tool(op, label, symbol, custom = "") {
    return `<button type="button" class="tool ${custom}" aria-label="${label}" title="${label}" data-op="${op}">${icon(symbol)}</button>`;
  }
  function planDetails() {
    if (planDay && view === "timeline") {
      const tasks = allFields().filter((o) => o.t.day === planDay);
      return `<section class="focusDay dayFocus"><div><h3>${dayName(planDay)} ${short(planDay)}</h3><button data-book="origin">Retour à la journée</button></div><div>${tasksList(tasks)}</div></section>`;
    }
    const pending = allFields().filter(({ t }) => !t.done);
    const next = pending[0];
    const due = pending.filter(({ t }) => t.day === next?.t.day);
    if (!next) return "";
    return `<section class="focusDay"><div><h3>${next.t.day === NOW ? "Aujourd’hui" : "Le " + short(next.t.day)}</h3><span>${due.length === 1 ? "Une étape à suivre" : due.length + " étapes à suivre"}</span></div><div>${tasksList(due)}</div></section>`;
  }
  function drawTools() {
    if (dossier) {
      $("#tools").innerHTML = fileTop(get(dossier.id));
      return;
    }
    if (officePages[view]) {
      $("#tools").innerHTML = officeHead();
      return;
    }
    if (view === "day") {
      $("#tools").innerHTML = dayTools();
      return;
    }
    const plans = ["timeline", "table"].includes(view);
    const title = plans
      ? "Parcours RH"
      : view === "day"
        ? "Bonjour Claire."
        : view === "people"
          ? "Salariés"
          : view === "pay"
            ? "Variables de paie"
            : "Congés et absences";
    const last = start + 8;
    $("#tools").innerHTML = `<div class="titlebar row between">
   <div class="row heading"><h2>${title}</h2><span class="smallOrg">${esc(book.org)} · Démo</span></div>
   <div class="row actions">${plans ? moveControls() : ""}${view === "people" ? actionBtn("hire", "Ajouter un salarié") : ""}${plans ? `<button class="add" data-op="new">${icon("plus")}<span>Nouveau parcours</span></button>` : ""}
   ${tool("expand", expanded ? "Fermer le plein écran" : "Agrandir", expanded ? "collapse" : "expand", "maximize")}</div>
 </div>
 ${
   plans
     ? `<div class="row between actionbar"><div class="tabs">
   ${[
     ["timeline", "Chronologie"],
     ["table", "Tableau"],
   ]
     .map(([key, title]) => `<button data-view="${key}" aria-pressed="${key === view}">${icon(key)}${title}</button>`)
     .join("")}
 </div><div class="row toolbar">
 ${view === "timeline" ? `<div class="period">${tool("prev", "Période précédente", "left").replace("<button", "<button " + (!start ? "disabled" : ""))}<button data-op="resetTime" title="Revenir à la période du 15 décembre">${DAYS[start]} – ${DAYS[last]} déc. <span>2026</span></button>${tool("next", "Période suivante", "right").replace("<button", "<button " + (last === DAYS.length - 1 ? "disabled" : ""))}</div>` : ""}
 ${tool("filter", "Filtrer les parcours", "sliders", selection === "all" ? "" : "applied")}</div></div>`
     : ""
 }`;
  }
  function stampFor(p, day = milestone(p).day) {
    const len = milestone(p).span;
    return len > 1 ? day + " – " + short(shift(day, len - 1)) : short(day);
  }
  function personButton(p, caption = nameOf(p), date = false) {
    return `<button class="who" data-profile="${p.id}">${portrait(p.person, 35)}<span><b>${worker(p.person)}</b><small>${esc(caption)}</small></span>${date ? `<span class="laneStamp" aria-hidden="true">${stampFor(p)}</span>` : ""}</button>`;
  }
  function bar(p, t, i, day, all, animate) {
    const pos = DAYS.indexOf(day) - start;
    if (pos >= 9 || pos + t.span <= 0) return "";
    const size = Math.min(pos + t.span, 9) - Math.max(0, pos);
    const moving = t.pin && canShift(p) && !t.done && !t.fixed;
    const isOther = leafPlan(p) && t.pin && requestOf(p).state !== "yes";
    const nextTo = all.some((d, k) => k !== i && Math.abs(DAYS.indexOf(d) - DAYS.indexOf(day)) === 1);
    const near = pos <= 0 || pos + size >= 9;
    const compact = t.span > size || (size === 1 && near && nextTo);
    const evt = icon(t.done ? "check" : moving ? "drag" : t.symbol, "evtIcon");
    const off = Math.max(0, pos);
    let label = t.label;
    if (leafPlan(p) && t.label === "Validation" && t.done) label = "Validés";
    const hint = moving ? "Déplacer ou ouvrir le dossier" : "Ouvrir cette étape";
    const accessible = esc(`${worker(p.person)}, ${t.title}, ${pretty(day)}${t.done ? ", terminé." : ""} ${hint}`);
    return `<button data-profile="${p.id}" data-step="${i}" data-signal="${p.id}-${i}" aria-label="${accessible}" title="${accessible}" ${moving ? 'data-move="' + p.id + '" aria-keyshortcuts="ArrowLeft ArrowRight"' : ""}
 class="event ${compact ? "compact" : ""} ${t.pin ? "keydate" : ""} ${t.done ? "complete" : ""} ${size > 1 ? "duration" : ""} ${isOther ? "requestPending" : ""} ${near ? "edge" : ""} ${nextTo ? "crowded" : ""} ${moving ? "movable" : ""}"
 style="--pos:${off};--width:${size};--n:${i}">
 ${evt}${moving && compact ? icon(t.symbol, "shortIcon") : ""}<span>${esc(label)}</span>${t.span > 1 ? `<small>${t.span} j</small>` : ""}</button>`;
  }
  function lineContent(p, positions = p.steps.map((t) => t.day), animate = false) {
    const coords = positions.map((d, i) => DAYS.indexOf(d) - start + (p.steps[i].span - 1) / 2);
    const left = Math.max(0, ((Math.min(...coords) + 0.5) / 9) * 100);
    const right = Math.min(100, ((Math.max(...coords) + 0.5) / 9) * 100);
    let markup = left < right ? `<div class="strand" style="left:${left}%;width:${right - left}%"></div>` : "";
    let buttons = p.steps.map((t, i) => bar(p, t, i, positions[i], positions, animate)).join("");
    if (!buttons) {
      const future = Math.min(...positions) > DAYS[start + 8];
      return `<button data-find="${p.id}" class="outOfView ${future ? "future" : ""}">${short(future ? Math.min(...positions) : Math.max(...positions))}</button>`;
    }
    return markup + buttons;
  }
  function timeline() {
    const rows = currentRows();
    const days = DAYS.slice(start, start + 9);
    const has = days.includes(NOW);
    const highlight = planDay && days.includes(planDay) ? days.indexOf(planDay) : -1;
    return `<div class="timeline" style="--today:${days.indexOf(NOW)}">
   <div class="scaleHead"><span class="label">Salarié</span><div class="scale">${days.map((d) => `<button data-plan-day="${d}" class="tick ${NOW === d ? "now" : ""} ${d === planDay ? "highlighted" : ""}" title="Voir la journée du ${short(d)}"><span>${dayName(d)}</span><b>${d}</b></button>`).join("")}</div></div>
   <div class="plot">
     <div class="gridLines" aria-hidden="true">${highlight >= 0 ? '<div class="dayWash" style="--column:' + highlight + '"></div>' : ""}${has ? '<div class="todayLine"></div>' : ""}</div>
     ${rows.map((p, r) => `<div data-row="${p.id}" style="--r:${r}" class="lane ${themes[p.type][3]}">${personButton(p, nameOf(p), true)}<div class="calls">${lineContent(p)}</div></div>`).join("") || empty()}
   </div>
 </div>`;
  }
  function empty() {
    return `<div class="empty">Aucun parcours pour ce filtre. <button class="underline" data-op="unfilter">Tout afficher</button></div>`;
  }
  function meter(p) {
    return `<span class="meter" aria-label="${progress(p)} étapes terminées sur ${p.steps.length}"><span>${p.steps.map((_, i) => `<i class="${i < progress(p) ? "filled" : ""}"></i>`).join("")}</span>${progress(p)}/${p.steps.length}</span>`;
  }
  function table() {
    return `<div class="spreadsheet"><div class="tableHead"><span>Salarié</span><span>Prochaine étape</span><span>Responsable</span><span>Échéance</span><span>Avancement</span></div>
 ${
   currentRows()
     .map((p) => {
       const o = ordered(p).find(({ t }) => !t.done);
       const t = o?.t;
       return `<div data-row="${p.id}" class="tableRow ${themes[p.type][3]}">${personButton(p)}
 <div class="nextStep">${t ? checkButton(p, o.i) : icon("check")}<button data-profile="${p.id}" data-step="${o?.i ?? 0}">${t ? esc(t.title) : "Parcours terminé"}</button></div>
 <span class="owner">${t ? portrait(t.owner, 25) + first(t.owner) : "—"}</span><span class="due ${t && t.day <= NOW ? "hot" : ""}">${t ? short(t.day) : "—"}</span>${meter(p)}</div>`;
     })
     .join("") || empty()
 }</div>`;
  }
  function checkButton(p, i) {
    const t = p.steps[i];
    return `<button class="check ${t.done ? "checked" : ""}" role="checkbox" aria-checked="${t.done}" aria-label="${esc(t.title)}" data-check="${p.id}:${i}">${icon("tick")}</button>`;
  }
  function tasksList(list) {
    return (
      list
        .map(
          ({ p, t, i }) =>
            `<div class="lineTask">${checkButton(p, i)}<button class="how" data-profile="${p.id}" data-step="${i}"><strong>${esc(t.title)}</strong><small>${worker(p.person)} · ${nameOf(p)}</small></button><span class="owner">${portrait(t.owner, 26)}${first(t.owner)}</span><span class="due ${t.day <= NOW && !t.done ? "hot" : ""}">${short(t.day)}</span></div>`,
        )
        .join("") || '<p class="empty">Tout est à jour pour cette sélection.</p>'
    );
  }
  function approvalButton() {
    return `<button class="button" data-check="2:1">${approved() ? "Annuler la validation" : "Valider les congés"}</button>`;
  }
  function drawCase() {
    const q = req(2),
      closed = q.state === "no" || q.state === "withdraw";
    const state = closed ? flagText(q) : approved() ? "Demande acceptée" : "Réponse en attente";
    $("#request").innerHTML =
      `<p>${closed ? "La demande de Julie a été " + flagText(q).toLowerCase() + ". Son solde est inchangé." : approved() ? "Julie peut lire votre réponse dans son espace salarié. Ses congés du 21 au 24 décembre figurent aussi au planning et dans les variables de paie." : "Du 21 au 24 décembre, Julie aimerait prendre quelques jours. Validez sa demande pour voir ce qu’elle reçoit sur son téléphone."}</p>
 <div class="row">${closed ? '<button class="button" data-six="as:2">Voir son espace</button>' : approvalButton()}${closed ? "" : approved() ? '<button data-go="pay" class="underline">Voir les variables de paie</button>' : '<button data-show-leave class="underline">Voir le planning</button>'}</div>
 <small>Exemple fictif · La préparation de la paie est en accès anticipé.</small>`;
    $("#phone").innerHTML =
      `<div class="clock row between"><span>09:41</span>${icon("battery")}</div><div class="row between phoneBar"><img src="/pilot/signature.svg" alt="RH Pilot">${portrait(2, 32)}</div>
 <h3>Mes congés</h3><div class="phoneItem"><span class="phoneStatus ${approved() ? "ok" : ""}">${icon(approved() ? "check" : "clock")}${state}</span>
 <b>21 au 24 décembre</b><small>Congés payés · 4 jours</small></div>
 <div class="phoneItem"><small>Solde ${q.state === "wait" ? "après validation" : "disponible"}</small><b>${countDays(leftDays(2) - (q.state === "wait" ? 4 : 0))}</b></div>
 <div class="phoneItem"><small>Historique</small><span>${closed ? state : approved() ? "Claire a accepté votre demande." : "Demande envoyée à Claire."}</span></div>`;
  }

  function render(animate = false) {
    const before = {};
    if (expanded) document.title = (dossier ? worker(get(dossier.id).person) : navLabel()) + " · RH Pilot";
    if (animate && motionOK())
      $$("#board [data-row] .who").forEach((el) => {
        before[el.dataset.profile] = el.getBoundingClientRect();
      });
    drawRail();
    drawTools();
    const panel = $("#board");
    panel.innerHTML = dossier
      ? personFile(get(dossier.id))
      : { day: todayView, timeline, table, people: employeeList, ...officePages }[view]();
    if (view === "people" && !dossier) searchPeople();
    if (!dossier && expanded && ["timeline", "table"].includes(view))
      panel.insertAdjacentHTML("beforeend", planDetails());
    if (animate && motionOK()) {
      panel.animate(
        [
          { opacity: 0.42, transform: "translateY(4px)" },
          { opacity: 1, transform: "translateY(0)" },
        ],
        { duration: 270, easing: "ease-out" },
      );
      $$("[data-row] .who").forEach((el) => {
        const a = before[el.dataset.profile],
          b = el.getBoundingClientRect();
        if (a)
          el.animate(
            [{ transform: "translate(" + (a.left - b.left) + "px," + (a.top - b.top) + "px)" }, { transform: "none" }],
            { duration: 335, easing: "cubic-bezier(.16,.85,.25,1)" },
          );
      });
    }
    $("#underBar").innerHTML =
      `<span class="row">${icon("info")}<span>Démonstration · Utilisez uniquement des données fictives</span></span><button data-op="reset">${icon("reset")}Réinitialiser</button>`;
    drawCase();
    drawDrawer();
    saveLocal();
  }
  function updateView(key) {
    dossier = null;
    returnPoint = null;
    view = key;
    drawer = null;
    selection = "all";
    planDay = null;
    if (!guide && expanded) history.replaceState(null, "", viewRoutes[key]);
    render(true);
  }
  function displayFull(on, animate = true) {
    if (on === expanded) return;
    const app = $("#workspace");
    const old = app.getBoundingClientRect();
    if (on) {
      displayFull.previous = window.scrollY;
      if (siteOrigin) $("#publicPage").hidden = true;
    }
    expanded = on;
    host.classList.toggle("expanded", on);
    document.documentElement.style.scrollBehavior = "auto";
    window.scrollTo(0, on ? 0 : displayFull.previous || 0);
    document.documentElement.style.scrollBehavior = "";
    render();
    if (on && animate && old.width && motionOK()) {
      const b = app.getBoundingClientRect();
      app.animate(
        [
          {
            transformOrigin: "0 0",
            transform: `translate(${old.x - b.x}px,${old.y - b.y}px) scale(${old.width / b.width})`,
          },
          { transformOrigin: "0 0", transform: "none" },
        ],
        { duration: 430, easing: "cubic-bezier(.16,.85,.25,1)" },
      );
    }
    if (!on) frameNext(layoutArt);
  }
  function expand(key) {
    dossier = null;
    if (key) {
      planDay = null;
      view = key;
      selection = "all";
      if (key === "timeline") start = HOME;
    }
    drawer = null;
    if (!expanded) {
      displayFull(true);
      history.pushState(null, "", viewRoutes[view]);
    } else {
      history.replaceState(null, "", viewRoutes[view]);
      render(true);
    }
  }
  function restoreSite() {
    if (expanded) {
      drawer = null;
      dossier = null;
      planDay = null;
      returnPoint = null;
      view = "timeline";
      start = HOME;
      selection = "all";
      displayFull(false);
      history.replaceState(null, "", siteOrigin || location.pathname);
      routePublic(false);
    }
  }
  function openProfile(id, highlight = null) {
    if (!get(id)) return;
    if (!guide && (highlight == null || view !== "timeline" || dossier)) {
      openFile(id, highlight);
      return;
    }
    lastFocused = document.activeElement;
    drawer = { id: +id, highlight: highlight == null ? null : +highlight };
    drawDrawer(true);
  }
  function hideProfile() {
    drawer = null;
    drawDrawer();
    const id = lastFocused?.dataset?.signal;
    const source = lastFocused?.isConnected ? lastFocused : id && $('[data-signal="' + id + '"]');
    (source || $("#tools .maximize"))?.focus({ preventScroll: true });
  }
  function drawDrawer(fresh = false) {
    const veil = $("#veil"),
      savedScroll = veil.querySelector(".sheetBody")?.scrollTop || 0;
    $("#shell").inert = !!drawer || !!guide;
    $("#underBar").inert = !!drawer || !!guide;
    if (!drawer) {
      veil.replaceChildren();
      return;
    }
    const p = get(drawer.id);
    const [role, team, contract, hire] = profiles[p.person],
      m = milestone(p);
    const plans = data.filter(activePlan).filter((a) => a.person === p.person);
    const present = drawer.highlight;
    veil.innerHTML = `<div class="curtain" data-op="closeDrawer"></div>
 <aside role="dialog" aria-label="Fiche de ${worker(p.person)}" class="sheet ${themes[p.type][3]} ${fresh ? "fresh" : ""}">
 <div class="sheetHeader row between">${guide ? "<span>Fiche salarié</span>" : '<button class="openFile" data-book="full">' + icon("person") + " Ouvrir la fiche complète</button>"}${tool("closeDrawer", "Fermer le dossier", "cross")}</div>
 <div class="sheetBody">
 <div class="row identity">${portrait(p.person, 53)}<div><h3>${worker(p.person)}</h3><span>${role} · ${contract}</span></div></div>
 <div class="sheetMeta row between"><span>${team}</span><span>Entrée le ${startingDate(p.person)}</span></div>
 ${plans.length > 1 ? `<label class="picker">Parcours<select id="changeProfile">${plans.map((a) => `<option value="${a.id}" ${p.id === a.id ? "selected" : ""}>${nameOf(a)} · ${short(milestone(a).day)}</option>`).join("")}</select></label>` : ""}
 <div class="row between sectionTitle"><h4>${nameOf(p)}</h4>${meter(p)}</div>
 ${
   canShift(p) && !m.done
     ? `<label class="shiftPicker">${p.type === 0 ? "Date d’arrivée" : "Début de formation"}
 <select id="shiftTo" aria-label="Changer la date" ${guide ? "disabled" : ""}>${DAYS.filter((d) => movePlan(p, d))
   .map((d) => `<option value="${d}" ${d === m.day ? "selected" : ""}>${pretty(d)}</option>`)
   .join("")}</select></label>`
     : leafPlan(p)
       ? `<p class="statusText">${period(requestOf(p))} · ${flagText(requestOf(p))}</p>`
       : ""
 }
 <div class="history">${ordered(p)
   .map(
     ({ t, i }) => `<div data-history="${i}" class="row historyItem ${i === present ? "target" : ""}">
 ${checkButton(p, i)}
 <button class="how" data-edit="${i}" title="Modifier cette étape"><strong>${esc(t.title)}</strong><small>${worker(t.owner)}</small></button>
 <time>${short(t.day)}</time></div>`,
   )
   .join("")}</div>
 <button class="addStep" data-op="addStep">${icon("plus")}Ajouter une étape</button>
 </div></aside>`;
    if (guide) {
      veil.inert = true;
      return;
    }
    veil.inert = false;
    const body = veil.querySelector(".sheetBody");
    if (!fresh) body.scrollTop = savedScroll;
    else {
      const target = veil.querySelector(".target");
      if (target && target.offsetTop + target.offsetHeight > body.clientHeight)
        body.scrollTop = target.offsetTop - body.clientHeight / 2;
      veil.querySelector(".sheetHeader button").focus({ preventScroll: true });
      const box = veil.getBoundingClientRect();
      if (!small() && !expanded && (box.bottom > innerHeight || box.top < 0))
        $("#workspace").scrollIntoView({ block: "center", behavior: motionOK() ? "smooth" : "instant" });
    }
  }
  const modal = $("#modal");
  function showModal(title, html, formHandler) {
    modal.innerHTML = `<div class="row between"><h3>${title}</h3>${tool("close", "Fermer", "cross")}</div>${html}`;
    if (!modal.open) modal.showModal();
    modal.setAttribute("aria-label", title);
    const form = modal.querySelector("form");
    if (form)
      form.onsubmit = (e) => {
        e.preventDefault();
        const result = formHandler(Object.fromEntries(new FormData(form)));
        if (result !== false) modal.close();
      };
    modal.querySelector("[autofocus],input,select")?.focus();
  }
  function search() {
    showModal(
      "Rechercher",
      `<input autofocus type="search" aria-label="Rechercher un salarié ou une étape" placeholder="Nom, démarche, équipe…" id="query"><div id="results"></div>`,
    );
    const normal = (x) =>
      x
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
    const find = () => {
      const q = normal($("#query").value.trim());
      $("#results").innerHTML =
        data
          .filter((p) => activePlan(p) || p === planFor(p.person))
          .map((p) => {
            const step = p.steps.find((t) => normal(t.title).includes(q));
            return normal(worker(p.person) + " " + nameOf(p) + " " + profiles[p.person].join(" ")).includes(q) || step
              ? personButton(p, q && step ? step.title : nameOf(p))
              : "";
          })
          .join("") || "<p>Aucun résultat.</p>";
    };
    find();
    $("#query").oninput = find;
    $("#query").onkeydown = (e) => {
      if (e.key === "Enter") $("#results button")?.click();
    };
  }
  function filterBox() {
    showModal(
      "Afficher les parcours",
      `<div class="choices">${[["all", "Tous les parcours"], ["open", "En cours"], ["mine", "Mes étapes à faire"], ...profiles.map((a, i) => [String(i), worker(i)])].map(([key, title]) => `<button data-filter="${key}">${title}${selection === key ? icon("check") : ""}</button>`).join("")}</div>`,
    );
  }
  function dayChoices(days, day) {
    return days.map((d) => `<option value="${d}" ${day === d ? "selected" : ""}>${pretty(d)}</option>`).join("");
  }
  function editStep(i = null) {
    const p = get((dossier || drawer).id),
      t = p.steps[i];
    const movable = t?.pin && canShift(p) && !t.done;
    const fixed = (t?.pin && !movable) || t?.done;
    const days = movable
      ? DAYS.filter((d) => movePlan(p, d))
      : t && !fixed
        ? possibleDays(p, i, true)
        : DAYS.filter((d) => d >= NOW);
    showModal(
      t ? "Modifier l’étape" : "Ajouter une étape",
      `<form>
 <label>Intitulé<input name="title" value="${esc(t?.title || "")}" required maxlength="65" pattern=".*\\S.*" autofocus placeholder="Ex. Prévoir un point avec l’équipe"></label>
 <label>Responsable<select name="owner">${owners.map((id) => `<option value="${id}" ${t?.owner === id ? "selected" : ""}>${worker(id)}</option>`).join("")}</select></label>
 <label>Échéance en décembre 2026<select name="day" ${fixed ? "disabled" : ""}>${dayChoices(fixed ? [t.day] : days, t?.day || days.find((d) => !p.steps.some((a) => d >= a.day && d <= shift(a.day, a.span - 1))))}</select></label>
 ${movable ? "<p>Déplacer cette date recale les étapes liées encore à faire.</p>" : ""}
 <p class="error" role="alert"></p><button class="button">Enregistrer</button></form>`,
      (v) => {
        if (!v.title.trim()) return false;
        const pDay = fixed ? t.day : +v.day;
        if (!DAYS.includes(pDay)) return false;
        const collision = p.steps.some((a, k) => k !== i && pDay >= a.day && pDay <= shift(a.day, a.span - 1));
        if (!movable && collision && t?.day !== pDay) {
          $("#modal .error").textContent = "Une étape de ce parcours occupe déjà ce jour. Choisissez un autre jour.";
          return false;
        }
        keepUndo();
        if (t) {
          t.owner = +v.owner;
          t.title = v.title.trim();
          if (movable) reschedule(p, +v.day, false);
          else if (!fixed && t.day !== +v.day) {
            t.day = +v.day;
            t.fixed = true;
          }
        } else {
          p.steps.push({ ...step("Étape", v.title.trim(), +v.day, "file", +v.owner), fixed: true, independent: true });
        }
        if (dossier) dossier.i = t ? i : p.steps.length - 1;
        else drawer.highlight = t ? i : p.steps.length - 1;
        changed("Étape enregistrée.");
      },
    );
  }
  function newPlan() {
    const presets = [
      [4, "Formation", "book", "Inscription", "Inscrire la personne à la formation", "Participer à la formation"],
      [3, "Suivi médical", "heart", "Convocation", "Préparer la convocation", "Confirmer le rendez-vous"],
      [1, "Période d’essai", "flag", "Bilan", "Préparer le bilan", "Clôturer le suivi de l’essai"],
    ];
    showModal(
      "Nouveau parcours",
      `<form><label>Salarié<select name="person">${profiles.map((_, i) => `<option value="${i}">${worker(i)}</option>`).join("")}</select></label>
 <label>Parcours<select name="type">${presets.map(([n, title]) => `<option value="${n}">${title}</option>`).join("")}</select></label>
 <label>Date prévue en décembre 2026<select name="day">${dayChoices(
   DAYS.filter((d) => d >= 17),
   22,
 )}</select></label>
 <p>Claire retrouvera une étape de préparation deux jours ouvrés avant la date choisie.</p>
 <p class="error" role="alert"></p>
 <button class="button">Créer le parcours</button></form>`,
      (v) => {
        const id = data.length,
          person = +v.person,
          type = +v.type;
        if (data.some((p) => p.person === person && p.type === type && milestone(p).day === +v.day)) {
          $("#modal .error").textContent = "Ce parcours existe déjà à cette date.";
          return false;
        }
        const [, , sym, shortTitle, pre, task] = presets.find((a) => a[0] === type);
        keepUndo();
        data.push({
          id,
          person,
          type,
          steps: [
            step(shortTitle, pre, shift(+v.day, -2), "file"),
            step(themes[type][1], task, +v.day, sym, 5000, false, true),
          ],
        });
        selection = "all";
        view = "timeline";
        start = +v.day > 24 ? DAYS.length - 9 : HOME;
        interacted = true;
        saveChanges();
        render(true);
        openProfile(id);
        message("Parcours créé pour " + first(person) + ".", true);
      },
    );
  }
  function account() {
    showModal(
      esc(book.org),
      `<div class="row identity">${portrait(5000, 48)}<div><b>Claire Laurent</b><p>Responsable RH</p></div></div><p>Entreprise fictive de démonstration. ${localOK ? "Vos essais sont conservés dans cet onglet." : "La sauvegarde locale est indisponible."} Aucun e-mail n’est envoyé.</p><div class="choices"><button data-op="reset">Réinitialiser l’espace ${icon("reset")}</button></div>`,
    );
  }
  function reset() {
    resetCompany();
    resetBook();
    earlierDates.length = laterDates.length = 0;
    if (expanded) history.replaceState(null, "", viewRoutes.timeline);
    data = makeData();
    selection = "all";
    interacted = false;
    start = HOME;
    filterDay = 0;
    view = "timeline";
    drawer = null;
    undoData = null;
    render(true);
    message("Démonstration réinitialisée.");
  }
  const actions = {
    search,
    filter: filterBox,
    reset: () => confirmReset(),
    undo,
    redo,
    new: newPlan,
    account,
    expand: () => (expanded ? restoreSite() : expand()),
    home: () => {
      restoreSite();
      window.scrollTo({ top: 0, behavior: motionOK() ? "smooth" : "instant" });
    },
    close: () => modal.close(),
    closeDrawer: hideProfile,
    addStep: () => editStep(),
    prev: () => {
      planDay = null;
      start = Math.max(0, start - 5);
      render(true);
    },
    next: () => {
      planDay = null;
      start = Math.min(DAYS.length - 9, start + 5);
      render(true);
    },
    resetTime: () => {
      planDay = null;
      start = HOME;
      render(true);
    },
    unfilter: () => {
      selection = "all";
      render();
    },
  };
  listen(doc, "click", (e) => {
    const target = e.target.closest("button,a");
    if (e.target === modal && e.clientX !== 0) {
      const r = modal.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) modal.close();
    }
    if (!target || !host.contains(target)) return;
    if (target.hasAttribute("data-consent")) {
      window.dispatchEvent(new Event("rhpilot:manage-cookies"));
      return;
    }
    const d = target.dataset;
    if (d.player) return playerInput(d.player);
    if (!guide && sixClick(target)) return;
    if (!guide && newClick(target)) return;
    if (d.op === "close") {
      modal.close();
      return;
    }
    if (modal.open && target.closest("dialog") && target.type !== "submit") modal.close();
    if (d.op === "reset" || d.filter != null || d.profile != null) modal.close();
    if (d.go) {
      if (guide) endGuide(false);
      if (d.go === "attendance") {
        openAttendance();
        return;
      }
      expand(d.go);
      return;
    }
    if (d.showLeave != null) {
      if (guide) endGuide(false);
      view = "timeline";
      start = HOME;
      selection = "2";
      render();
      $("#logiciel").scrollIntoView({ block: "center" });
      return;
    }
    if (d.op) {
      actions[d.op]?.();
      return;
    }
    if (d.view) {
      if (d.view === "attendance") {
        openAttendance();
        return;
      }
      if (!expanded && officePages[d.view]) expand(d.view);
      else updateView(d.view);
      if (expanded && window.scrollY > 0) window.scrollTo({ top: 0, behavior: "instant" });
      return;
    }
    if (d.profile != null) {
      if (!dragCooldown || d.move == null) openProfile(d.profile, d.step);
      return;
    }
    if (d.check) {
      toggle(...d.check.split(":").map(Number));
      return;
    }
    if (d.edit != null) return editStep(+d.edit);
    if (d.find != null) {
      start = Math.max(0, Math.min(DAYS.length - 9, DAYS.indexOf(milestone(get(d.find)).day) - 4));
      render(true);
      return;
    }
    if (d.filter != null) {
      selection = d.filter;
      render(true);
      return;
    }
  });
  listen(doc, "change", (e) => {
    if (e.target.id === "shiftTo") {
      reschedule(get(drawer.id), +e.target.value);
      $("#shiftTo")?.focus({ preventScroll: true });
    }
    if (e.target.id === "changeProfile") openProfile(e.target.value);
  });
  listen(doc, "keydown", (e) => {
    if (modal.open || !host.isConnected) return;
    if (drag) {
      if (e.key === "Escape" || e.key === "Tab") {
        drop(null, false);
        if (e.key === "Escape") e.preventDefault();
      }
      return;
    }
    if (e.key === "Escape") {
      if (bandDrag) {
        stopBand();
        return;
      }
      if (guide) {
        endGuide(false);
        return;
      }
      if (drawer) {
        hideProfile();
        return;
      }
      if (dossier) {
        if (dossier.preview !== milestone(get(dossier.id)).day) fileInteraction("discard");
        else returnFromFile();
        return;
      }
      if (expanded) {
        restoreSite();
        return;
      }
    }
    if (guide) return;
    if (
      !drawer &&
      !dossier &&
      ["timeline", "table"].includes(view) &&
      (expanded || $("#workspace").contains(e.target)) &&
      (e.ctrlKey || e.metaKey) &&
      !e.altKey &&
      !e.target.closest("input,textarea,select,[contenteditable]")
    ) {
      const key = e.key.toLowerCase(),
        forward = key === "y" || (key === "z" && e.shiftKey);
      if ((forward && laterDates.length) || (key === "z" && !forward && undoData?.move)) {
        e.preventDefault();
        restoreDate(forward);
        return;
      }
    }
    if (drawer && e.key === "Tab") {
      const fields = $$(".sheet button:not(:disabled),.sheet select");
      if (e.shiftKey && e.target === fields[0]) {
        e.preventDefault();
        fields.at(-1).focus();
      }
      if (!e.shiftKey && e.target === fields.at(-1)) {
        e.preventDefault();
        fields[0].focus();
      }
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && (expanded || $("#workspace").contains(e.target))) {
      e.preventDefault();
      search();
      return;
    }
    if (e.target.dataset?.move && ["ArrowRight", "ArrowLeft"].includes(e.key)) {
      e.preventDefault();
      const p = get(e.target.dataset.move),
        to = shift(milestone(p).day, e.key === "ArrowRight" ? 1 : -1);
      const { reason } = checkMove(p, to);
      if (reason) {
        message("Date inchangée. " + reason);
        return;
      }
      reschedule(p, to);
      $('[data-move="' + p.id + '"]')?.focus({ preventScroll: true });
    }
  });
  listen(win, "popstate", () => {
    if (guide) endGuide(false);
    if (dossier && returnPoint && location.hash === returnPoint.hash) {
      returnFromFile(false);
      return;
    }
    openRoute();
  });

  // seven/dessin.js

  // A single skyline, drawn in ink. The tram advances as the selected day changes.
  const repeatArt = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");
  function skyline(side = "full") {
    const windows = (x, y, n, m, dx = 10, dy = 12, w = 4, h = 7) =>
      repeatArt(n, (i) =>
        repeatArt(
          m,
          (j) =>
            '<rect x="' +
            (x + i * dx) +
            '" y="' +
            (y + j * dy) +
            '" width="' +
            w +
            '" height="' +
            h +
            '" rx=".6" fill="' +
            ((i + j) % 3 ? "#fff" : "#212125") +
            '"/>',
        ),
      );
    const cypresses = (x, y, s = 1) =>
      '<g transform="translate(' +
      x +
      " " +
      y +
      ") scale(" +
      s +
      ')"><path d="M0 0v-25"/><path d="M0-6C-11-8-4-42-1-58C.5-67 3-52 4-43Q12-7 0-6Z" fill="#222326"/><path stroke="#fff" stroke-width="1.1" d="M0-14l-2-12m3 8 2-17"/></g>';
    const arches = repeatArt(
      5,
      (i) =>
        '<path transform="translate(' +
        (98 + i * 29) +
        ' 0)" d="M0 121V67h29v54h-4V89C25 71 4 71 4 89v32zM5 70v2m6-2v2m6-2v2m6-2v2" />',
    );
    const tram = repeatArt(
      3,
      (i) =>
        '<g transform="translate(' +
        i * 32 +
        ' 0)"><rect x="1" y="0" width="30" height="15" rx="2" fill="#fff"/><path fill="#232427" d="M4 3h7v5H4zm16 0h8v5h-8z"/><path d="M13 14V3h5v11m-2.5 0V3"/><path d="M0 11H11m9 0h12" stroke="#d33a21" stroke-width="2.8"/><path d="M4 16h6m12 0h6" stroke-width="3"/></g>',
    );
    const balconies = repeatArt(
      8,
      (i) =>
        '<path transform="translate(' +
        (480 + i * 0.2) +
        " " +
        (50 + i * 8) +
        ')" d="M-1 0h44v8H-1zM4 0v7m9-7v7m12-7v7m10-7v7M-1 2l-' +
        (i % 2 ? 7 : 13) +
        ' 1 4 3H4m33-4 18 -3 -4 5H37" />',
    );
    const both = side === "full",
      west = side === "west";
    const frame = both ? "0 0 600 159" : west ? "0 -12 375 171" : "316 -12 284 171";
    return `<svg viewBox="${frame}" class="skyline" aria-hidden="true" fill="#fff" stroke="#202125" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">
 ${both || west ? `<circle class="decSun" cx="${west ? 218 : 360}" cy="74" r="52" stroke="none" fill="#de3e24"/>` : ""}
 <g class="birds" transform="translate(0 ${both ? 0 : -20})" fill="none" stroke-width="2.15">
 <path d="M247 24q9 0 13 7 3-9 13-10m-3 19q6-1 9 4 2-5 8-7m-55 0q5-1 9 4 2-6 7-6M418 26q6-2 9 4 3-7 11-7"/>
 </g>
 <path d="M70 53h83m-63-1q4-8 12-6c2-13 22-13 24-2q12-1 14 8M509 30h53m-40-1q5-7 11-4 5-10 14 0 6 0 7 4" stroke-width="1.3"/>
 ${both ? '<path d="M281 118V90l21-10 10 5 41-15 18 7 14-7 18 9 12-6 29 18 20 24"/>' : west ? '<path d="M288 115V87l22-8 12 4 25-10 10 5v38"/>' : '<path d="M340 118V77l13-7 18 7 14-7 18 9 12-6 29 18 20 24"/>'}
 <g stroke-width="1.45">
 ${
   both || west
     ? `${arches}
 <path d="M94 66h152v-4H94zM98 59h144"/>
 <path d="M89 119V88h24v30M84 88l6-8h16l8 8ZM91 94h19"/>
 ${windows(95, 99, 2, 2, 8, 11, 3, 6)}
 <path d="M196 117V96h29V74l15-10 16 10v43M221 74h38m-28 9h20"/>
 ${windows(231, 88, 3, 2, 8, 12)}`
     : ""
 }
 ${
   !west
     ? `<path d="M340 119V86h41v-5l11-8 13 7v38M348 85l7-9h19l7 10M342 90h58"/>
 ${windows(348, 94, 5, 2)}
 <path d="M398 118V72h23v46M393 72l15-9 16 9zM399 62l10-25 11 25zM409 35V23m-4 6h8m-14 35v5m19-5v5M404 81q0-9 4-6v10h-4zM413 76q3-4 4 3v6h-4zM397 89h24"/>
 ${windows(404, 94, 2, 2)}
 <path d="M425 117V81l23-7 12 7v36m-35-32h35"/>
 ${windows(431, 91, 3, 2)}
 <path d="M481 49V42h38v7M478 47h45"/>
 ${balconies}
 <path d="M535 115V90h30v26M530 89l11-8h14l12 8z"/>
 ${windows(542, 96, 2, 2, 10, 10, 4, 6)}`
     : ""
 }
 </g>
 ${cypresses(76, 120, 0.7)}${cypresses(158, 119, 0.84)}${cypresses(170, 119, 0.62)}${!west ? `${cypresses(371, 120, 1.08)}${cypresses(454, 119, 0.8)}${cypresses(473, 119, 1)}${cypresses(541, 120, 0.91)}${cypresses(561, 120, 0.58)}` : ""}
 ${
   both || west
     ? `<path d="M249 116V59h96v57h-26V96c0-30-44-30-44 0v20zm-3-57v-6h102v6zm6-6V34h90v19m-94-19h98v-5h-98zm19 1v18m59-18v18M244 62h105M272 39h49m-49 5h49m-48 4h47M251 71h18v42h-18zm73 .5h18v42h-18z"/>
 <path d="M246 68h25m-24 38h23m54 0h22m-24-38h26M258 72v32m73-32v32m-68-32v33m73-33v32M272 94C272 60 322 60 322 94m-27-28h5v7h-5z" fill="none" stroke-width="1.5"/>
 <path d="M248 35h97m-97 26h97M275 115V94c0-11 8-20 21-20-10 4-14 10-14 22v19Z" fill="#202125" stroke-width="2.4"/>
 ${cypresses(228, 119, 0.88)}${cypresses(358, 120, 0.64)}`
     : ""
 }
 ${both ? `<path d="M47 120h543M30 124h528M74 130h145m240 1h113M102 142h441" stroke-width="1.35" fill="none"/>` : west ? '<path d="M47 120h320M30 124h314M74 130h145M23 142h319" stroke-width="1.35" fill="none"/>' : '<path d="M329 120h261M352 124h206M459 130h113M348 142h235" stroke-width="1.35" fill="none"/>'}
 <path d="M41 121q-10-12 2-13 4-15 15-3 11-2 11 16m120-1q-5-12 9-11 4-9 15 0 9-4 9 11m255 0q-6-10 4-10 6-14 15-3 6-9 11-1 10-5 15 12m-121 2q-3-15 8-12 6-10 14 1 11-2 10 11" fill="#212225"/>
 ${both ? '<path d="M102 135h441" stroke="#d83c23" stroke-width="2"/>' : ""}
 ${
   both || west
     ? `
 <g class="tramway" stroke-width="1.4" transform="translate(225 119)">
 <path d="M29 0l-7-8h16M-3 0H98q6 4 7 15H-9q0-7 6-15z" />
 ${tram}<path d="M-7 9h6V2h-2zm104 0h5l-4-7h-1z" fill="#202125"/>
 </g>`
     : ""
 }
 ${both ? `<path d="M61 145h14m14 4h22m406 1h11m25-6h18m8-16h10" stroke-width="1.5" />` : ""}
 </svg>`;
  }
  // Distinct portrait for each illustrated employee, with a continuous signature.
  function dossierPortrait(person) {
    return `<div class="artBust" aria-hidden="true">
 <svg class="artRays" viewBox="0 0 173 156" fill="none" stroke="var(--bar)" stroke-width="2.9" stroke-linecap="round">
 <path d="M124 38q6-10 9-16m2 24 16-10m-10 21 15-2"/>
 </svg>
 <img src="/illustrations/personnages/${ROSTER[person][1]}.svg" alt="" draggable="false">
 </div>`;
  }
  function loopingLine() {
    return `<svg class="dossierLine" aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 1000 65">
 <path pathLength="1" stroke="var(--bar)" stroke-linecap="round" stroke-width="2.35" vector-effect="non-scaling-stroke" fill="none" d="M-3 20C70 21 79 58 200 47S503 41 652 43C720 44 728 13 700 13S693 64 810 42Q927 19 1003 41"/>
 </svg>`;
  }

  // seven/journee.js

  Object.assign(icons, {
    history: "M3 11a9 9 0 1 1 2.3 7M3 5v6h6M12 7v5l3 2",
    person: "M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21q0-7 8-7t8 7",
    copy: "M5 15H3V3h12v2M8 8h13v13H8Z",
    tickAll: "M2 12l5 5L17 6m-7 8 3 3L23 6",
  });
  const weekNames = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];
  const longDay = (d) => weekNames[new Date(2026, 11, d).getDay()] + " " + d + " décembre";
  const weekDates = (d) => Array.from({ length: 5 }, (_, i) => Math.floor(d / 7) * 7 + i);
  const color = (p) => themes[p.type][3];
  const planFor = (person) =>
    data.find((p) => p.person === person && activePlan(p)) || data.find((p) => p.person === person);
  let dayPicked = NOW,
    assignee = "all",
    personFilter = "",
    dossier = null,
    logEntries = [],
    planDay = null,
    journey = 0;
  let returnPoint = null,
    morningIntro = true;
  const allSteps = () =>
    data
      .filter(activePlan)
      .flatMap((p) => ordered(p).map(({ t, i }) => ({ p, t, i })))
      .sort((a, b) => a.t.day - b.t.day);
  const mySteps = () => allSteps().filter(({ t }) => assignee === "all" || t.owner === +assignee);
  function resetBook() {
    dayPicked = NOW;
    assignee = "all";
    personFilter = "";
    logEntries = [];
    planDay = null;
    dossier = null;
    returnPoint = null;
    journey = 0;
  }
  function saveChanges() {
    if (!undoData || guide) return;
    const rows = [];
    for (const p of data) {
      const before = undoData.data.find((a) => a.id === p.id);
      if (!before) {
        rows.push({ id: p.id, body: "Création du parcours « " + nameOf(p) + " » pour le " + short(milestone(p).day) });
        continue;
      }
      if (leafPlan(p) && undoData.book.requests.find((r) => r.key === requestOf(p).key)?.state !== requestOf(p).state)
        rows.push({
          id: p.id,
          body: "Demande du " + period(requestOf(p)) + " · " + flagText(requestOf(p)),
          symbol: "sun",
        });
      p.steps.forEach((s, i) => {
        const prev = before.steps[i];
        const log = (body, symbol = "history") => rows.push({ id: p.id, i, body, symbol });
        if (!prev) {
          log("Ajout de l’étape « " + s.title + " » le " + short(s.day), "plus");
          return;
        }
        if (s.title !== prev.title) log("« " + prev.title + " » renommée « " + s.title + " »", "pen");
        if (prev.day !== s.day) log(s.title + " · du " + short(prev.day) + " au " + short(s.day), "calendar");
        if (Boolean(prev.fixed) !== Boolean(s.fixed) && prev.day === s.day)
          log(s.title + (s.fixed ? " · Date fixée" : " · Échéance de nouveau liée au parcours"), "calendar");
        if (prev.owner !== s.owner)
          log(s.title + " · " + worker(s.owner) + " prend le relais de " + worker(prev.owner), "users");
        if (prev.done !== s.done) {
          if (leafPlan(p) && s.label === "Validation") return;
          else log((s.done ? "Étape terminée · " : "Étape rouverte · ") + s.title, s.done ? "check" : "reset");
        }
      });
    }
    if (rows.length) logEntries.unshift({ rows, n: ++journey });
  }
  function teamControl() {
    return `<label class="teamSelect"><span class="overlap">${(assignee === "all" ? owners : [+assignee]).map((k) => portrait(k, 26)).join("")}</span>
 <span class="shortTeam" aria-hidden="true">${assignee === "all" ? "Équipe" : first(+assignee)}${icon("down")}</span>
 <select aria-label="Filtrer par responsable" id="teamSelect">${[["all", "Toute l’équipe"], ...owners.map((x) => [x, worker(x)])].map(([n, name]) => `<option value="${n}" ${String(n) === assignee ? "selected" : ""}>${name}</option>`).join("")}</select></label>`;
  }
  function wave(y, selected) {
    let path = "M-10 45";
    const heights = y.map((i, k) => i - (k === selected ? 4 : 0));
    heights.forEach((h, i) => {
      const prior = i === 0 ? 45 : heights[i - 1];
      path +=
        i === 0 ? ` C35 45 45 ${h} 100 ${h}` : ` C${i * 200 - 17} ${prior} ${i * 200 + 17} ${h} ${i * 200 + 100} ${h}`;
    });
    path += ` C974 ${heights[4]} 967 23 950 22 C933 21 945 57 1008 41`;
    return `<svg class="weekLine" viewBox="0 0 1000 80" preserveAspectRatio="none" fill="none" stroke="#d83c23" stroke-width="2.4" aria-hidden="true"><path vector-effect="non-scaling-stroke" pathLength="1" d="${path}"/></svg>`;
  }
  function weekPicker(items) {
    const week = weekDates(dayPicked),
      height = [42, 30, 49, 33, 45];
    const valid = week.filter((d) => d >= 1 && d <= 31);
    return `<section class="weekPicker" aria-label="Semaine de travail">
 <div class="weekTools row between">
 <div class="row"><button class="tool" aria-label="Semaine précédente" data-week="-1" ${week[0] < 1 ? "disabled" : ""}>${icon("left")}</button>
 <b>${valid[0]} – ${valid.at(-1)} décembre</b><button class="tool" aria-label="Semaine suivante" data-week="1" ${week.at(-1) > 31 ? "disabled" : ""}>${icon("right")}</button>
 ${dayPicked !== NOW ? '<button class="backToday" data-pick="15">Aujourd’hui</button>' : ""}</div>
 ${teamControl()}
 </div>
 <div class="weekDays">
 ${wave(height, week.indexOf(dayPicked))}
 ${week
   .map((d, i) => {
     const list = items.filter((o) => o.t.day === d);
     const employees = [...new Set(list.map((o) => o.p.person))];
     const pending = list.filter((o) => !o.t.done);
     const active = dayPicked === d;
     const title = list.map((x) => worker(x.p.person) + " · " + x.t.title + (x.t.done ? " (terminé)" : "")).join("\n");
     if (!DAYS.includes(d))
       return `<div class="closedDate"><span>${d === 0 ? "30 nov." : d === 25 ? "25 déc." : "1ᵉʳ jan."}</span></div>`;
     return `<button class="pickDay" data-pick="${d}" style="--lift:${height[i] - (active ? 4 : 0)}px" aria-pressed="${active}" aria-label="${longDay(d)}, ${pending.length} étape${pending.length === 1 ? "" : "s"} à faire" title="${esc(title || "Aucune échéance")}" ${d === NOW ? 'aria-current="date"' : ""}>
   <span class="dayStamp"><span>${dayName(d)}</span> <b>${d}</b></span>
   <span class="faceGroup ${!employees.length ? "restDay" : ""}">
    ${employees
      .slice(0, 3)
      .map((person) => {
        const done = !pending.some((o) => o.p.person === person);
        return `<span class="face${done ? " taskDone" : ""}">${portrait(person, 44)}${done ? "<i>" + icon("check") + "</i>" : ""}</span>`;
      })
      .join("")}${employees.length > 3 ? '<span class="overflowCount">+' + (employees.length - 3) + "</span>" : ""}
   </span>
  </button>`;
   })
   .join("")}</div>
 </section>`;
  }
  function dayTask({ p, t, i }, future = false) {
    return `<div class="dayTask ${color(p)} ${t.done ? "isDone" : ""}">
 ${future ? `<button class="taskDate" data-pick="${t.day}" aria-label="Voir le ${longDay(t.day).toLowerCase()}">${dayName(t.day)} ${t.day}</button>` : checkButton(p, i)}
 <button class="taskLink" data-file="${p.id}" ${canDefer(p, i) ? 'data-slide="' + p.id + ":" + i + '"' : ""} data-index="${i}">${portrait(p.person, 40)}
 <span><strong>${esc(t.title)}</strong><small>${worker(p.person)}<i></i><span>${nameOf(p)}</span></small></span></button>
 <button class="ownerPick" data-owner="${p.id}:${i}" aria-label="Responsable de l’étape ${esc(t.title)}, ${worker(t.owner)}" title="Changer de responsable">${portrait(t.owner, 25)}<span>${first(t.owner)}</span>${icon("down")}</button>
 ${canDefer(p, i) ? `<button class="grabTask" data-defer="${p.id}:${i}" data-slide="${p.id}:${i}" title="Glisser sur un jour ou choisir une date" aria-label="Déplacer la tâche ${esc(t.title)}">${icon("drag")}</button>` : '<span class="grabSpace"></span>'}
 </div>`;
  }
  function todayView() {
    const fields = mySteps();
    const tasks = fields.filter((o) => o.t.day === dayPicked).sort((a, b) => Number(a.t.done) - Number(b.t.done));
    const pending = tasks.filter((o) => !o.t.done);
    const ahead = fields.filter((o) => !o.t.done && o.t.day > dayPicked);
    const visible = tasks.filter((o) => filterDay === 0 || (filterDay === 1 ? !o.t.done : o.t.done));
    const intro = morningIntro;
    morningIntro = false;
    return `<div class="morning${intro ? " arrive" : ""}" style="--tram:${(dayPicked - 15) * 6}px">
 <div class="greeting">
 <div class="greetingType"><h2>Bonjour Claire<span>.</span></h2><p>${longDay(NOW)} 2026</p></div>
 ${skyline()}
 </div>
 ${weekPicker(fields)}
 <div class="dayLayout"><div class="todayList">
 <div class="row between dayHead"><h3>${longDay(dayPicked)}</h3><button class="inPlan" aria-label="Voir le planning" data-plan-day="${dayPicked}">${icon("timeline")}<span>Voir le planning</span></button></div>
 ${
   tasks.length
     ? `<div class="tabs dayTabs">${[
         ["Toutes", tasks.length],
         ["À faire", pending.length],
         ["Terminées", tasks.length - pending.length],
       ]
         .map(
           ([label, n], i) =>
             `<button data-queue="${i}" aria-pressed="${+filterDay === i}">${label}<span>${n}</span></button>`,
         )
         .join("")}</div>`
     : ""
 }
 <div class="taskFlow">${visible.map((o) => dayTask(o)).join("") || `<div class="quiet">${icon(filterDay === 2 ? "clock" : "tickAll")} ${!tasks.length ? "Aucune échéance ce jour-là." : filterDay === 2 ? "Aucune étape terminée." : "Tout est fait pour cette journée."}</div>`}</div>
 ${
   ahead.length
     ? `<div class="upNext"><h4>À suivre</h4>${ahead
         .slice(0, 3)
         .map((o) => dayTask(o, true))
         .join("")}</div>`
     : ""
 }
 </div>${requestReview()}</div>
 </div>`;
  }

  // six/carnet.js

  const fileRoute = (person) =>
    "#dossier-" + (["lea", "karim", "julie", "hugo", "ines"][person] || "salarie-" + person);
  const viewRoutes = {
    day: "#journee",
    timeline: "#espace",
    table: "#tableau",
    people: "#salaries",
    pay: "#paie",
    leave: "#absences",
  };
  const navLabel = () =>
    ({
      day: "Tableau de bord",
      timeline: "Parcours RH",
      table: "Tableau",
      people: "Salariés",
      pay: "Variables de paie",
      leave: "Congés et absences",
    })[view] || pageName(view);
  const matchKey = (s) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  const startingDate = (i) => (i === 0 || i > 4 ? startOf(i) + " décembre 2026" : profiles[i][3]);
  const mailOf = (i) => matchKey(worker(i)).replaceAll(" ", ".") + "@atelier.example";
  function dayTools() {
    return `<div class="row between pageTop">
 <h2 class="crumb">${icon("overview")} Tableau de bord</h2>
 <div class="row actions"><button data-op="dayTask" class="add" aria-label="Ajouter une tâche">${icon("plus")}<span>Ajouter une tâche</span></button>
 ${tool("expand", expanded ? "Fermer le plein écran" : "Agrandir", expanded ? "collapse" : "expand", "maximize")}</div></div>`;
  }
  function employeeList() {
    return `<div class="allPeople">
 <div class="directoryTools row between">
 <label class="inSearch">${icon("search")}<input type="search" value="${esc(personFilter)}" placeholder="Nom, poste, équipe…" id="personFilter" aria-label="Rechercher dans les salariés"></label>
 <span id="personCount" aria-live="polite"></span>
 </div>
 <div class="personLines">
 <div class="directoryHeader"><span>Salarié</span><span>Équipe</span><span>Contrat</span><span>Entrée</span><span>Parcours</span><span></span></div>
 ${profiles
   .map(([role, team, contract], idx) => {
     const p = planFor(idx),
       list = data.filter(activePlan).filter((o) => o.person === idx),
       pending = list.filter((o) => progress(o) < o.steps.length),
       label = !list.length
         ? "Aucun en cours"
         : pending.length === 0
           ? "Terminé"
           : pending.length === 1
             ? nameOf(pending[0])
             : pending.length + " en cours";
     return `<button class="directoryLine ${color(p)}" data-file="${p.id}" data-key="${matchKey([worker(idx), role, team, contract].join(" "))}">
 <span class="employeeFace">${portrait(idx, 51)}<span><b>${worker(idx)}</b><small>${role}</small></span></span>
 <span>${team}</span><span>${contract}</span><span>${startingDate(idx)}</span><span class="tracking">${label}</span>${icon("right")}
 </button>`;
   })
   .join("")}
 <p id="noMatch" hidden>Aucun salarié ne correspond à la recherche.</p>
 </div>
 </div>`;
  }
  function searchPeople() {
    const q = matchKey(personFilter.trim());
    let count = 0;
    $$(".directoryLine").forEach((el) => {
      el.hidden = !el.dataset.key.includes(q);
      if (!el.hidden) count++;
    });
    $("#personCount").textContent = count + " salarié" + (count === 1 ? "" : "s");
    $("#noMatch").hidden = !!count;
  }
  function fileTop(p) {
    const prev = (p.person + profiles.length - 1) % profiles.length,
      next = (p.person + 1) % profiles.length;
    return `<div class="pageTop dossierTop row between">
 <div class="row"><button class="fileBack" data-book="back" aria-label="Retour · ${returnPoint && !returnPoint.full ? "Accueil" : navLabel()}">${icon("left")} ${returnPoint && !returnPoint.full ? "Retour au site" : navLabel()}</button><span class="divider">/</span><span class="fileLabel">Fiche salarié</span></div>
 <div class="row browseFiles">
 <button class="tool" aria-label="Dossier précédent, ${worker(prev)}" title="${worker(prev)}" data-switch="${prev}">${icon("left")}</button>
 <span>${p.person + 1} / ${profiles.length}</span>
 <button class="tool" aria-label="Dossier suivant, ${worker(next)}" title="${worker(next)}" data-switch="${next}">${icon("right")}</button>
 <span class="rule"></span>${tool("home", "Retour à l’accueil du site", "collapse")}
 </div></div>`;
  }
  function activityTrail(p) {
    const entries = logEntries
      .map((b) => ({ ...b, rows: b.rows.filter((row) => get(row.id)?.person === p.person) }))
      .filter((b) => b.rows.length);
    const original = makeData().find((a) => a.person === p.person) || p;
    return `<section class="trail">
 <h3>Historique du dossier</h3>
 ${entries
   .map(
     (b, k) => `<div class="moment">
 <div><b>${k === 0 ? "Dernière modification" : "Modification précédente"}</b><small>Claire Laurent · Démo</small></div>
 <div>${b.rows.map((row) => `<p>${icon(row.symbol || "history")}${esc(row.body)}</p>`).join("")}</div>
 </div>`,
   )
   .join("")}
 <div class="moment"><div><b>État initial</b><small>Au début de la démo</small></div><div><p>${icon("flag")}${nameOf(original)} · ${milestone(original).label} le ${short(milestone(original).day)}</p>
 ${original.steps
   .filter((t) => t.done)
   .map((t) => `<p>${icon("check")}${t.label} · ${short(t.day)}</p>`)
   .join("")}</div></div>
 </section>`;
  }
  function personDetails(p) {
    const i = p.person;
    const [role, team, contract] = profiles[i];
    return `<div class="administrative">
 <section><div class="row between"><h3>Coordonnées</h3><button class="underline" data-six="docs:${i}">Documents</button></div>
 <dl><div><dt>Nom complet</dt><dd>${worker(i)}</dd></div><div><dt>E-mail professionnel</dt><dd>${mailOf(i)} <button data-book="copy" aria-label="Copier l’adresse e-mail" class="tool">${icon("copy")}</button></dd></div>
 <div><dt>Établissement</dt><dd>${esc(book.place)}</dd></div></dl></section>
 <section><div class="row between"><h3>Emploi</h3><button class="underline" data-six="editPerson:${i}">Modifier</button></div><dl><div><dt>Poste</dt><dd>${role}</dd></div><div><dt>Équipe</dt><dd>${team}</dd></div><div><dt>Contrat</dt><dd>${contract}</dd></div><div><dt>Date d’entrée</dt><dd>${startingDate(i)}</dd></div></dl></section>
 </div>`;
  }
  function selectedStep(p) {
    const i = dossier.i,
      t = p.steps[i];
    const pin = t.pin && canShift(p) && !t.done;
    const isDecision = leafPlan(p) && t.label === "Validation";
    const linkable = canShift(p) && !t.done && !t.pin && !t.independent && !milestone(p).done;
    const linkLabel = p.type === 0 ? "Liée à l’arrivée" : "Liée à la formation";
    const preview = pin && dossier.preview !== t.day && movePlan(p, dossier.preview);
    const date = pin ? dossier.preview : t.day;
    const available = pin ? DAYS.filter((d) => movePlan(p, d)) : [t.day];
    const count = preview && preview.filter((d, k) => d !== p.steps[k].day && i !== k).length;
    return `<section class="detailsSide" aria-label="Étape sélectionnée">
 <div class="stepTag">${icon(t.symbol)}<span>${esc(t.label)}</span></div>
 <h3>${esc(t.title)}</h3>
 <div class="decide">
 ${
   pin
     ? `<label class="moveDate"><span>${p.type === 0 ? "Date d’arrivée" : "Début de formation"}</span>
 <select id="future" aria-label="${p.type === 0 ? "Date d’arrivée" : "Début de formation"}">${dayChoices(available, date)}</select></label>`
     : `<div><span>${t.span > 1 ? "Période" : linkable ? "Date" : "Échéance"}</span><b>${t.span > 1 ? t.day + " au " + shift(t.day, t.span - 1) + " déc." : pretty(t.day)}</b></div>`
 }
 <div><span>Responsable</span><button class="ownerPick" aria-label="Changer le responsable, ${worker(t.owner)}" data-owner="${p.id}:${i}" ${preview ? "disabled" : ""}>${portrait(t.owner, 25)}${worker(t.owner)}${icon("down")}</button></div>
 ${linkable ? `<label class="moveDate"><span>Échéance</span><select id="pinRule" aria-label="Règle de décalage"><option value="auto" ${!t.fixed ? "selected" : ""}>${linkLabel}</option><option value="fixed" ${t.fixed ? "selected" : ""}>Date fixe</option></select></label>` : ""}
 </div>
 ${
   preview
     ? `<div class="previewShift"><h4>${count === 0 ? "Aucune autre date ne change" : count + " autre" + (count === 1 ? " date change" : "s dates changent")}</h4>
 ${ordered(p)
   .filter((o) => o.i !== i)
   .map(
     ({ t: x, i: j }) => `<div class="${preview[j] === x.day ? "same" : ""}"><span>${x.label}</span>
 ${preview[j] !== x.day ? `<del>${x.day} déc.</del><b>${preview[j]} déc.</b>` : `<span>${x.done ? "Terminé" : "Fixe"}</span><b>${x.day} déc.</b>`}</div>`,
   )
   .join("")}</div>
 <div class="endBtns"><button class="confirm" data-book="apply">Appliquer les dates</button><button data-book="discard">Annuler</button></div>`
     : `<p class="stepAdvice">${pin ? "Changez la date pour prévisualiser le décalage des étapes liées." : leafPlan(p) ? period(requestOf(p)) + " · " + countDays(need(requestOf(p))) + " · " + flagText(requestOf(p)) : t.done ? "Cette étape est terminée." : t.fixed && canShift(p) ? "Cette date reste fixe si le parcours se décale." : ""}</p>
 <div class="endBtns">
 ${isDecision && t.done ? '<button class="confirm" data-book="pay">Voir les variables de paie</button>' : ""}
 <button class="${isDecision && t.done ? "" : "confirm"}" data-check="${p.id}:${i}">${isDecision ? (t.done ? "Annuler la validation" : "Valider les congés") : t.done ? "Rouvrir l’étape" : "Marquer comme terminée"}</button>
 ${leafPlan(p) ? '<button data-six="request:' + requestOf(p).key + '">Voir la demande</button>' : !isDecision ? '<button class="editInFile" data-edit="' + i + '">' + icon("pen") + " Modifier</button>" : ""}</div>`
 }
 </section>`;
  }
  function personStory(p) {
    if (!activePlan(p)) {
      const q = requestOf(p);
      return `<section class="closedCase"><h3>${leaveKinds[q.kind]}</h3><p>${period(q)} · Demande ${flagText(q).toLowerCase()}</p>${q.response ? "<p>" + esc(q.response) + "</p>" : ""}<button class="textAction" data-six="request:${q.key}">Voir la demande ${icon("arrow")}</button></section>`;
    }
    const choices = data.filter(activePlan).filter((o) => o.person === p.person);
    const preview = movePlan(p, dossier.preview);
    return `<div class="fileSplit">
 <section class="runList">
 <div class="runTitle row between">
 ${choices.length > 1 ? `<select id="switchTrack" aria-label="Parcours du salarié">${choices.map((a) => `<option value="${a.id}" ${p.id === a.id ? "selected" : ""}>${nameOf(a)} · ${short(milestone(a).day)}</option>`).join("")}</select>` : `<h3>${nameOf(p)}</h3>`}
 ${meter(p)}</div>
 <div class="threadList">
 ${ordered(p)
   .map(
     ({ t, i }) => `<div class="threadItem ${i === dossier.i ? "mark" : ""} ${t.done ? "done" : ""}">
 ${checkButton(p, i)}
 <button data-thread="${i}" aria-pressed="${i === dossier.i}">
 <span class="taskBody"><b>${esc(t.title)}</b><small>${portrait(t.owner, 21)}${worker(t.owner)}</small></span>
 <time>${preview && preview[i] !== t.day ? `<del>${short(t.day)}</del><b>${short(preview[i])}</b>` : `${short(t.day)}`}</time>${icon("right")}
 </button>
 </div>`,
   )
   .join("")}
 </div>
 <button class="addStep" data-op="addStep">${icon("plus")}Ajouter une étape</button>
 </section>
 ${selectedStep(p)}
 </div>`;
  }
  function personFile(p) {
    const person = p.person,
      [role, team, contract] = profiles[person];
    const changes = logEntries.filter((b) => b.rows.some((row) => get(row.id)?.person === person)).length;
    const tabs = [
      ["story", "Parcours RH"],
      ["details", "Informations"],
      ["log", "Historique"],
    ];
    return `<article class="personFile ${themes[person % 5][3]}">
 <div class="jacket">
 ${loopingLine()}${dossierPortrait(person)}
 <div class="fileIdentity"><h2>${worker(person)}</h2><p>${role} · ${team}</p></div>
 <div class="job"><b>${contract} · ${esc(book.place)}</b><small>Entrée le ${startingDate(person)}</small></div>
 </div>
 <div class="fileNav tabs">${tabs.map(([key, title]) => `<button data-tab="${key}" aria-pressed="${dossier.tab === key}">${title}${key === "log" && changes ? " <span>" + changes + "</span>" : ""}</button>`).join("")}</div>
 <div class="fileContent ${color(p)}">${dossier.tab === "details" ? personDetails(p) : dossier.tab === "log" ? activityTrail(p) : personStory(p)}</div>
 </article>`;
  }
  function initDossier(p, index = null) {
    const active =
      canShift(p) && !milestone(p).done ? p.steps.findIndex((t) => t.pin) : p.steps.findIndex((t) => !t.done);
    const i = index == null ? (active < 0 ? 0 : active) : Number(index);
    dossier = { id: p.id, i, tab: "story", preview: milestone(p).day };
  }
  function openFile(id, index = null, initial = false) {
    const p = get(id);
    if (!p || guide) return;
    const from = dossier,
      source = document.activeElement;
    if (!from) {
      returnPoint = {
        full: expanded,
        scroll: window.scrollY,
        hash: initial ? viewRoutes[view] : location.hash,
        focus: drawer ? lastFocused : source,
      };
    }
    drawer = null;
    initDossier(p, index);
    if (!expanded) displayFull(true, false);
    else render();
    if (!initial) history[from ? "replaceState" : "pushState"]({ file: true }, "", fileRoute(p.person));
    window.scrollTo({ top: 0, behavior: "instant" });
    $(".fileBack")?.focus({ preventScroll: true });
    if (motionOK()) {
      const body = $(".personFile");
      body.classList.add("fileArrival");
      body.animate(
        [
          { transform: "translateX(15px)", opacity: 0.6 },
          { transform: "translateX(0)", opacity: 1 },
        ],
        { duration: 280, easing: "ease-out" },
      );
    }
  }
  function rememberElement(el) {
    if (!el || !el.dataset) return;
    const keys = [
      "file",
      "pick",
      "profile",
      "step",
      "view",
      "signal",
      "index",
      "thread",
      "tab",
      "op",
      "check",
      "queue",
      "owner",
      "planDay",
    ];
    const link = keys.filter((k) => el.dataset[k] != null);
    if (!link.length) return;
    return $$("button").find(
      (candidate) => link.every((k) => candidate.dataset[k] === el.dataset[k]) && candidate.getClientRects().length,
    );
  }
  function returnFromFile(useHistory = true) {
    if (!dossier) return;
    const point = returnPoint;
    if (useHistory && history.state?.file && point) {
      history.back();
      return;
    }
    dossier = null;
    drawer = null;
    returnPoint = null;
    if (point && !point.full) {
      displayFull(false, false);
      document.title = "RH Pilot — Gardez le fil.";
    } else render();
    if (useHistory) history.replaceState(null, "", point?.hash || viewRoutes[view]);
    window.scrollTo({ top: point?.scroll || 0, behavior: "instant" });
    rememberElement(point?.focus)?.focus({ preventScroll: true });
  }
  function seeDay(d) {
    dayPicked = +d;
    filterDay = 0;
    const old = $(".morning .tramway")?.getBoundingClientRect();
    const y = window.scrollY;
    render();
    const tram = $(".morning .tramway");
    if (motionOK() && old && tram && $(".skyline").getBoundingClientRect().width > 0) {
      const shift = old.left - tram.getBoundingClientRect().left;
      tram.animate(
        [
          {
            transform:
              "translate(" +
              (225 + (dayPicked - 15) * 6 + (shift * 600) / $(".skyline").getBoundingClientRect().width) +
              "px,119px)",
          },
          { transform: "translate(" + (225 + (dayPicked - 15) * 6) + "px,119px)" },
        ],
        { duration: 580, easing: "cubic-bezier(.15,.83,.3,1)" },
      );
      $(".todayList").animate(
        [
          { opacity: 0.55, transform: "translateY(4px)" },
          { opacity: 1, transform: "translateY(0)" },
        ],
        { duration: 250, easing: "ease-out" },
      );
    }
    window.scrollTo({ top: y, behavior: "instant" });
  }
  function seePlan(d) {
    planDay = +d;
    if (dayPicked !== +d) {
      dayPicked = +d;
      filterDay = 0;
    }
    if (!DAYS.slice(start, start + 9).includes(+d))
      start = Math.max(0, Math.min(DAYS.length - 9, DAYS.indexOf(+d) - 3));
    view = "timeline";
    selection = "all";
    drawer = null;
    dossier = null;
    if (expanded) {
      render(true);
      history.replaceState(null, "", viewRoutes.timeline);
    } else expand();
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  function openRoute() {
    if (routePublic()) return;
    const key = Object.keys(viewRoutes).find((k) => viewRoutes[k] === location.hash);
    const person = profiles.findIndex((_, i) => fileRoute(i) === location.hash);
    if (person !== -1) {
      if (!expanded) {
        view = "people";
        displayFull(true, false);
      }
      openFile(planFor(person).id, null, true);
      history.replaceState(null, "", location.hash);
      return;
    }
    if (key) {
      dossier = null;
      drawer = null;
      returnPoint = null;
      view = key;
      if (expanded) render();
      else displayFull(true, false);
    } else if (expanded) {
      dossier = null;
      drawer = null;
      returnPoint = null;
      view = "timeline";
      start = HOME;
      selection = "all";
      displayFull(false, false);
    }
  }

  function ownerList(signal) {
    const [id, index] = signal.split(":").map(Number),
      p = get(id),
      t = p.steps[index];
    showModal(
      "Confier cette étape",
      `<p>${esc(t.title)} · ${worker(p.person)}</p><div class="choices">${owners.map((i) => `<button data-assign="${signal}:${i}"><span class="row">${portrait(i, 33)} ${worker(i)}</span>${i === t.owner ? icon("check") : ""}</button>`).join("")}</div>`,
    );
  }
  function assign(signal) {
    const [id, i, owner] = signal.split(":").map(Number);
    modal.close();
    const p = get(id),
      step = p.steps[i];
    if (step.owner === owner) return;
    keepUndo();
    step.owner = owner;
    changed("Étape confiée à " + worker(owner) + ".");
  }
  function newDayTask() {
    const days = DAYS.filter((d) => d >= NOW);
    showModal(
      "Ajouter une tâche",
      `<form>
 <label>Intitulé<input autofocus name="name" required maxlength="65" placeholder="Ex. Commander le badge" pattern=".*\\S.*"></label>
 <label>Dossier et parcours<select name="plan">${data
   .filter(activePlan)
   .map(
     (p) =>
       `<option value="${p.id}">${worker(p.person)} · ${nameOf(p)}${p.id >= 5 ? " · " + short(milestone(p).day) : ""}</option>`,
   )
   .join("")}</select></label>
 <label>Responsable<select name="owner">${owners.map((i) => `<option value="${i}" ${assignee === String(i) ? "selected" : ""}>${worker(i)}</option>`).join("")}</select></label>
 <label>Échéance en décembre 2026<select name="day">${dayChoices(days, Math.max(dayPicked, NOW))}</select></label>
 <p class="error" role="alert"></p><button class="button">Ajouter à la journée</button></form>`,
      (values) => {
        const p = get(values.plan),
          d = +values.day;
        if (!values.name.trim()) return false;
        if (p.steps.some((t) => t.day <= d && shift(t.day, t.span - 1) >= d)) {
          $("#modal .error").textContent =
            "Ce parcours contient déjà une étape à cette date. Choisissez un autre jour ou un autre parcours.";
          return false;
        }
        keepUndo();
        p.steps.push({
          ...step("Tâche", values.name.trim(), d, "file", +values.owner),
          fixed: true,
          independent: true,
        });
        if (assignee !== "all") assignee = values.owner;
        dayPicked = d;
        filterDay = 0;
        changed("Tâche ajoutée le " + short(d) + " pour " + first(p.person) + ".");
      },
    );
    const dateField = $('#modal select[name="day"]');
    const avoidOverlap = () => {
      const plan = get($('#modal select[name="plan"]').value);
      Array.from(dateField.options).forEach(
        (o) => (o.disabled = plan.steps.some((t) => t.day <= +o.value && shift(t.day, t.span - 1) >= +o.value)),
      );
      if (!dateField.selectedOptions.length || dateField.selectedOptions[0].disabled) {
        const options = Array.from(dateField.options).filter((o) => !o.disabled);
        dateField.value = (options.find((o) => +o.value >= dayPicked) || options[0])?.value || "";
      }
      $("#modal form .button").disabled = !dateField.value;
      $("#modal .error").textContent = dateField.value ? "" : "Il ne reste aucun jour disponible dans ce parcours.";
    };
    $('#modal select[name="plan"]').onchange = avoidOverlap;
    avoidOverlap();
  }
  actions.dayTask = newDayTask;
  function fileInteraction(action) {
    if (action === "back") {
      returnFromFile();
      return;
    }
    if (action === "full") {
      const snap = drawer;
      if (snap) openFile(snap.id, snap.highlight);
      return;
    }
    if (action === "origin") {
      planDay = null;
      updateView("day");
      window.scrollTo({ top: 0, behavior: "instant" });
      return;
    }
    if (!dossier) return;
    const p = get(dossier.id);
    if (action === "apply") {
      reschedule(p, dossier.preview);
      $("#future")?.focus({ preventScroll: true });
      return;
    }
    if (action === "discard") {
      dossier.preview = milestone(p).day;
      refreshStory();
      return;
    }
    if (action === "pay") {
      updateView("pay");
      window.scrollTo({ top: 0, behavior: "instant" });
      return;
    }
    if (action === "copy") {
      const mail = mailOf(p.person);
      if (!navigator.clipboard) {
        message(mail);
        return;
      }
      navigator.clipboard.writeText(mail).then(
        () => message("Adresse copiée."),
        () => message(mail),
      );
    }
  }
  function refreshStory(focus = "") {
    const section = $(".fileContent"),
      p = get(dossier.id);
    section.innerHTML = personStory(p);
    if (focus) $(focus)?.focus({ preventScroll: true });
  }
  function focusDetail() {
    if (small()) $(".detailsSide")?.scrollIntoView({ block: "nearest", behavior: motionOK() ? "smooth" : "instant" });
  }
  function newClick(el) {
    const d = el.dataset;
    if (d.book) {
      fileInteraction(d.book);
      return true;
    }
    if (d.defer) {
      chooseDueDate(d.defer);
      return true;
    }
    if (d.file != null) {
      openFile(+d.file, d.index);
      return true;
    }
    if (d.switch != null) {
      openFile(planFor(+d.switch).id);
      return true;
    }
    if (d.owner) {
      ownerList(d.owner);
      return true;
    }
    if (d.assign) {
      assign(d.assign);
      return true;
    }
    if (d.pick != null || d.week != null) {
      let day = d.pick != null ? +d.pick : Math.min(31, Math.max(1, dayPicked + 7 * Number(d.week)));
      if (day === 25) day = 24;
      seeDay(day);
      if (d.week != null) rememberElementWeek(d.week);
      else $(".pickDay[aria-pressed=true]")?.focus({ preventScroll: true });
      return true;
    }
    if (d.queue != null) {
      filterDay = Number(d.queue);
      render();
      rememberElement(el)?.focus({ preventScroll: true });
      return true;
    }
    if (d.planDay != null) {
      seePlan(d.planDay);
      return true;
    }
    if (d.tab && dossier) {
      dossier.tab = d.tab;
      dossier.preview = milestone(get(dossier.id)).day;
      render();
      rememberElement(el)?.focus({ preventScroll: true });
      return true;
    }
    if (d.thread != null && dossier) {
      dossier.i = +d.thread;
      dossier.preview = milestone(get(dossier.id)).day;
      refreshStory('[data-thread="' + d.thread + '"]');
      focusDetail();
      return true;
    }
    return false;
  }
  function rememberElementWeek(v) {
    $('.weekTools [data-week="' + v + '"]:not(:disabled)')?.focus({ preventScroll: true });
  }
  listen(doc, "change", (e) => {
    const target = e.target;
    if (target.id === "teamSelect") {
      assignee = target.value;
      filterDay = 0;
      render();
      $("#teamSelect").focus({ preventScroll: true });
    }
    if (target.id === "future" && dossier) {
      dossier.preview = +target.value;
      refreshStory("#future");
      focusDetail();
    }
    if (target.id === "pinRule" && dossier) {
      const task = get(dossier.id).steps[dossier.i];
      keepUndo();
      task.fixed = target.value === "fixed";
      changed(
        task.fixed ? "La date de cette étape est fixée." : "Cette étape suivra le prochain décalage du parcours.",
      );
      $("#pinRule")?.focus({ preventScroll: true });
    }
    if (target.id === "switchTrack") openFile(+target.value);
  });
  listen(doc, "input", (e) => {
    if (e.target.id === "personFilter") {
      personFilter = e.target.value;
      searchPeople();
    }
  });

  // six/deplacer.js

  // A drag and the keyboard date picker share the same scheduling constraints.
  function possibleDays(p, index, includeCurrent = false) {
    const task = p.steps[index];
    const available = DAYS.filter((day) => {
      if (includeCurrent && task.day === day) return true;
      if (day < NOW || day === task.day) return false;
      if (
        !task.independent &&
        p.steps.some(
          (other, i) =>
            !other.independent &&
            ((i < +index && shift(other.day, other.span - 1) >= day) || (i > +index && other.day <= day)),
        )
      )
        return false;
      return !p.steps.some((other, i) => i !== +index && day >= other.day && day <= shift(other.day, other.span - 1));
    });
    return available;
  }
  function canDefer(p, index) {
    const t = p.steps[index];
    return !t.done && !t.pin && possibleDays(p, index).length > 0;
  }
  function moveTask(p, index, day) {
    if (!canDefer(p, index) || !possibleDays(p, index).includes(day)) return;
    keepUndo();
    const task = p.steps[index];
    task.day = day;
    task.fixed = true;
    dayPicked = day;
    filterDay = 0;
    changed("« " + task.title + " » déplacée au " + short(day));
    const item = $('.taskFlow [data-slide="' + p.id + ":" + index + '"]');
    if (!item) return;
    if (motionOK())
      item.closest(".dayTask").animate([{ backgroundColor: "#ffede1" }, { backgroundColor: "transparent" }], {
        duration: 1060,
        easing: "ease-out",
      });
    item.focus({ preventScroll: true });
  }
  function chooseDueDate(key) {
    const [id, i] = key.split(":").map(Number),
      p = get(id),
      t = p.steps[i];
    const dates = possibleDays(p, i);
    if (!canDefer(p, i)) return;
    showModal(
      "Déplacer la tâche",
      `<form>
 <div class="row assignTitle">${portrait(p.person, 40)}<span><b>${esc(t.title)}</b><small>${worker(p.person)} · ${pretty(t.day)}</small></span></div>
 <label>Nouvelle échéance<select name="date" autofocus>${dayChoices(dates, dates.find((d) => d > t.day) || dates[0])}</select></label>
 ${canShift(p) ? "<p>Cette date restera fixe si le reste du parcours est décalé.</p>" : ""}
 <button class="button">Déplacer</button></form>`,
      (value) => moveTask(p, i, Number(value.date)),
    );
  }
  let connecting = null;
  function createThread() {
    const sheet = document.createElement("div");
    sheet.className = "dragThread";
    sheet.setAttribute("aria-hidden", "true");
    sheet.innerHTML = '<svg><path class="halo"/><path class="threadInk"/><circle r="5.5"/></svg><span></span>';
    host.appendChild(sheet);
    return sheet;
  }
  function updateThread(e) {
    const c = connecting;
    const x = e.clientX,
      y = e.clientY;
    const hovered = document.elementFromPoint(x, y)?.closest(".pickDay");
    c.buttons.forEach((item) =>
      item.classList.toggle("receiving", item === hovered && item.classList.contains("receivable")),
    );
    const day = Number(hovered?.dataset.pick);
    c.to = c.allowed.includes(day) ? day : null;
    const stamp = hovered?.querySelector(".faceGroup")?.getBoundingClientRect();
    const finishX = stamp && c.to ? stamp.left + stamp.width / 2 : x,
      finishY = stamp && c.to ? stamp.top + stamp.height / 2 : y;
    const dx = finishX - c.x,
      dy = finishY - c.y;
    const curve = `M${c.x} ${c.y} C${c.x + dx * 0.13 + 30} ${c.y + dy * 0.68} ${finishX - dx * 0.09 - 34} ${finishY - dy * 0.48} ${finishX} ${finishY}`;
    c.layer.querySelectorAll("path").forEach((path) => path.setAttribute("d", curve));
    const ring = c.layer.querySelector("circle");
    ring.setAttribute("cx", finishX);
    ring.setAttribute("cy", finishY);
    const tag = c.layer.querySelector("span");
    tag.textContent = c.to ? "Le " + pretty(c.to) : day ? "Date indisponible" : "Déposer sur un jour";
    tag.style.left = Math.max(77, Math.min(innerWidth - 77, x)) + "px";
    tag.style.top = Math.max(6, y - 51) + "px";
  }
  function finishThread(e, submit) {
    const c = connecting;
    if (!c || (e?.pointerId != null && c.pointer !== e.pointerId)) return;
    connecting = null;
    if (!c.layer) return;
    c.layer.remove();
    host.classList.remove("connecting");
    c.buttons.forEach((el) => el.classList.remove("receivable", "receiving", "unavailable"));
    c.row.classList.remove("inTransit");
    if (c.source.hasPointerCapture(c.pointer)) c.source.releasePointerCapture(c.pointer);
    const swallow = (event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    listen(doc, "click", swallow, { once: true, capture: true });
    setTimeout(() => document.removeEventListener("click", swallow, true), 95);
    if (submit && c.to) moveTask(c.p, c.index, c.to);
    else if (submit) message("Déplacement annulé. La date reste inchangée.");
  }
  listen($("#workspace"), "pointerdown", (e) => {
    const source = e.target.closest("[data-slide]");
    if (!source || e.button !== 0 || guide || connecting || dossier || view !== "day") return;
    if (e.pointerType === "touch" && !source.dataset.defer) return;
    const [id, index] = source.dataset.slide.split(":").map(Number);
    const p = get(id),
      allowed = possibleDays(p, index);
    const buttons = $$(".pickDay");
    if (!buttons.some((btn) => allowed.includes(+btn.dataset.pick))) return;
    connecting = {
      x: e.clientX,
      y: e.clientY,
      p,
      index,
      source,
      allowed,
      pointer: e.pointerId,
      buttons,
      row: source.closest(".dayTask"),
      to: null,
    };
  });
  listen(
    doc,
    "pointermove",
    (e) => {
      const c = connecting;
      if (!c || e.pointerId !== c.pointer) return;
      if (!c.layer) {
        if (Math.hypot(e.clientX - c.x, e.clientY - c.y) < 6) return;
        c.source.setPointerCapture(e.pointerId);
        c.row.classList.add("inTransit");
        c.layer = createThread();
        host.classList.add("connecting");
        c.buttons.forEach((btn) =>
          btn.classList.add(c.allowed.includes(+btn.dataset.pick) ? "receivable" : "unavailable"),
        );
      }
      e.preventDefault();
      updateThread(e);
    },
    { passive: false },
  );
  listen(doc, "pointerup", (e) => finishThread(e, true));
  listen(doc, "pointercancel", (e) => finishThread(e, false));
  listen(
    doc,
    "keydown",
    (e) => {
      if (e.key === "Escape" && connecting) {
        e.preventDefault();
        e.stopImmediatePropagation();
        finishThread(null, false);
      }
    },
    true,
  );
  listen(win, "blur", () => finishThread(null, false));
  listen(win, "resize", () => finishThread(null, false));

  // six/model.js

  // A single local company shared by the demo workspaces.
  const versionKey = "rhp-public-demo-7",
    starterNames = ROSTER.slice(0, 5),
    starterProfiles = structuredClone(profiles);
  const leaveKinds = ["Congés payés", "RTT", "Congé sans solde"];
  const kinds = [
    "Prime",
    "Heures complémentaires",
    "Titres-restaurant",
    "Transport",
    "Heures supplémentaires",
    "Remboursement de frais",
  ];
  const units = ["€", "h", "titres", "abonnement", "h", "€"];
  const sets = () => ({
    org: "Atelier & Co",
    place: "Montpellier",
    limit: 2,
    notice: 2,
    chair: 2,
    requests: [{ key: 2, person: 2, a: 21, b: 24, kind: 0, state: "wait", reason: "", response: "" }],
    values: [
      { key: 1, person: 1, kind: 2, n: 17, memo: "Décembre" },
      { key: 2, person: 4, kind: 3, n: 1, memo: "Décembre" },
      { key: 3, person: 3, kind: 1, n: 3, memo: "14 au 18 décembre" },
    ],
    reviewed: [],
    notes: [],
    extra: [],
    next: 10,
  });
  let book = sets(),
    focusRequest = 2,
    absenceTab = "wait",
    portalTab = "mine",
    payFilter = "all",
    docWho = "all",
    monthPick = 15,
    monthFilter = "all",
    localOK = true;
  const statuses = { wait: "En attente", yes: "Acceptée", no: "Refusée", withdraw: "Retirée" };
  const req = (id) => book.requests.find((q) => q.key === +id);
  const pendingRequests = () => book.requests.filter((q) => q.state === "wait");
  const leafPlan = (p) => p.id === 2 || p.leaveRef != null;
  const requestOf = (p) => req(p.id === 2 ? 2 : p.leaveRef);
  const activePlan = (p) => !leafPlan(p) || guide || !["no", "withdraw"].includes(requestOf(p)?.state);
  const currentStaff = () => profiles.map((a, i) => i);
  const need = (entry) => DAYS.filter((d) => d >= entry.a && d <= entry.b).length;
  const period = (q) => (q.a === q.b ? q.a + " décembre" : q.a + " au " + q.b + " décembre");
  const countDays = (n) => n + " jour" + (n > 1 ? "s" : "");
  const startOf = (i) => {
    const p = data.find((a) => a.person === i && a.type === 0);
    return p ? milestone(p).day : 1;
  };
  const baseDays = (i, k) => (k === 1 ? (i === 0 || i > 4 ? 0 : 3) : i === 0 || i > 4 ? 0 : [0, 9, 12, 8, 17][i]);
  const usedDays = (i, k, state) =>
    book.requests.filter((q) => q.person === i && q.kind === k && q.state === state).reduce((n, q) => n + need(q), 0);
  const leftDays = (i, k = 0) => baseDays(i, k) - usedDays(i, k, "yes");
  const inRange = (a, b) => a.a <= b.b && a.b >= b.a;
  const inDecember = (d) => DAYS.includes(d) && d >= NOW;
  const safeWord = (s, n = 70) =>
    String(s || "")
      .trim()
      .replace(/[<>"&\u0000-\u001f]/g, (c) => (c === "&" ? "et" : ""))
      .slice(0, n)
      .trim();
  const flagText = (q) => statuses[q.state] || "";
  function listOptions(list, value) {
    return list
      .map(
        ([k, label]) => `<option value="${k}" ${String(k) === String(value) ? "selected" : ""}>${esc(label)}</option>`,
      )
      .join("");
  }
  function whoOptions(value, all = false) {
    return listOptions(
      [...(all ? [["all", "Tous les salariés"]] : []), ...currentStaff().map((i) => [i, worker(i)])],
      value,
    );
  }
  const kindOptions = (arr, n) =>
    listOptions(
      arr.map((k, i) => [i, k]),
      n,
    );
  function leaveProblems(q, arming = false) {
    const others = book.requests.filter((x) => x.key !== q.key && ["yes", "wait"].includes(x.state));
    const fail = [],
      warn = [];
    if (!inDecember(q.a) || !inDecember(q.b) || q.b < q.a) fail.push("Choisissez deux jours ouvrés dans l’ordre.");
    if (q.a < startOf(q.person)) fail.push("La période commence avant l’entrée du salarié.");
    if (others.some((x) => x.person === q.person && inRange(q, x)))
      fail.push("Une demande existe déjà pour cette période.");
    if (q.kind !== 2 && need(q) > leftDays(q.person, q.kind) - (arming ? 0 : usedDays(q.person, q.kind, "wait")))
      fail.push("Le solde disponible ne couvre pas cette demande.");
    if (DAYS.indexOf(q.a) - DAYS.indexOf(NOW) < book.notice)
      warn.push("Le délai de prévenance de " + countDays(book.notice) + " n’est pas respecté.");
    const busy = DAYS.filter(
      (d) =>
        d >= q.a && d <= q.b && others.filter((x) => x.state === "yes" && x.a <= d && x.b >= d).length >= book.limit,
    );
    if (busy.length) fail.push("Le nombre maximal d’absents serait dépassé le " + busy.join(", ") + " décembre.");
    const overlaps = others.filter((x) => x.person !== q.person && inRange(x, q));
    if (overlaps.length)
      warn.push(
        view === "portal"
          ? "Une autre absence est prévue ou demandée sur ces dates."
          : overlaps
              .map(
                (x) =>
                  worker(x.person) +
                  (x.state === "yes" ? " sera en congé" : " a une demande en attente") +
                  (x.a === x.b ? " le " : " du ") +
                  period(x) +
                  ".",
              )
              .join(" "),
      );
    const appointments = data.filter(
      (p) =>
        p.person === q.person &&
        !leafPlan(p) &&
        !milestone(p).done &&
        inRange(q, { a: milestone(p).day, b: shift(milestone(p).day, milestone(p).span - 1) }),
    );
    for (const p of appointments)
      warn.push(
        milestone(p).label + " le " + milestone(p).day + " décembre. Vérifiez cette échéance avant de confirmer.",
      );
    return { fail, warn };
  }
  function syncRoster() {
    ROSTER.splice(0, ROSTER.length, ...starterNames);
    profiles.splice(0, profiles.length, ...structuredClone(starterProfiles));
    book.extra.forEach((s, i) => {
      const addedPortraits = [
        ["blazer-debout", 1.72, 50, 1],
        ["voile-debout", 1.87, 51, 2],
        ["casquette-debout", 1.6, 52, 1],
      ];
      const photo = starterNames[i % 5].slice();
      if (i < addedPortraits.length) photo.splice(1, 4, ...addedPortraits[i]);
      photo[0] = s.name;
      ROSTER.push(photo);
      profiles.push([s.role, s.team, s.contract, s.day + " décembre 2026"]);
    });
    for (const s of book.contacts || []) {
      profiles[s.i][0] = s.role;
      profiles[s.i][1] = s.team;
    }
  }
  function saveLocal() {
    if (guide) return;
    try {
      sessionStorage.setItem(versionKey, JSON.stringify({ book, data, logEntries, journey, interacted }));
    } catch {
      localOK = false;
    }
  }
  function loadLocal() {
    try {
      const rec = JSON.parse(sessionStorage.getItem(versionKey));
      if (rec?.data?.length >= 5 && rec?.book?.requests?.some((q) => q.key === 2)) {
        ({ book, data, logEntries, journey, interacted } = rec);
        syncRoster();
        focusRequest = (pendingRequests()[0] || book.requests[0]).key;
        absenceTab = pendingRequests().length ? "wait" : "all";
      }
    } catch {
      localOK = false;
    }
  }
  function resetCompany() {
    book = sets();
    syncRoster();
    focusRequest = 2;
    absenceTab = "wait";
    portalTab = "mine";
    payFilter = "all";
    docWho = "all";
    monthPick = 15;
    monthFilter = "all";
    firstVisible = 9;
    morningIntro = true;
  }
  function createPerson(v) {
    const name = safeWord(v.name, 50),
      role = safeWord(v.role, 60),
      team = safeWord(v.team, 35),
      day = Number(v.day);
    if (!name || !role || !team || !inDecember(day) || day < 17)
      return "Renseignez le nom, le poste, l’équipe et une date.";
    if (currentStaff().some((i) => matchKey(worker(i)) === matchKey(name)))
      return "Ce nom figure déjà dans l’annuaire de démo.";
    keepUndo();
    const i = profiles.length;
    book.extra.push({ name, role, team, day, contract: v.contract === "CDD" ? "CDD" : "CDI" });
    syncRoster();
    const p = {
      id: data.length,
      person: i,
      type: 0,
      steps: [
        step("Préparation", "Préparer le dossier", shift(day, -2), "file", owners[0]),
        step("Accès", "Créer les accès", shift(day, -1), "key", owners[1]),
        step("Arrivée", "Accueillir " + first(i), day, "flag", owners[0], false, true),
      ],
    };
    data.push(p);
    personFilter = "";
    selection = "all";
    interacted = true;
    saveChanges();
    render();
    openFile(p.id);
    message("Dossier créé pour " + name + ".", true);
  }
  function submitRequest(q) {
    const { fail } = leaveProblems(q);
    if (fail.length) return fail.join(" ");
    keepUndo();
    q.key = book.next++;
    q.state = "wait";
    q.response = "";
    book.requests.unshift(q);
    const day = q.a;
    const s = step(
      leaveKinds[q.kind],
      leaveKinds[q.kind] + " de " + first(q.person),
      day,
      "sun",
      owners[0],
      false,
      true,
      need(q),
    );
    const steps =
      day > NOW ? [step("Validation", "Examiner la demande de " + first(q.person), NOW, "check", owners[0]), s] : [s];
    data.push({ id: data.length, leaveRef: q.key, person: q.person, type: 2, steps });
    focusRequest = q.key;
    absenceTab = "wait";
    portalTab = "mine";
    changed("Demande déposée. Claire peut la consulter dans les congés.");
  }
  function decide(id, state, response = "") {
    const q = req(id);
    if (!q || q.state === state || (q.state !== "wait" && !(q.state === "yes" && state === "wait"))) return;
    if (state === "yes") {
      const errors = leaveProblems(q, true).fail;
      if (errors.length) {
        message(errors[0]);
        return errors[0];
      }
    }
    keepUndo();
    const p = data.find((a) => leafPlan(a) && requestOf(a) === q);
    q.state = state;
    q.response = response.trim();
    if (p) {
      const decision = p.steps.find((t) => t.label === "Validation");
      if (decision) decision.done = state === "yes";
      if (state !== "yes") milestone(p).done = false;
    }
    book.reviewed = book.reviewed.filter((key) => key !== "a" + id);
    focusRequest = q.key;
    if (view === "leave") absenceTab = state === "wait" ? "wait" : "all";
    changed(
      state === "yes"
        ? "Congés validés dans la démo. Les variables restent à vérifier avant la remise."
        : state === "no"
          ? "Réponse disponible dans l’espace salarié."
          : state === "withdraw"
            ? "Demande retirée."
            : "Demande remise en attente.",
    );
  }
  function newAbsence(person = book.chair, from = null, to = null) {
    const d =
      DAYS.find(
        (day) =>
          day >= Math.max(NOW + 1, startOf(person)) &&
          !book.requests.some(
            (q) => ["yes", "wait"].includes(q.state) && q.person === person && q.a <= day && q.b >= day,
          ),
      ) || NOW;
    const html = `<form id="timeOff"><label>Salarié<select name="who" ${view === "portal" ? "disabled" : ""}>${whoOptions(person)}</select></label>
 <label>Type d’absence<select name="type">${kindOptions(leaveKinds, leftDays(person) > 0 ? 0 : 2)}</select></label>
 <div class="formPair"><label>Premier jour<select name="a">${dayChoices(DAYS.filter(inDecember), from || d)}</select></label>
 <label>Dernier jour inclus<select name="b">${dayChoices(DAYS.filter(inDecember), to || d)}</select></label></div>
 <div id="calcLeave" aria-live="polite"></div>
 <label>Message à Claire (facultatif)<input maxlength="150" name="memo" placeholder="Indication pour l’équipe"></label>
 <p class="error" role="alert"></p><button class="button">Déposer la demande</button></form>`;
    function read() {
      const f = $("#timeOff").elements;
      return { person: +f.who.value, kind: +f.type.value, a: +f.a.value, b: +f.b.value, reason: f.memo.value.trim() };
    }
    showModal("Demande de congé", html, () => {
      const result = submitRequest(read());
      if (result) {
        $("#timeOff .error").textContent = result;
        return false;
      }
    });
    const refresh = (e) => {
      const f = $("#timeOff").elements;
      if (e?.target === f.who) {
        const i = +f.who.value;
        f.type.value = leftDays(i) > 0 ? "0" : "2";
        if (+f.a.value < startOf(i)) f.a.value = f.b.value = String(startOf(i));
      }
      if (e?.target === f.a && +f.a.value > +f.b.value) f.b.value = f.a.value;
      const q = read(),
        { fail, warn } = leaveProblems(q);
      $("#calcLeave").innerHTML =
        `<b>${countDays(need(q))} à décompter</b>${q.kind !== 2 ? " · Solde disponible de " + countDays(leftDays(q.person, q.kind) - usedDays(q.person, q.kind, "wait")) : ""}${warn.map((line) => "<p>" + esc(line) + "</p>").join("")}`;
      $("#timeOff .error").textContent = fail.join(" ");
      $("#timeOff .button").disabled = !!fail.length;
    };
    $("#timeOff").onchange = refresh;
    refresh();
  }
  function reviewRequest(id) {
    const q = req(id);
    showModal(
      "Refuser la demande",
      `<form><p>${worker(q.person)} · ${period(q)}</p><label>Motif visible par le salarié<input name="reason" required pattern=".*\\S.*" autofocus maxlength="180"></label>
 <p class="error"></p><button class="button">Confirmer le refus</button></form>`,
      (v) => {
        if (!v.reason.trim()) return false;
        decide(id, "no", v.reason);
      },
    );
  }
  function editPerson(person) {
    const [role, team] = profiles[person];
    showModal(
      "Modifier le poste",
      `<form><p>${worker(person)}</p><label>Poste<input required name="role" maxlength="60" value="${esc(role)}"></label><label>Équipe<input required name="team" maxlength="35" value="${esc(team)}"></label><p class="error"></p><button class="button">Enregistrer</button></form>`,
      (v) => {
        const title = safeWord(v.role, 60),
          dept = safeWord(v.team, 35);
        if (!title || !dept) {
          $("#modal .error").textContent = "Poste et équipe obligatoires.";
          return false;
        }
        keepUndo();
        book.contacts = (book.contacts || []).filter((s) => s.i !== person);
        book.contacts.push({ i: person, role: title, team: dept });
        syncRoster();
        logEntries.unshift({
          rows: [{ id: planFor(person).id, body: "Poste mis à jour · " + title + " · " + dept, symbol: "pen" }],
          n: ++journey,
        });
        changed("Poste et équipe mis à jour.");
      },
    );
  }
  function hirePerson() {
    showModal(
      "Nouvelle embauche",
      `<form><p>Utilisez des renseignements fictifs.</p>
 <label>Prénom et nom<input name="name" required maxlength="50" placeholder="Ex. Camille Vidal" autofocus></label>
 <label>Poste<input name="role" required maxlength="60" placeholder="Ex. Responsable de boutique"></label>
 <label>Équipe<input name="team" required maxlength="35" placeholder="Ex. Ventes"></label>
 <div class="formPair"><label>Contrat<select name="contract"><option>CDI</option><option>CDD</option></select></label>
 <label>Arrivée<select name="day">${dayChoices(
   DAYS.filter((d) => d >= 17),
   22,
 )}</select></label></div>
 <p>Le dossier et les accès seront planifiés avant l’arrivée.</p><p class="error" role="alert"></p>
 <button class="button">Créer le dossier</button></form>`,
      (v) => {
        const err = createPerson(v);
        if (err) {
          $("#modal .error").textContent = err;
          return false;
        }
      },
    );
  }
  function reuseCompany() {
    const s = JSON.stringify(book);
    return JSON.parse(s);
  }

  // six/presence.js

  // A single date line for the request preview and the full attendance sheet.
  let firstVisible = 9,
    bandDrag = null;
  const attends = (i, d) => startOf(i) <= d;
  const offAt = (i, d) =>
    book.requests.find((q) => q.person === i && ["yes", "wait"].includes(q.state) && q.a <= d && d <= q.b);
  function dayCount(d, proposed = null) {
    const eligible = currentStaff().filter((i) => attends(i, d));
    const off = eligible.filter((i) => {
      const q = offAt(i, d);
      return q && (q.state === "yes" || proposed === q);
    });
    return { active: eligible.filter((i) => !off.includes(i)), off, total: eligible.length };
  }
  function previewTeam(q) {
    if (!q || !["wait", "yes"].includes(q.state)) return "";
    const simulation = q.state === "wait";
    const days = DAYS.filter((d) => d >= q.a && d <= q.b);
    const counts = days.map((d) => ({ d, ...dayCount(d, q) }));
    const low = counts.reduce((min, x) => (x.active.length < min.active.length ? x : min));
    const constant = counts.every(
      (x) => x.active.join(",") === low.active.join(",") && x.off.join(",") === low.off.join(","),
    );
    const other = low.off.filter((i) => i !== q.person);
    return `<section class="teamPeek"><div class="row between"><h3>${simulation ? "Si vous validez" : "Présences prévues"}</h3><button data-six="presence:${low.d}" class="textAction">Détail ${icon("arrow")}</button></div>
 <div class="peekLine">${loopingLine()}<span>${low.active
   .slice(0, 5)
   .map((i) => portrait(i, 42))
   .join("")}${low.active.length > 5 ? "<b>+" + (low.active.length - 5) + "</b>" : ""}</span>
 <b>${low.active.length} <small>sur ${low.total}</small></b></div>
 <p>${constant && days.length > 1 ? "Effectif prévu du " + period(q) : "Effectif prévu le " + low.d + " décembre" + (days.length > 1 ? ", jour le moins couvert de la période" : "")}.${other.length ? " Autre absence prévue pour " + other.map((i) => worker(i)).join(", ") + "." : ""}</p>
 </section>`;
  }
  const scheduleTabs = () =>
    `<div class="tabs sixTabs calendarTabs"><button data-view="calendar" aria-pressed="${view === "calendar"}">${icon("calendar")}Mois</button><button data-view="attendance" aria-pressed="${view === "attendance"}">${icon("users")}Présences</button></div>`;
  const numDays = () => (small() ? 5 : narrow() ? 7 : 9);
  function openAttendance(day = monthPick) {
    const d = DAYS.includes(day) ? day : NOW;
    firstVisible = Math.max(0, Math.min(DAYS.length - numDays(), DAYS.indexOf(d) - 1));
    monthPick = d;
    goTo("attendance");
  }
  function attendanceView() {
    const count = numDays(),
      offset = Math.min(firstVisible, DAYS.length - count),
      days = DAYS.slice(offset, offset + count);
    const dayCircles = days.map((d) => dayCount(d));
    const periodTools = `<div class="row pager"><button class="tool" aria-label="Jours précédents" data-six="jump:-1" ${offset === 0 ? "disabled" : ""}>${icon("left")}</button>
 <b>${days[0]} – ${days.at(-1)} déc.</b>
 <button class="tool" aria-label="Jours suivants" data-six="jump:1" ${offset === DAYS.length - count ? "disabled" : ""}>${icon("right")}</button></div>`;
    const cell = (i, d, j) => {
      const q = offAt(i, d),
        before = !attends(i, d),
        start = q && (d === q.a || j === 0),
        end = q && (d === q.b || j === count - 1);
      const marker = data.find(
        (p) =>
          p.person === i &&
          !leafPlan(p) &&
          milestone(p).day <= d &&
          shift(milestone(p).day, milestone(p).span - 1) >= d,
      );
      const word = before
        ? "Avant l’arrivée"
        : q
          ? leaveKinds[q.kind] + " · " + flagText(q)
          : marker
            ? milestone(marker).label
            : "Présence prévue";
      const name = esc(worker(i) + " · " + short(d) + " · " + word);
      const act = before
        ? "disabled"
        : q
          ? 'data-six="request:' + q.key + '"'
          : marker
            ? 'data-file="' + marker.id + '"'
            : 'data-slot="' + i + ":" + d + '"';
      const state = before
        ? "prehire"
        : q
          ? "offSlot " + q.state + (start ? " startSlot" : "") + (end ? " endSlot" : "")
          : marker
            ? "eventSlot " + color(marker)
            : "freeSlot";
      return `<button class="rosterCell ${state} ${d === monthPick ? "lookAt" : ""}" title="${name}" aria-label="${name}" ${act}>${before ? "" : q ? `<span>${start ? icon(q.state === "yes" ? "sun" : "clock") : "<i></i>"}</span>` : marker ? `<span>${icon(milestone(marker).symbol)}<small>${marker.type === 1 ? "Essai" : milestone(marker).label}</small></span>` : `<span><i></i>${d >= NOW ? icon("plus") : ""}</span>`}</button>`;
    };
    return `<div class="office month attendance"><div class="officeTitle"><h2>Décembre <em>2026</em></h2>${periodTools}</div>${scheduleTabs()}
 <div class="rosterSheet" style="--ndays:${count}">
 <div class="rosterRow dayLabels"><button data-six="presence:15">Aujourd’hui</button>${days.map((d) => `<button data-six="focusDate:${d}" aria-pressed="${d === monthPick}">${dayName(d)} <b>${d}</b></button>`).join("")}</div>
 ${currentStaff()
   .map(
     (i) =>
       `<div class="rosterRow"><button class="rosterName" data-file="${planFor(i).id}">${portrait(i, 38)}<span><b>${worker(i)}</b><small>${profiles[i][1]}</small></span></button>${days.map((d, j) => cell(i, d, j)).join("")}</div>`,
   )
   .join("")}
 <div class="rosterRow totals"><b>Présents</b>${dayCircles.map(({ active, total }, j) => `<button data-six="focusDate:${days[j]}" class="${days[j] === monthPick ? "lookAt" : ""}"><b>${active.length}</b><small>/ ${total}</small></button>`).join("")}</div>
 </div>
 <div class="legend"><span class="pine"><i></i>Congé validé</span><span><i class="dashed"></i>En attente</span><span><i class="unfilled"></i>Avant l’arrivée</span><span>${icon("flag")} Étape RH</span></div>
 <div class="staffHint"><span>${icon("info")} ${small() ? "Touchez une case libre pour saisir une absence." : "Cliquez ou glissez sur les jours libres d’une personne pour saisir une absence."}</span><span id="selectionRead" aria-live="polite"></span></div>
 ${days.includes(monthPick) ? daySummary(monthPick) : ""}</div>`;
  }
  function daySummary(d) {
    const { active, off } = dayCount(d);
    const waiting = pendingRequests().filter((q) => q.a <= d && q.b >= d);
    const word = off.length ? "En congé · " + off.map((i) => worker(i)).join(", ") : "Aucun congé validé";
    return `<div class="summaryStaff"><div><h3>${longDay(d)}</h3><p>${word}${waiting.length ? " · " + words(waiting.length, "demande") + " en attente" : ""}</p>${waiting.map((q) => `<button class="textAction openWaiting" data-six="request:${q.key}">Demande de ${first(q.person)} ${icon("arrow")}</button>`).join("")}</div><div class="row"><span>${active
      .slice(0, 6)
      .map((i) => portrait(i, 37))
      .join(
        "",
      )}</span><button class="textAction" data-six="month:${d}">Détail du jour ${icon("arrow")}</button></div></div>`;
  }
  function staffSelection(target) {
    const [i, d] = target.dataset.slot.split(":").map(Number);
    if (d < NOW) {
      monthPick = d;
      render();
      return;
    }
    newAbsence(i, d, d);
  }
  listen(doc, "pointerdown", (e) => {
    const slot = e.target.closest("[data-slot]");
    if (!slot || e.button !== 0 || view !== "attendance" || e.pointerType === "touch") return;
    const [i, d] = slot.dataset.slot.split(":").map(Number);
    if (d < NOW) return;
    bandDrag = { i, d, to: d, el: slot };
  });
  listen(doc, "pointermove", (e) => {
    if (!bandDrag) return;
    const cell = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-slot]");
    if (!cell) return;
    const [i, d] = cell.dataset.slot.split(":").map(Number);
    if (i !== bandDrag.i || d < NOW || bandDrag.to === d) return;
    bandDrag.to = d;
    const q = { a: Math.min(bandDrag.d, d), b: Math.max(bandDrag.d, d) };
    $$("[data-slot]").forEach((s) => {
      const [who, day] = s.dataset.slot.split(":").map(Number);
      s.classList.toggle("inking", who === i && day >= q.a && day <= q.b);
    });
    $("#selectionRead").textContent = first(i) + " · " + period(q) + " · " + countDays(need(q));
  });
  function stopBand(ev) {
    if (!bandDrag) return;
    const { i, d, to } = bandDrag;
    bandDrag = null;
    $$(".inking").forEach((el) => el.classList.remove("inking"));
    if ($("#selectionRead")) $("#selectionRead").textContent = "";
    if (ev?.type === "pointerup" && d !== to && view === "attendance" && ev.target.closest(".rosterSheet")) {
      newAbsence(i, Math.min(d, to), Math.max(d, to));
    }
  }
  listen(win, "pointerup", stopBand);
  listen(win, "pointercancel", stopBand);
  listen(win, "blur", stopBand);
  let lastSize = null;
  listen(win, "resize", () => {
    if (view === "attendance" && expanded && !dossier && numDays() !== lastSize) {
      lastSize = numDays();
      render();
    }
  });

  // six/office.js

  Object.assign(icons, {
    folder: "M2 7V5q0-2 2-2h6l2 3h8q2 0 2 2v10q0 2-2 2H4q-2 0-2-2ZM2 9h20",
    download: "M4 16v4h16v-4M12 3v12m-5-5 5 5 5-5",
    compass: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM16 8l-2 6-6 2 2-6z",
    arrow: "M3 12h17m-6-6 6 6-6 6",
    dots: "M4 12h.2M12 12h.2M20 12h.2",
    bin: "M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7",
  });
  Object.assign(viewRoutes, {
    calendar: "#calendrier",
    attendance: "#presences",
    portal: "#mon-espace",
    docs: "#documents",
    settings: "#configuration",
    copilot: "#copilote",
    rules: "#regles-conges",
  });
  const offices = [
    ["day", "Tableau de bord", "overview"],
    ["timeline", "Parcours RH", "route"],
    ["people", "Salariés", "users"],
    ["calendar", "Calendrier", "calendar"],
    ["leave", "Congés et absences", "sun"],
    ["docs", "Documents", "folder"],
    ["pay", "Variables de paie", "file"],
    ["copilot", "Copilote RH", "compass"],
    ["settings", "Configuration", "sliders"],
    ["portal", "Espace salarié", "phone"],
  ];
  const officePages = {
    attendance: attendanceView,
    calendar: monthView,
    portal: mySpace,
    docs: archiveView,
    settings: preferences,
    copilot: assistantView,
    leave: requestsView,
    pay: payView,
    rules: preferences,
  };
  const pageName = (k) =>
    k === "attendance" ? "Calendrier" : offices.find((a) => a[0] === k)?.[1] || "Règles de congés";
  const actionBtn = (cmd, label, symbol = "plus") =>
    `<button class="add" data-six="${cmd}" aria-label="${label}">${icon(symbol)}<span>${label}</span></button>`;
  const words = (n, one, many = one + "s") => n + " " + (n > 1 ? many : one);
  const goTo = (k) => {
    if (modal.open) modal.close();
    if (expanded) updateView(k);
    else expand(k);
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  function drawRail() {
    const count = pendingRequests().length;
    const active = dossier
      ? "people"
      : view === "attendance"
        ? "calendar"
        : view === "table"
          ? "timeline"
          : view === "rules"
            ? "leave"
            : view;
    const navButton = ([name, label, symbol]) =>
      `<button class="dest-${name}" aria-label="${label}" data-tip="${label}" data-view="${name}" ${name === active ? 'aria-current="page"' : ""}>${icon(symbol)}<span class="wide">${label}</span>${name === "leave" && count ? ' <b class="wide counter">' + count + "</b>" : ""}</button>`;
    const items = expanded
      ? offices
      : offices.filter(([n]) => ["day", "timeline", "people", "leave", "pay"].includes(n));
    $("#rail").innerHTML =
      `<button class="railLogo" aria-label="${expanded ? "Retour au site" : "Accueil RH Pilot"}" data-op="home"><img src="/pilot/mark.svg" alt="" width="33" height="33"><img class="wide" src="/pilot/signature.svg" width="112" alt=""></button>
 <button class="wide company" data-op="account"><span>${esc(book.org[0])}</span><span>${esc(book.org)}<small>Espace de démo</small></span>${icon("info")}</button>
 <div class="railTop">${items.map(navButton).join("")}</div>
 <div class="railBottom">
 ${expanded ? '<button class="extraNav" data-six="menu" aria-label="Plus de rubriques" data-tip="Plus">' + icon("menu") + "</button>" : ""}
 <button aria-label="Rechercher" data-tip="Rechercher" data-op="search">${icon("search")}<span class="wide">Rechercher</span><kbd class="wide">Ctrl K</kbd></button>
 <button aria-label="Espace de Claire" data-tip="Espace de Claire" data-op="account">${portrait(5000, 33)}<span class="wide">Claire Laurent<small>Responsable RH</small></span></button></div>`;
  }
  function officeHead() {
    const action = {
      attendance: ["ask", "Saisir une absence"],
      portal: ["toHR", "Passer côté RH", "users"],
      leave: ["ask", "Saisir une absence"],
      docs: ["note", "Ajouter une note"],
      pay: ["variable", "Ajouter une variable"],
      calendar: ["ask", "Saisir une absence"],
      rules: ["toLeave", "Demandes", "left"],
    };
    const sym = view === "attendance" ? "calendar" : offices.find((a) => a[0] === view)?.[2] || "sun";
    return `<div class="pageTop row between"><h2 class="crumb">${icon(sym)} ${pageName(view)}</h2><div class="row actions">${action[view] ? actionBtn(...action[view]) : ""}${tool("expand", "Fermer le plein écran", "collapse", "maximize")}</div></div>`;
  }
  const tabSet = (tag, items, on) =>
    `<div class="tabs sixTabs">${items.map(([id, text]) => `<button data-six="${tag}:${id}" aria-pressed="${on === id}">${text}</button>`).join("")}</div>`;
  const badge = (q) =>
    `<span class="result ${q.state}">${icon(q.state === "yes" ? "tick" : q.state === "wait" ? "clock" : "cross")}${flagText(q)}</span>`;
  function showRequest(id) {
    focusRequest = +id;
    absenceTab = req(id).state === "wait" ? "wait" : "all";
    goTo("leave");
  }
  const byWho = (q) =>
    `<span class="vPerson">${portrait(q.person, 41)}<span><b>${worker(q.person)}</b><small>${leaveKinds[q.kind]} · ${countDays(need(q))}</small></span></span>`;
  function sevenDays(q) {
    const from = q.a - (q.a % 7),
      length = 7 * Math.ceil((q.b - from + 1) / 7);
    return `<div class="weekOff ${q.state}">${repeatArt(length, (i) => {
      const d = from + i;
      return `<span class="${d >= q.a && d <= q.b && DAYS.includes(d) ? "off" : ""}"><small>${dayName(d).slice(0, 1)}</small><b>${d > 31 ? "–" : d}</b></span>`;
    })}</div>`;
  }
  function requestReview() {
    const q = pendingRequests()[0] || book.requests[0],
      state = q.state === "yes";
    const trouble = q.state === "wait" ? leaveProblems(q, true) : { fail: [], warn: [] };
    return `<aside class="requestReview pine">
 <div class="row between"><h3>Congés</h3><button data-view="leave" aria-label="Ouvrir les congés et absences" class="tool">${icon("expand")}</button></div>
 <button class="requestWho" data-six="request:${q.key}">${portrait(q.person, 43)}<span><b>${worker(q.person)}</b><small>${flagText(q)}</small></span></button>
 <p>${period(q)} <b>· ${countDays(need(q))}</b></p>${sevenDays(q)}
 <p class="explain">${state ? "Cette absence figure dans les variables de décembre." : q.state === "wait" ? esc(trouble.fail[0] || trouble.warn[0] || "Personne d’autre dans l’équipe n’est en congé sur cette période.") : esc(q.response || "La demande a été retirée.")}</p>
 <div class="requestButtons">${state ? `<button class="approval" data-view="pay">Voir les variables de paie</button><button data-six="unapprove:${q.key}">Annuler la validation</button>` : `${q.state === "wait" && !trouble.fail.length ? `<button class="approval" data-six="yes:${q.key}">Valider les congés</button>` : ""}<button data-six="request:${q.key}">Détail</button>`}</div>
 </aside>`;
  }
  function requestsView() {
    const list = book.requests.filter((q) => absenceTab === "all" || q.state === absenceTab);
    const q = list.find((x) => x.key === focusRequest) || list[0];
    return `<div class="office">
 <div class="officeTitle"><h2>Les demandes</h2><button class="textAction" data-view="rules">${icon("sliders")}Règles de congés</button></div>
 ${tabSet(
   "inbox",
   [
     ["wait", "En attente · " + pendingRequests().length],
     ["yes", "Acceptées"],
     ["all", "Toutes"],
   ],
   absenceTab,
 )}
 <div class="inbox"><div class="letters">${list.map((x) => `<button class="letter" data-six="pick:${x.key}" aria-pressed="${x === q}">${byWho(x)}<span><b>${period(x)}</b>${badge(x)}</span>${icon("right")}</button>`).join("") || '<p class="quiet">Aucune demande dans cette vue.</p>'}
 ${previewTeam(q)}
 <button class="textAction" data-view="portal">${icon("phone")}Ouvrir l’espace salarié ${icon("arrow")}</button></div>
 ${q ? requestDetail(q) : `<aside class="resting"><img alt="" src="/illustrations/personnages/assis-jambe-tendue.svg"><h3>Tout est à jour.</h3><button class="underline" data-six="inbox:all">Consulter l’historique</button></aside>`}</div></div>`;
  }
  function requestDetail(q) {
    const { fail, warn } = leaveProblems(q, true),
      a = q.person;
    return `<div class="letterContent pine">
 <div class="row between"><button data-file="${planFor(a).id}" class="row">${portrait(a, 52)}<span><b>${worker(a)}</b><small>${profiles[a][0]}</small></span></button>${badge(q)}</div>
 <div class="requestPeriod"><h3>${period(q)}</h3><p>${leaveKinds[q.kind]} · ${countDays(need(q))}</p></div>
 ${sevenDays(q)}
 ${q.reason ? '<p class="quoted">« ' + esc(q.reason) + " »</p>" : ""}
 ${q.kind !== 2 ? `<div class="row between balanceLine"><span>Solde ${q.state === "wait" ? "si vous acceptez ces dates" : "actuel"}</span><strong>${countDays(leftDays(a, q.kind) - (q.state === "wait" ? need(q) : 0))}</strong></div>` : ""}
 ${
   q.state === "wait"
     ? `<div class="decisionText">${[...fail, ...warn].map((t) => "<p>" + esc(t) + "</p>").join("") || "Aucune autre absence prévue sur ces dates."}</div>
 <div class="row wrapBtns"><button class="button" ${fail.length ? "disabled" : ""} data-six="yes:${q.key}">${icon("check")}Valider les congés</button><button class="textAction" data-six="no:${q.key}">Refuser</button></div>`
     : q.state === "yes"
       ? `<p class="decisionText">La variable de paie et le justificatif sont disponibles.</p><div class="row wrapBtns"><button class="add" data-view="pay">Voir la paie ${icon("arrow")}</button><button class="textAction" data-six="unapprove:${q.key}">Annuler la validation</button></div>`
       : `<p class="decisionText">${esc(q.response || "Le salarié a retiré sa demande.")}</p>`
 }
 <div class="linksBelow"><button class="textAction" data-six="month:${q.a}">${icon("calendar")}Planning</button><button class="textAction" data-six="as:${a}">${icon("phone")}Espace de ${first(a)}</button></div>
 </div>`;
  }
  function mySpace() {
    const i = book.chair,
      own = book.requests.filter((x) => x.person === i),
      docs = documentsFor(i);
    return `<div class="office portal ${themes[i % 5][3]}">
 <div class="portalTop"><label>Compte de démo <select id="chair">${whoOptions(i)}</select></label><button data-six="toHR" class="textAction">Côté RH ${icon("arrow")}</button></div>
 <div class="staffDemo">
  <div class="staffHello"><h2>Bonjour <em>${first(i)}.</em></h2>
   <button class="staffAction" data-six="ask">${icon("plus")}Demander un congé</button></div>
  <section class="staffWeek" aria-label="Les sept prochains jours">
    <div><b>${NOW} – ${NOW + 6} déc.</b><span>Choisir une date</span></div>
    <div class="staffStrip">${Array.from({ length: 7 }, (_, j) => {
      const d = NOW + j, q = offAt(i, d);
      const content = `<small>${dayName(d)}</small><b>${d}</b>`;
      const today = j === 0 ? 'aria-current="date"' : "";
      if (q) return `<button ${today} data-six="portal:mine" class="${q.state}" aria-label="${d} décembre · ${q.state === "yes" ? "Validé" : "En attente"}">${content}</button>`;
      if (j === 0 || !DAYS.includes(d) || !attends(i, d)) return `<span ${today}>${content}</span>`;
      return `<button data-six="staffDate:${d}" aria-label="Demander le ${d} décembre">${content}</button>`;
    }).join("")}</div>
    <div class="staffLegend">${["yes", "wait"].map((state) => own.some((q) => q.state === state && q.a <= NOW + 6 && q.b >= NOW) ? `<span class="${state}">${state === "yes" ? "Validé" : "En attente"}</span>` : "").join("")}</div>
  </section>
 </div>
 <div class="pocket">
 <section><div class="row between"><h3>Mes soldes</h3><span>Exemple · décembre 2026</span></div>
 ${[0, 1]
   .map((k) => {
     const left = leftDays(i, k),
       wait = usedDays(i, k, "wait"),
       total = baseDays(i, k);
     return `<div class="counterLine"><div class="row between"><b>${leaveKinds[k]}</b><span><strong>${left}</strong> j</span></div>
 <div class="marks">${repeatArt(Math.max(1, total), (j) => '<i class="' + (j >= left ? "spent" : j >= left - wait ? "pending" : "available") + '"></i>')}</div>
 <small>${wait ? countDays(wait) + " en attente · " : ""}${countDays(left - wait)} à poser</small></div>`;
   })
   .join("")}</section>
 <section>${tabSet(
   "portal",
   [
     ["mine", "Mes demandes"],
     ["docs", "Mes documents · " + docs.length],
   ],
   portalTab,
 )}
 ${
   portalTab === "docs"
     ? docList(docs)
     : own
         .map(
           (
             q,
           ) => `<div class="myRequest"><div class="row between"><span><b>${period(q)}</b><small>${leaveKinds[q.kind]} · ${countDays(need(q))}</small></span>${badge(q)}</div>
 ${q.state === "wait" ? `<button data-six="withdraw:${q.key}" class="underline">Retirer la demande</button>` : q.state === "yes" ? `<button class="textAction" data-six="read:a${q.key}">${icon("file")}Voir la confirmation</button>` : q.response ? "<p>Motif de Claire · " + esc(q.response) + "</p>" : ""}</div>`,
         )
         .join("") || '<p class="quiet">Aucune demande déposée en décembre.</p>'
 }</section></div></div>`;
  }

  function monthView() {
    const fields = allSteps().filter(
      ({ p, t }) => monthFilter === "all" || (monthFilter === "off" ? leafPlan(p) && t.pin : !t.done),
    );
    function events(d) {
      return fields.filter(({ t }) => DAYS.includes(d) && d >= t.day && d <= shift(t.day, t.span - 1));
    }
    const chosen = events(monthPick);
    const cell = (d) => {
      if (d < 1 || d > 31) return '<div class="otherMonth">' + (d ? d - 31 : 30) + "</div>";
      const items = events(d);
      return `<button data-six="date:${d}" class="sheetDay ${DAYS.includes(d) ? "" : "closed"}" aria-pressed="${monthPick === d}" aria-label="${longDay(d)}, ${words(items.length, "événement")}"><span class="dateNum ${d === NOW ? "isNow" : ""}">${d}</span>
  <span class="calMarks">${items
    .slice(0, 2)
    .map(
      ({ p, t }) =>
        `<span class="ribbon ${color(p)} ${t.done ? "isDone" : ""} ${leafPlan(p) && t.pin && requestOf(p).state === "wait" ? "waiting" : ""}">${icon(t.symbol)}<span>${first(p.person)}</span></span>`,
    )
    .join("")}${items.length > 2 ? "<small>+" + (items.length - 2) + "</small>" : ""}</span></button>`;
    };
    return `<div class="office month"><div class="officeTitle"><h2>Décembre <em>2026</em></h2>
 <div class="row"><button class="textAction" data-six="date:15">Aujourd’hui</button><select id="calFilters" aria-label="Événements affichés">${listOptions(
   [
     ["all", "Tout le planning"],
     ["off", "Absences"],
     ["todo", "À faire"],
   ],
   monthFilter,
 )}</select></div></div>
 ${scheduleTabs()}<div class="calendarBody"><div class="calList"><div class="dategrid">${["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"].map((day) => '<span class="dayName">' + day + "</span>").join("")}${repeatArt(35, cell)}</div>
 <div class="legend">${themes.map((a) => `<span class="${a[3]}"><i></i>${a === themes[2] ? "Absence" : a[0]}</span>`).join("")}<span><i class="dashed"></i>En attente</span></div></div>
 <section class="daySide"><h3>${longDay(monthPick)}</h3>
 ${
   chosen
     .map(({ p, t, i }) => {
       const absence = leafPlan(p) && t.pin;
       return `<button class="agendaLine ${color(p)}" ${absence ? 'data-six="request:' + requestOf(p).key + '"' : 'data-file="' + p.id + '" data-index="' + i + '"'}>${portrait(p.person, 37)}<span><b>${worker(p.person)}</b><small>${absence ? leaveKinds[requestOf(p).kind] + " · " + period(requestOf(p)) : esc(t.title)}${absence ? " · " + flagText(requestOf(p)) : t.done ? " · Terminé" : ""}</small></span>${icon("right")}</button>`;
     })
     .join("") ||
   '<p class="quiet">' +
     (DAYS.includes(monthPick) ? "Aucun événement pour cette sélection." : "Jour non travaillé.") +
     "</p>"
 }
 ${DAYS.includes(monthPick) ? `<button class="textAction" data-six="day:${monthPick}">Afficher la journée ${icon("arrow")}</button>` : ""}</section></div></div>`;
  }
  const formatted = (n) => Number(n).toLocaleString("fr-FR", { maximumFractionDigits: 2 });
  function payRows() {
    return [
      ...book.requests
        .filter((q) => q.state === "yes")
        .map((q) => ({
          key: "a" + q.key,
          person: q.person,
          kind: leaveKinds[q.kind],
          n: need(q),
          unit: "jours",
          memo: period(q),
          source: "Congés",
          action: "request:" + q.key,
        })),
      ...book.values.map((x) => ({
        key: "v" + x.key,
        person: x.person,
        kind: kinds[x.kind],
        n: x.n,
        unit: units[x.kind],
        memo: x.memo,
        source: "Saisie",
        action: "variable:" + x.key,
      })),
    ].map((x) => ({ ...x, checked: book.reviewed.includes(x.key) }));
  }
  function payView() {
    const list = payRows(),
      done = list.filter((x) => x.checked).length,
      complete = done === list.length && list.length;
    const rows = list.filter((x) => payFilter === "all" || (payFilter === "todo" ? !x.checked : x.key[0] === "a"));
    return `<div class="office payroll"><div class="officeTitle"><h2>Décembre <em>2026</em></h2><button class="add" data-six="export" ${complete ? "" : "disabled"}>${icon("download")}Exporter le CSV</button></div>
 <div class="payLine"><div class="row between"><b>${done} sur ${list.length} vérifiées</b><button class="textAction" data-six="checkAll" ${list.length ? "" : "disabled"}>${icon(complete ? "reset" : "tickAll")}${complete ? "Rouvrir le contrôle" : "Tout vérifier"}</button></div>
 <div class="payTrack">${list.map((x) => `<button title="${worker(x.person)} · ${x.kind}" aria-label="Contrôle ${worker(x.person)}, ${x.kind}" data-six="check:${x.key}" aria-pressed="${x.checked}"></button>`).join("")}</div></div>
 ${tabSet(
   "filterPay",
   [
     ["all", "Variables · " + list.length],
     ["todo", "À vérifier · " + (list.length - done)],
     ["absences", "Absences"],
   ],
   payFilter,
 )}
 <div class="ledger"><div class="ledgerHead"><span>Salarié</span><span>Variable</span><span>Valeur</span><span>Origine</span><span>Contrôle</span></div>
 ${
   rows
     .map(
       (x) => `<div class="ledgerRow">
 <button class="vPerson" data-file="${planFor(x.person).id}">${portrait(x.person, 37)}<b>${worker(x.person)}</b></button>
 <button class="vValue" data-six="${x.action}"><b>${x.kind}</b><small>${esc(x.memo)}</small></button>
 <span class="measure">${x.unit === "€" ? x.n.toLocaleString("fr-FR", { minimumFractionDigits: 2 }) : formatted(x.n)} ${x.n === 1 ? x.unit.replace(/s$/, "") : x.unit === "abonnement" ? "abonnements" : x.unit}</span>
 <span class="source">${x.source}</span>
 <button class="verify" aria-label="Vérifier ${x.kind}, ${worker(x.person)}" data-six="check:${x.key}" aria-pressed="${x.checked}"><i>${x.checked ? icon("tick") : ""}</i><span>${x.checked ? "Vérifiée" : "À vérifier"}</span></button>
 <button class="tool pencil" title="${x.source === "Saisie" ? "Modifier la variable" : "Voir la demande"}" aria-label="${x.source === "Saisie" ? "Modifier" : "Consulter"} ${x.kind} de ${worker(x.person)}" data-six="${x.action}">${icon(x.source === "Saisie" ? "pen" : "right")}</button>
 </div>`,
     )
     .join("") || '<p class="quiet">Aucune variable dans cette vue.</p>'
 }</div>
 <div class="ledgerFooter"><p>${complete ? "Le fichier est prêt à être téléchargé." : "Vérifiez chaque ligne pour activer le téléchargement."} L’export reprend toutes les variables du mois.</p>${pendingRequests().length ? `<button class="textAction" data-six="toHR">${words(pendingRequests().length, "demande")} en attente ${icon("arrow")}</button>` : ""}</div></div>`;
  }
  function editValue(id) {
    const x = book.values.find((v) => v.key === +id);
    showModal(
      x ? "Modifier la variable" : "Nouvelle variable",
      `<form id="addValue">
 <label>Salarié<select name="who">${whoOptions(x?.person ?? 0)}</select></label>
 <label>Type<select name="cat">${kindOptions(kinds, x?.kind ?? 0)}</select></label>
 <label><span id="amountLabel">Valeur</span><input type="number" step=".01" min=".01" required max="1000000" name="amount" value="${x?.n || ""}"></label>
 <label>Précision (facultatif)<input maxlength="80" name="memo" value="${esc(x?.memo || "")}" placeholder="Ex. Semaine du 14 décembre"></label>
 <button class="button">Enregistrer</button>${x ? `<button class="removeLine" data-six="remove:${id}" type="button">Supprimer la variable</button>` : ""}</form>`,
      (v) => {
        const entry = { person: +v.who, kind: +v.cat, n: +v.amount, memo: v.memo.trim() || "Décembre" };
        keepUndo();
        if (x) {
          Object.assign(x, entry);
          book.reviewed = book.reviewed.filter((key) => key !== "v" + id);
        } else book.values.push({ ...entry, key: book.next++ });
        payFilter = "all";
        changed("Variable enregistrée. Elle reste à vérifier.");
      },
    );
    const f = $("#addValue").elements;
    function unitLabel() {
      const k = +f.cat.value;
      $("#amountLabel").textContent = [
        "Montant en euros",
        "Nombre d’heures",
        "Nombre de titres",
        "Nombre d’abonnements",
        "Nombre d’heures",
        "Montant en euros",
      ][k];
      f.amount.step = [2, 3].includes(k) ? "1" : "0.01";
      f.amount.min = f.amount.step;
    }
    f.cat.onchange = unitLabel;
    unitLabel();
  }
  function saveFile(name, type, body) {
    const a = document.createElement("a"),
      url = URL.createObjectURL(new Blob([body], { type: type + ";charset=utf-8" }));
    a.href = url;
    a.download = name;
    host.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 20000);
  }
  function csv(rows) {
    const field = (val) => {
      let s = String(val);
      if (/^[\s]*[=@+\-]/.test(s)) s = "'" + s;
      return '"' + s.replaceAll('"', '""') + '"';
    };
    return (
      "\uFEFF" +
      [
        ["Entreprise", "Période", "Salarié", "Variable", "Valeur", "Unité", "Précision", "Source"],
        ...rows.map((x) => [
          book.org,
          "2026-12",
          worker(x.person),
          x.kind,
          String(x.n).replace(".", ","),
          x.unit,
          x.memo,
          x.source,
        ]),
      ]
        .map((r) => r.map(field).join(";"))
        .join("\r\n")
    );
  }
  function exportPay() {
    const rows = payRows();
    if (!rows.length || rows.some((x) => !x.checked)) return;
    saveFile("Variables-RH-Pilot-2026-12.csv", "text/csv", csv(rows));
  }
  function documentsFor(person = "all") {
    return [
      ...book.notes,
      ...book.requests
        .filter((q) => q.state === "yes")
        .map((q) => ({
          key: "a" + q.key,
          person: q.person,
          title: "Confirmation de congé",
          subtitle: period(q),
          body: `${leaveKinds[q.kind]} · ${period(q)} 2026\n${countDays(need(q))} · Validation par Claire Laurent.`,
        })),
      ...data
        .filter((p) => p.type === 0)
        .map((p) => ({
          key: "p" + p.id,
          person: p.person,
          title: "Feuille de route d’arrivée",
          subtitle: startingDate(p.person),
          body: p.steps
            .map((t) => short(t.day) + " · " + t.title + " · " + worker(t.owner) + (t.done ? " (terminé)" : ""))
            .join("\n"),
        })),
    ].filter((x) => person === "all" || x.person === +person);
  }
  function docList(docs) {
    return (
      docs
        .map(
          (x) =>
            `<button class="docItem" data-six="read:${x.key}"><i>${icon("file")}</i><span><b>${esc(x.title)}</b><small>${view === "portal" ? "" : worker(x.person) + " · "}${esc(x.subtitle)}</small></span>${icon("right")}</button>`,
        )
        .join("") || '<p class="quiet">Aucun document pour ce salarié.</p>'
    );
  }
  function archiveView() {
    const list = documentsFor(docWho);
    return `<div class="office"><div class="officeTitle"><h2>Dossiers partagés</h2><select aria-label="Filtrer les documents" id="docFilter">${whoOptions(docWho, true)}</select></div>
 <div class="libraryList"><div><p>${words(list.length, "document")} · Chaque salarié retrouve ses documents dans son espace.</p>${docList(list)}</div><aside class="docArt"><img src="/pilot/archives.svg" alt=""><img src="/illustrations/personnages/accroupi-cherche.svg" alt=""></aside></div></div>`;
  }
  function newNote() {
    showModal(
      "Partager une note",
      `<form><p>Visible uniquement dans cette démonstration. Utilisez des données fictives.</p><label>Destinataire<select name="person">${whoOptions(docWho === "all" ? 2 : docWho)}</select></label>
 <label>Titre<input name="title" maxlength="64" required></label><label>Contenu<textarea name="body" rows="5" maxlength="2000" required></textarea></label>
 <p class="error"></p><button class="button">Ajouter à l’espace salarié</button></form>`,
      (v) => {
        if (!v.body.trim() || !v.title.trim()) {
          $("#modal .error").textContent = "Précisez le titre et le contenu.";
          return false;
        }
        keepUndo();
        book.notes.unshift({
          key: "n" + book.next++,
          person: +v.person,
          title: v.title.trim(),
          body: v.body.trim(),
          subtitle: "Note du 15 décembre",
        });
        docWho = v.person;
        changed("Note visible dans l’espace de " + first(v.person) + ".");
      },
    );
  }
  function readDoc(id, save = false) {
    const x = documentsFor(view === "portal" ? book.chair : "all").find((d) => d.key === id);
    if (!x) return;
    const title = book.org + " · " + worker(x.person);
    if (save) {
      saveFile(
        "RH-Pilot-" + id + ".txt",
        "text/plain",
        title + "\n" + x.title + "\n\n" + x.body + "\n\nDémonstration · décembre 2026",
      );
      return;
    }
    showModal(
      esc(x.title),
      `<p>${esc(title)}</p><div class="docText">${esc(x.body)}</div><button class="add" data-six="saveDoc:${id}">${icon("download")}Télécharger le texte</button>
 ${view !== "portal" && id.startsWith("n") ? `<button data-six="deleteNote:${id}" class="removeLine">Retirer la note</button>` : ""}`,
    );
  }

  function preferences() {
    const rules = view === "rules";
    return `<div class="office config"><div class="officeTitle"><h2>${rules ? "Règles de congés" : "Mon entreprise"}</h2></div>
 <div class="settingsBody"><form id="preferences">
 ${
   rules
     ? `<p>Les jours ouvrés de la démo vont du lundi au vendredi, hors 25 décembre.</p>
 <label>Nombre maximal d’absents le même jour<input type="number" min="1" max="999" name="limit" value="${book.limit}" required></label>
 <small>Une demande au-delà de cette limite ne peut pas être validée. Les absences déjà acceptées sont conservées.</small>
 <label>Délai de prévenance en jours ouvrés<input type="number" min="0" max="30" name="notice" value="${book.notice}" required></label>
 <small>Un délai plus court déclenche un avertissement. La décision appartient à l’équipe RH.</small>`
     : `<p>Les changements sont limités à l’entreprise fictive de cette démonstration.</p>
 <label>Nom de l’entreprise<input name="org" maxlength="35" value="${esc(book.org)}" required></label>
 <label>Établissement<input name="place" maxlength="36" value="${esc(book.place)}" required></label>
 <button type="button" class="textAction" data-view="rules">${icon("sun")}Règles de congés ${icon("arrow")}</button>`
 }
 <p class="error" role="alert"></p><button class="add">Enregistrer</button>
 </form>
 <aside>${rules ? `<img src="/illustrations/personnages/assise-reflechit.svg" alt=""><button class="textAction" data-view="leave">Consulter les demandes ${icon("arrow")}</button>` : `<h3>Équipe RH</h3>${owners.map((i) => `<div class="row">${portrait(i, 42)}${worker(i)}</div>`).join("")}<p>${localOK ? "Vos essais sont conservés dans cet onglet." : "La sauvegarde locale est indisponible."}</p><button class="textAction" data-op="reset">${icon("reset")}Réinitialiser la démo</button>`}</aside></div></div>`;
  }
  function assistantView() {
    return `<div class="office helpDesk"><div class="officeTitle"><h2>Copilote RH</h2></div>
 <div class="helpLayout demoChat"><section><form id="quickSearch"><label for="quickInput">Chercher dans les dossiers, les congés et la paie de décembre</label>
 <div class="row">${icon("search")}<input id="quickInput" name="q" type="search" placeholder="Nom, tâche, absence…" autocomplete="off"><button type="submit" class="add" aria-label="Rechercher dans la démo">${icon("arrow")}</button></div></form>
 <div class="quickIdeas">${[
   ["Congés", "Congés en attente"],
   ["Paie", "Variables à vérifier"],
   ["Aujourd’hui", "Tâches du jour"],
 ]
   .map(([q, t]) => `<button data-six="quick:${q}">${t} ${icon("arrow")}</button>`)
   .join("")}</div>
 <div id="quickResult" aria-live="polite">${quickResults("Aujourd’hui")}</div>
 <p class="quiet">Le copilote de la démo utilise une recherche locale par mots-clés.</p></section></div></div>`;
  }
  function quickResults(text) {
    const q = matchKey(text.trim()),
      line = (cmd, title, sub) =>
        `<button data-six="${cmd}" class="quickRow"><span><b>${esc(title)}</b><small>${esc(sub)}</small></span>${icon("arrow")}</button>`;
    let title = "Résultats",
      rows = [];
    if (/conge|absen|demande|attente|rtt/.test(q)) {
      title = "Demandes en attente";
      rows = pendingRequests().map((r) =>
        line("request:" + r.key, worker(r.person), period(r) + " · " + leaveKinds[r.kind]),
      );
    } else if (/paie|paye|variable|salaire|prime/.test(q)) {
      title = "Variables à vérifier";
      rows = payRows()
        .filter((x) => !x.checked)
        .map((x) => line(x.action, worker(x.person), x.kind + " · " + x.n + " " + x.unit));
    } else {
      const today = !q || q.includes("aujourd");
      if (today) title = "À faire le 15 décembre";
      else
        rows = currentStaff()
          .filter((i) => matchKey(worker(i) + " " + profiles[i].join(" ")).includes(q))
          .map((i) => line("file:" + planFor(i).id, worker(i), profiles[i][0]));
      rows = rows.concat(
        allSteps()
          .filter(({ p, t }) =>
            today ? !t.done && t.day === NOW : matchKey(t.title + " " + nameOf(p) + " " + worker(p.person)).includes(q),
          )
          .map(({ p, t, i }) =>
            line(
              "file:" + p.id + ":" + i,
              t.title,
              worker(p.person) + " · " + short(t.day) + (t.done ? " · Terminé" : ""),
            ),
          ),
      );
    }
    return `<h3>${title}</h3>${rows.join("") || '<p class="quiet">Aucun résultat.</p>'}`;
  }
  function confirmReset() {
    showModal(
      "Réinitialiser la démo",
      `<p>Les essais de cet onglet seront effacés. Les cinq dossiers de départ seront restaurés.</p><div class="row wrapBtns"><button class="button" data-six="clear">Réinitialiser</button><button data-op="close">Annuler</button></div>`,
    );
  }
  function sixClick(el) {
    if (el.dataset.slot) {
      if (!modal.open) staffSelection(el);
      return true;
    }
    const cmd = el.dataset.six;
    if (!cmd) return false;
    const [task, arg, pos] = cmd.split(":"),
      id = Number(arg);
    if (modal.open && task !== "saveDoc") modal.close();
    switch (task) {
      case "menu":
        showModal(
          "Toutes les rubriques",
          `<div class="choices">${[...offices, ["rules", "Règles de congés", "sun"]].map(([k, label, ic]) => `<button data-view="${k}"><span class="row">${icon(ic)}${label}</span>${icon("right")}</button>`).join("")}</div>`,
        );
        break;
      case "hire":
        hirePerson();
        break;
      case "editPerson":
        editPerson(id);
        break;
      case "staffDate":
        newAbsence(book.chair, id, id);
        break;
      case "ask":
        if (["attendance", "calendar"].includes(view) && inDecember(monthPick) && monthPick > NOW)
          newAbsence(book.chair, monthPick, monthPick);
        else newAbsence();
        break;
      case "as":
        book.chair = id;
        portalTab = "mine";
        goTo("portal");
        break;
      case "portal":
        portalTab = arg;
        render();
        break;
      case "toLeave":
      case "toHR":
        absenceTab = pendingRequests().length ? "wait" : "all";
        focusRequest = (pendingRequests()[0] || book.requests[0]).key;
        goTo("leave");
        break;
      case "request":
        showRequest(id);
        break;
      case "inbox":
        absenceTab = arg;
        render();
        break;
      case "pick":
        focusRequest = id;
        render();
        if (small()) $(".letterContent")?.scrollIntoView({ block: "start" });
        break;
      case "yes":
        decide(id, "yes");
        break;
      case "no":
        reviewRequest(id);
        break;
      case "unapprove":
        decide(id, "wait");
        break;
      case "withdraw":
        if (req(id)?.person === book.chair && req(id).state === "wait") decide(id, "withdraw");
        break;
      case "focusDate":
        monthPick = id;
        render();
        break;
      case "jump":
        firstVisible = Math.max(0, Math.min(DAYS.length - numDays(), firstVisible + id * (numDays() - 1)));
        monthPick = DAYS[firstVisible];
        render();
        break;
      case "presence":
        openAttendance(id);
        break;
      case "month":
        monthPick = id;
        monthFilter = "all";
        goTo("calendar");
        break;
      case "date":
        monthPick = id;
        render();
        $(".sheetDay[aria-pressed=true]")?.focus({ preventScroll: true });
        if (small()) $(".daySide").scrollIntoView({ block: "nearest" });
        break;
      case "day":
        dayPicked = id;
        assignee = "all";
        filterDay = 0;
        goTo("day");
        break;
      case "check": {
        keepUndo();
        const i = book.reviewed.indexOf(arg);
        if (i === -1) book.reviewed.push(arg);
        else book.reviewed.splice(i, 1);
        changed(i === -1 ? "Variable vérifiée." : "Variable à vérifier.");
        break;
      }
      case "checkAll": {
        const rows = payRows(),
          complete = rows.every((v) => v.checked);
        keepUndo();
        book.reviewed = complete ? [] : rows.map((x) => x.key);
        changed(complete ? "Contrôle rouvert." : "Variables vérifiées. Le fichier est disponible.");
        break;
      }
      case "variable":
        editValue(arg);
        break;
      case "remove":
        keepUndo();
        book.values = book.values.filter((x) => x.key !== id);
        book.reviewed = book.reviewed.filter((key) => key !== "v" + id);
        changed("Variable supprimée.");
        break;
      case "filterPay":
        payFilter = arg;
        render();
        break;
      case "export":
        exportPay();
        break;
      case "note":
        newNote();
        break;
      case "docs":
        docWho = arg;
        goTo("docs");
        break;
      case "read":
        readDoc(arg);
        break;
      case "saveDoc":
        readDoc(arg, true);
        break;
      case "deleteNote":
        keepUndo();
        book.notes = book.notes.filter((x) => x.key !== arg);
        changed("Note retirée.");
        break;
      case "quick":
        $("#quickInput").value = arg;
        $("#quickResult").innerHTML = quickResults(arg);
        break;
      case "file":
        openFile(id, pos == null ? null : +pos);
        break;
      case "clear":
        reset();
        break;
      default:
        return publicClick(task, arg);
    }
    return true;
  }
  listen(doc, "change", (e) => {
    const v = e.target.value;
    if (e.target.id === "chair") {
      book.chair = +v;
      portalTab = "mine";
      render(true);
      $("#chair").focus({ preventScroll: true });
    }
    if (e.target.id === "calFilters") {
      monthFilter = v;
      render();
      $("#calFilters").focus({ preventScroll: true });
    }
    if (e.target.id === "docFilter") {
      docWho = v;
      render();
      $("#docFilter").focus({ preventScroll: true });
    }
  });
  listen(doc, "input", (e) => {
    if (e.target.id === "quickInput") $("#quickResult").innerHTML = quickResults(e.target.value);
  });
  listen(doc, "submit", (e) => {
    const f = e.target;
    if (f.id === "quickSearch") {
      e.preventDefault();
      $("#quickResult").innerHTML = quickResults(f.elements.q.value);
    }
    if (f.id !== "preferences") return;
    e.preventDefault();
    const v = Object.fromEntries(new FormData(f));
    if (view === "rules") {
      keepUndo();
      book.limit = +v.limit;
      book.notice = +v.notice;
    } else {
      const org = v.org.trim(),
        place = v.place.trim();
      if (!org || !place) {
        $("#preferences .error").textContent = "Précisez le nom et l’établissement.";
        return;
      }
      keepUndo();
      Object.assign(book, { org, place });
    }
    changed("Modifications enregistrées dans la démo.");
  });

  // six/vitrine.js

  const official = "";
  const out = (url, label, cls = "textAction") =>
    `<a class="${cls}" href="${official}${url}">${label} ${icon("arrow")}</a>`;
  const routes = {
    services: [
      "Le logiciel",
      "De l’arrivée de Léa à la validation des congés de Julie, suivez le travail de Claire dans son entreprise fictive.",
      "chignon-pointe",
    ],
    "gestion-paie": [
      "La paie",
      "À la fin du mois, Claire retrouve les absences validées avec les primes et les heures à transmettre au cabinet.",
      "assise-reflechit",
    ],
    "espace-salarie": [
      "L’espace salarié",
      "Julie consulte son solde, pose quelques jours et retrouve la réponse de Claire sur son téléphone.",
      "",
    ],
    tarifs: [
      "Les tarifs",
      "Le montant dépend du nombre de salariés suivis. L’espace salarié et le copilote sont inclus.",
      "chapeau-explique",
    ],
    tutoriels: ["Les tutoriels", "Choisissez une opération et essayez-la dans l’entreprise de Claire.", "pointe-idee"],
    ressources: [
      "Les articles RH",
      "Recrutement, arrêts de travail et périodes d’essai. Retrouvez les articles de RH Pilot par sujet.",
      "accroupi-cherche",
    ],
    questions: ["Vos questions", "Les premières étapes, la gestion de l’équipe et l’abonnement.", "voile-debout"],
    "a-propos": ["À propos", "RH Pilot est né à Montpellier, au fil de deux alternances en ressources humaines.", ""],
    securite: [
      "Sécurité",
      "Retrouvez les informations de RH Pilot sur l’accès aux dossiers et le traitement des données.",
      "casquette-debout",
    ],
    contact: [
      "Contact",
      "Pour échanger avec Aimen, demander une démonstration ou parler de votre organisation.",
      "lunettes-explique",
    ],
  };
  const guides = [
    [
      "Configurer l’entreprise",
      "settings",
      "Modifiez le nom de l’entreprise et son établissement. Enregistrez, puis ouvrez une fiche pour retrouver la nouvelle adresse de travail.",
    ],
    [
      "Préparer une arrivée",
      "people",
      "Cliquez sur « Ajouter un salarié ». Entrez un nom fictif, un poste et une date. Le dossier s’ouvre avec ses premières étapes.",
    ],
    [
      "Décaler une embauche",
      "timeline",
      "Déplacez l’arrivée de Léa vers le 23 décembre. Les étapes liées se décalent. Le contrat signé reste en place.",
    ],
    [
      "Confier une tâche",
      "day",
      "Cliquez sur le portrait du responsable à droite d’une tâche. Choisissez Claire, Ana ou Thomas, puis filtrez la journée par responsable.",
    ],
    [
      "Visualiser les présences",
      "attendance",
      "Choisissez un jour libre dans la ligne de Karim ou faites glisser la souris sur plusieurs dates. Vérifiez le décompte avant de déposer la demande.",
    ],
    [
      "Lire le planning",
      "calendar",
      "Sélectionnez le 21 décembre. Ouvrez une ligne de la journée pour accéder au dossier correspondant.",
    ],
    [
      "Demander un congé",
      "portal",
      "Depuis l’espace de Julie, choisissez un jour disponible. Déposez la demande puis passez côté RH pour la traiter.",
    ],
    [
      "Vérifier une absence",
      "leave",
      "Ouvrez une demande, vérifiez les personnes absentes aux mêmes dates, puis validez ou indiquez le motif du refus.",
    ],
    [
      "Partager un document",
      "docs",
      "Ajoutez une note à un dossier. Dans l’espace du destinataire, ouvrez « Mes documents ».",
    ],
    [
      "Préparer les variables",
      "pay",
      "Ajoutez une prime. Vérifiez le montant et les lignes du mois. Le bouton d’export devient disponible une fois le contrôle terminé.",
    ],
  ];
  const articles = [
    ["Recrutement", "IA et recrutement, les contrôles de la CNIL en 2026", "ia-recrutement-cnil-2026", 5],
    ["Arrêts de travail", "Arrêts de travail, les changements du 1er septembre 2026", "reforme-arrets-travail-2026", 5],
    ["Départ", "Rupture conventionnelle et indemnisation du chômage", "rupture-conventionnelle-chomage-2026", 4],
    ["Obligations RH", "Délai de prévenance en fin de période d’essai", "delai-prevenance-periode-essai", 4],
    ["Obligations RH", "Visite médicale d’embauche, délais et exceptions", "visite-medicale-embauche-delai", 4],
  ];
  const payrollTopics = [
    ["variables", "Variables de paie", "Rassembler les primes, les heures et les éléments du mois par salarié."],
    [
      "conges-absences",
      "Congés et absences",
      "Retrouver les dates, le type d’absence et la période de paie concernée.",
    ],
    [
      "arrets-travail",
      "Arrêts de travail",
      "Consulter le déroulement du suivi, de la saisie des dates au traitement en paie.",
    ],
    [
      "production",
      "Production de la paie",
      "Réunir les informations de l’entreprise et relire la période avant le calcul.",
    ],
    ["bulletin-de-paie", "Bulletin de paie", "Retrouver les rubriques du bulletin et le détail du calcul."],
    ["cotisations-sociales", "Cotisations sociales", "Consulter les bases de calcul et les contributions."],
    ["referentiel-conventionnel", "Conventions collectives", "Consulter le référentiel utilisé par RH Pilot."],
  ];
  const faq = [
    [
      "Comment essayer RH Pilot sans créer de compte ?",
      "Ouvrez le tableau de bord de Claire. Vous pouvez déplacer une échéance, ajouter un salarié ou traiter une demande dans cette entreprise fictive.",
      "day",
      "Essayer le logiciel",
    ],
    [
      "Comment inviter une personne de l’équipe ?",
      "Dans le logiciel, l’invitation se fait depuis le dossier salarié. Le destinataire crée ensuite son compte. Ici, vous pouvez passer directement dans son espace de démonstration.",
      "portal",
      "Voir l’espace salarié",
    ],
    [
      "Où retrouver les congés validés ?",
      "Le calendrier affiche les dates. La demande acceptée reste dans l’historique du salarié et apparaît dans les variables du mois.",
      "calendar",
      "Consulter le calendrier",
    ],
    [
      "Que comprend l’abonnement ?",
      "Le suivi des dossiers, les parcours RH, le copilote et l’espace salarié. Le calcul de paie reste en accès anticipé sur invitation.",
      "#tarifs",
      "Calculer le tarif",
    ],
    [
      "Comment sont conservés mes essais ?",
      "La démonstration utilise le stockage de cet onglet lorsque le navigateur l’autorise. Cliquez sur Réinitialiser pour retrouver les données de départ. Utilisez uniquement des informations fictives.",
      "#securite",
      "Sécurité",
    ],
    [
      "Comment organiser une démonstration ?",
      "Indiquez à Aimen votre effectif et le sujet à explorer ensemble. Vous pouvez préparer votre message depuis la page contact.",
      "#contact",
      "Contacter Aimen",
    ],
  ];
  let siteOrigin = "",
    crew = 12,
    selectedGuide = 2,
    annual = false;
  const hotLink = (key, label) =>
    key.startsWith("#")
      ? `<a class="textAction" href="/${key.slice(1)}">${label} ${icon("arrow")}</a>`
      : `<button class="textAction" data-go="${key}">${label} ${icon("arrow")}</button>`;
  function publicHeader(key) {
    const [title, sub, img] = routes[key];
    const ctl = {
      services: ["day", "Essayer sans compte"],
      "espace-salarie": ["portal", "Prendre la place de Julie"],
      "gestion-paie": ["pay", "Préparer décembre"],
    }[key];
    return `<section class="redOpening ${key}"><div class="wrap"><div class="paperIntro"><h1>${title}</h1><p>${sub}</p>
 ${ctl ? `<div class="row"><button class="button" ${key === "espace-salarie" ? 'data-six="as:2"' : 'data-go="' + ctl[0] + '"'}>${ctl[1]} ${icon("arrow")}</button>${key === "espace-salarie" ? out("/espace/connexion", "Connexion salarié") : ""}</div>` : ""}</div>
 <div class="paperArt">${img ? `<img draggable="false" alt="" src="/illustrations/personnages/${img}.svg">` : skyline()}</div>
 <svg class="whiteCord" viewBox="0 0 760 170" preserveAspectRatio="none" fill="none" aria-hidden="true"><path pathLength="1" d="M8 135C104 155 201 59 128 67C66 74 245 170 417 101S573 69 605 78Q698 116 766 34" stroke="white" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-width="2.5"/><circle cx="7" cy="135" r="6" fill="#ce381f" stroke="#fff" stroke-width="2.5"/></svg>
 </div></section>`;
  }
  function workingIndex() {
    const cases = [
      [0, "Parcours RH", "Préparer le matériel et les accès de Léa avant son arrivée.", "timeline"],
      [1, "Dossiers des salariés", "Retrouver les coordonnées et le contrat de Karim.", "people"],
      [2, "Congés et absences", "Examiner la demande de Julie pour les fêtes.", "leave"],
      [3, "Calendrier", "Vérifier la date de la visite médicale d’Hugo.", "calendar"],
      [4, "Documents", "Ajouter une note pour la formation d’Inès.", "docs"],
      [5000, "Variables de paie", "Rassembler les éléments que Claire doit envoyer au cabinet.", "pay"],
    ];
    return `<div class="featureIndex"><div><h2>Chez ${esc(book.org)}</h2><p>Décembre 2026</p><button class="textAction" data-six="guide">${icon("playCircle")}Voir la démo guidée</button></div><div>${cases.map(([p, title, text, k]) => `<button class="indexRow" data-go="${k}">${portrait(p, 59)}<span><b>${title}</b><small>${text}</small></span>${icon("arrow")}</button>`).join("")}</div></div>`;
  }
  const estimate = (n) => (n <= 3 ? 0 : 15 + 3 * n);
  function rate() {
    return `<div class="pricingDesk"><div class="crew"><label for="headcount">Combien de salariés suivez-vous ?</label>
 <div class="teamNumber"><input type="number" id="headcount" min="1" max="9999" value="${crew}" required><span>salariés</span></div>
 <input id="crewRange" type="range" min="1" max="100" aria-label="Ajuster l’effectif" value="${Math.min(100, crew)}">
 <div class="heads" id="heads">${heads()}</div></div>
 <div class="bill"><div id="amount" aria-live="polite">${amount()}</div><button data-six="annual" class="underline">${annual ? "Afficher le mois" : "Estimer sur douze mois"}</button>
 <div>${out("/sign-up", "Créer mon espace", "button")}</div></div></div>
 <div class="printLine"><h2>Ce qui est inclus</h2><div><p>Le suivi d’un à trois salariés est gratuit. À partir de quatre, le tarif mensuel est de 15 € HT, auxquels s’ajoutent 3 € HT par personne sur l’ensemble de l’effectif.</p>
 <p>Les comptes salariés n’entraînent aucun frais supplémentaire. Le calcul de la paie est en accès anticipé, sur invitation.</p>
 <p>Pour plusieurs établissements ou un besoin particulier, ${hotLink("#contact", "demander un devis")}</p></div></div>`;
  }
  const heads = () =>
    repeatArt(Math.min(crew, 8), (i) => portrait(i < 5 ? i : 4995 + i, 52)) +
    (crew > 8 ? "<b>+" + (crew - 8) + "</b>" : "");
  const amount = () =>
    `<p>${crew > 3 ? "Offre Pro" : "Offre gratuite"} · ${annual ? "Estimation sur douze mois" : "Facturation mensuelle"}</p><div class="price">${formatted(estimate(crew) * (annual ? 12 : 1))} € <span>HT</span></div><p>${crew > 3 ? "15 € + " + crew + " × 3 € par mois" : "Aucun abonnement à régler pour cet effectif."}</p>`;
  function setCrew(n) {
    crew = Math.max(1, Math.min(9999, Math.round(n)));
    $("#headcount").value = crew;
    $("#crewRange").value = Math.min(crew, 100);
    $("#heads").innerHTML = heads();
    $("#amount").innerHTML = amount();
    $(".teamNumber span").textContent = crew === 1 ? "salarié" : "salariés";
  }
  function howTo() {
    const [title, k, copy] = guides[selectedGuide];
    return `<div class="runGuide"><div><h2>Essayer une opération</h2><div class="guideSteps">${guides.map(([label], i) => `<button data-six="tutorial:${i}" aria-pressed="${i === selectedGuide}"><span>${String(i + 1).padStart(2, "0")}</span>${label} ${icon("arrow")}</button>`).join("")}</div></div>
 <section><div class="demoSample">${selectedGuide === 2 ? `<div>${portrait(0, 55)}<b>Léa Martin</b></div><div class="film">${[21, 22, 23].map((n) => `<span>${dayName(n)} ${n}</span>`).join("")}<b>${icon("flag")}Arrivée</b></div>` : `<img alt="" src="/illustrations/personnages/${["carre-explique", "arrive-marche", "", "chapeau-explique", "casquette-bras-croises", "casquette-debout", "marche-telephone", "chignon-pointe", "accroupi-cherche", "assise-reflechit"][selectedGuide]}.svg">${loopingLine()}`}</div>
 <div class="guideDesc"><h3>${title}</h3><p>${copy}</p><button class="button" ${k === "portal" ? 'data-six="as:2"' : 'data-go="' + k + '"'}>Essayer ${icon("arrow")}</button>${out("#videos", "Tutoriels vidéo")}</div></section></div>`;
  }
  function press(q = "") {
    return (
      articles
        .filter((a) => matchKey(a.join(" ")).includes(matchKey(q.trim())))
        .map(
          ([category, title, path, time]) =>
            `<a class="articleLine" href="${official}/ressources/${path}"><span>${category}</span><b>${title}</b><span>${time} min ${icon("arrow")}</span></a>`,
        )
        .join("") || '<p class="quiet">Aucun article trouvé. Essayez un autre mot.</p>'
    );
  }
  function contactUs() {
    return `<div class="printLine"><div><h2>Écrire à Aimen</h2><a href="mailto:contact@rhpilot.fr" class="underline">contact@rhpilot.fr</a></div>
 <form id="draft"><label>Objet<select name="object"><option>Demande de démonstration</option><option>Question sur les tarifs</option><option>Accès anticipé à la paie</option><option>Autre question</option></select></label>
 <label>Votre message<textarea name="body" placeholder="Bonjour Aimen…" required rows="5" maxlength="1200"></textarea></label><p>Le brouillon s’ouvre dans votre messagerie. Vous gardez la main sur l’envoi.</p><button class="button">Préparer l’e-mail ${icon("mail")}</button><span id="mailBackup"></span></form></div>`;
  }
  function publicBody(key) {
    switch (key) {
      case "services":
        return workingIndex();
      case "tarifs":
        return rate();
      case "tutoriels":
        return howTo();
      case "gestion-paie":
        return `<div class="payIntro printLine"><div><h2>Avant le bulletin</h2><p>Dans la démo, vérifiez les variables et téléchargez le fichier du mois. Le calcul de paie est en accès anticipé.</p>${out("#bulletin", "Accéder au simulateur")}</div><div>${payrollTopics.map(([slug, label, copy]) => `<details><summary>${label} ${icon("plus")}</summary><p>${copy}</p>${out("/gestion-paie/" + slug, "Lire la fiche")}</details>`).join("")}</div></div>`;
      case "espace-salarie":
        return `<div class="printLine"><div><h2>Une demande,<br>deux points de vue</h2><p>Essayez les deux rôles dans le même onglet.</p></div><div>${[
          [2, "Julie pose ses dates", "Consulter le solde de congés et déposer une demande.", "as:2"],
          [5000, "Claire décide", "Vérifier le planning de l’équipe puis répondre à Julie.", "toHR"],
          [2, "Julie reçoit la réponse", "Retrouver la décision et la confirmation de congé.", "as:2"],
        ]
          .map(
            ([i, title, s, cmd]) =>
              `<button class="indexRow" data-six="${cmd}">${portrait(i, 60)}<span><b>${title}</b><small>${s}</small></span>${icon("arrow")}</button>`,
          )
          .join("")}</div></div>`;
      case "ressources":
        return `<div class="pressHead row between"><h2>À lire</h2><label>${icon("search")}<input type="search" aria-label="Rechercher un article" id="pressFilter" placeholder="Rechercher un article"></label></div><div id="pressList">${press()}</div>`;
      case "questions":
        return `<div class="printLine"><div><h2>En pratique</h2>${hotLink("#contact", "Écrire à Aimen")}</div><div>${faq.map(([q, a, k, l]) => `<details><summary>${q} ${icon("plus")}</summary><p>${a}</p>${hotLink(k, l)}</details>`).join("")}</div></div>`;
      case "a-propos":
        return `<div class="printLine aboutLetter"><div><h2>Le terrain comme point de départ.</h2>${out("#histoire-video", "Voir le récit en vidéo")}</div><div><p>J’ai fait mon Bachelor RH dans une start-up de bornes de recharge électrique. Pour mon Master, j’ai rejoint un groupe de treize cabinets d’ophtalmologie.</p><p>Dans les deux équipes, il fallait passer d’un fichier à un e-mail, puis à un agenda pour savoir où en était une embauche. À la fin, on revenait toujours à la même question.</p><blockquote>Qu’est-ce qu’il reste à faire, et qui s’en occupe ?</blockquote><p>J’ai créé RH Pilot pour qu’on puisse ouvrir le dossier d’une personne et trouver ces deux réponses au même endroit.</p><p class="signature">Aimen El Housseini</p>${hotLink("people", "Voir les dossiers")}</div></div>`;
      case "securite":
        return `<div class="printLine"><h2>Vos données</h2><div><h3>Dans la démonstration</h3><p>Utilisez des données fictives. Les deux rôles partagent le même onglet pour vous permettre d’essayer un parcours complet. La réinitialisation efface les essais de cet onglet.</p><h3>Dans le logiciel RH Pilot</h3><p>Pour le détail de l’hébergement, de l’authentification, des accès et des prestataires, consultez la documentation du service.</p>${out("#engagements", "Sécurité du logiciel")}<br>${out("/confidentialite", "Politique de confidentialité")}</div></div>`;
      case "contact":
        return contactUs();
    }
  }
  function routePublic(scroll = true) {
    const hash = location.hash.slice(1);
    const key = Object.hasOwn(routes, hash) ? hash : section;
    const isPublic = !!key && !Object.values(viewRoutes).includes(location.hash) && !hash.startsWith("dossier-");
    const node = $("#publicPage");
    if (isPublic && expanded) {
      dossier = null;
      drawer = null;
      returnPoint = null;
      view = "timeline";
      displayFull(false, false);
    }
    host.classList.toggle("publicSite", isPublic);
    node.hidden = !isPublic;
    if (isPublic) {
      siteOrigin = location.pathname + location.hash;
      document.title = routes[key][0] + " · RH Pilot";
      node.innerHTML = publicHeader(key) + '<section class="wrap paperBody">' + publicBody(key) + "</section>";
      if (scroll && hash) frameNext(() => document.getElementById(hash)?.scrollIntoView({ behavior: "instant" }));
    } else if (!Object.values(viewRoutes).includes(location.hash) && !key.startsWith("dossier-")) {
      node.replaceChildren();
      siteOrigin = "";
      document.title = originalTitle;
      frameNext(() => {
        layoutArt();
        if (scroll && key === "top") window.scrollTo({ top: 0, behavior: "instant" });
        else if (scroll && ["accueil", "conges", "logiciel", "histoire"].includes(key))
          document.getElementById(key)?.scrollIntoView({ behavior: "instant" });
      });
    }
    $$("#nav a").forEach((el) => {
      if (el.getAttribute("href") === "/" + key) el.setAttribute("aria-current", "page");
      else el.removeAttribute("aria-current");
    });
    return isPublic;
  }
  function publicClick(cmd, arg) {
    if (cmd === "annual") {
      annual = !annual;
      $("#amount").innerHTML = amount();
      $('[data-six="annual"]').textContent = annual ? "Afficher le mois" : "Estimer sur douze mois";
    } else if (cmd === "tutorial") {
      selectedGuide = +arg;
      $(".paperBody").innerHTML = howTo();
      if (small()) $(".demoSample").scrollIntoView({ block: "start" });
      else $('[data-six="tutorial:' + arg + '"]').focus({ preventScroll: true });
    } else if (cmd === "guide") {
      location.assign("/#demo");
    } else return false;
    return true;
  }
  listen(doc, "input", (e) => {
    const f = e.target;
    if (f.id === "crewRange" || (f.id === "headcount" && f.validity.valid)) setCrew(+f.value);
    if (f.id === "pressFilter") $("#pressList").innerHTML = press(f.value);
  });
  listen(doc, "change", (e) => {
    if (e.target.id === "headcount") setCrew(+e.target.value || 1);
  });
  listen(doc, "submit", (e) => {
    if (e.target.id !== "draft") return;
    e.preventDefault();
    const f = e.target.elements;
    const link =
      "mailto:contact@rhpilot.fr?subject=" +
      encodeURIComponent(f.object.value) +
      "&body=" +
      encodeURIComponent(f.body.value);
    $("#mailBackup").innerHTML = ' <a class="underline" href="' + link + '">Rouvrir le brouillon</a>';
    location.href = link;
  });

  // seven/motion.js
  if (!host) {
    const markup = section
      ? publicHeader(section) + '<section class="wrap paperBody">' + publicBody(section) + "</section>"
      : "";
    let html = template.replace('<div id="board"></div>', () => '<div id="board">' + timeline() + "</div>");
    if (section)
      html = html
        .replace(
          '<main id="publicPage" class="outside" hidden></main>',
          () => '<main id="publicPage" class="outside">' + markup + "</main>",
        )
        .replace('href="#logiciel"', 'href="#publicPage"')
        .replace('<h1 id="headline">Gardez le fil.</h1>', '<div id="headline">Gardez le fil.</div>');
    return html.replace(/<i data-icon="([^"]+)"><\/i>/g, (_, name) => icon(name));
  }
  if (host.cancelOpening) {
    const show = host.classList.contains("opening");
    host.cancelOpening();
    if (show) host.classList.add("opening");
  }
  let dragCooldown = false,
    drag = null;
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  let geom = null,
    artRAF = 0,
    artTime = 0;
  const impulse = { x: 0, y: 0, t: 0 };
  function layoutArt() {
    if (!host.isConnected || expanded || host.classList.contains("publicSite")) return;
    const rect = $(".theatre").getBoundingClientRect();
    const toLocal = (selector) => {
      const r = $(selector).getBoundingClientRect();
      return { x: r.x - rect.left, y: r.y - rect.top, w: r.width, h: r.height };
    };
    const l = toLocal(".left .pin"),
      r = toLocal(".right .pin"),
      title = toLocal("#headline");
    const tx = rect.width / 2 + title.w / 2,
      ty = title.y + title.h * (small() ? 0.93 : 0.85);
    const loop = Math.min(20, 0.27 * title.h);
    geom = { l, r, title, tx, ty, loop, width: rect.width, height: rect.height };
    paintThread(performance.now());
  }
  function paintThread(time) {
    if (!geom || expanded) return;
    const { l, r, title, tx, ty, loop: k, width: w } = geom;
    const lx = w - tx;
    const amp = motionOK()
      ? Math.max(0, 1 - (time - impulse.t) / 1200) * Math.sin((time - impulse.t) * 0.011) * impulse.y
      : 0;
    const a = amp * (1 - impulse.x / w),
      b = (amp * impulse.x) / w;
    let d;
    if (small()) {
      d = `M-2 ${l.y + 14}Q${l.x * 0.6} ${l.y + 18} ${l.x} ${l.y} C${l.x + 4} ${l.y - 48} ${-w * 0.1} ${ty} ${lx} ${ty}`;
    } else {
      d = `M-2 ${l.y - 20 + a} C${l.x * 0.4} ${l.y + 28 + a} ${l.x * 0.72} ${l.y + 27 + a} ${l.x} ${l.y} Q${(lx + l.x) / 2} ${ty - 14 + a} ${lx} ${ty}`;
    }
    const y = ty + 7;
    d += ` C${lx + title.w * 0.28} ${y + 4 + a * 0.25} ${tx - 52} ${y - 9 + b * 0.2} ${tx} ${y}`;
    if (small()) {
      d += ` C${w * 1.1} ${y + 8} ${r.x - 4} ${r.y - 58} ${r.x} ${r.y}Q${w - 16} ${r.y + 19} ${w + 3} ${r.y + 7}`;
    } else {
      const gap = r.x - tx;
      const kx = tx + k * 1.05;
      d += ` C${tx + k * 2} ${y + 7} ${kx + k * 1.55} ${y - 2 * k} ${kx} ${y - 1.6 * k} C${kx - k * 1.3} ${y - 1.25 * k} ${kx - 0.4 * k} ${y + 0.8 * k} ${kx + 1.6 * k} ${y + 0.7 * k} C${kx + 1.6 * k + gap * 0.23} ${y + 0.66 * k + b} ${r.x - gap * 0.2} ${r.y + 4 + b} ${r.x} ${r.y} S${w - 45} ${r.y - 70 + b} ${w + 2} ${r.y - 46 + b}`;
    }
    $("#string").setAttribute("d", d);
    const envelope = $(".mail");
    const x = small() ? w * 0.9 : l.x + (lx - l.x) * 0.54;
    const yy = small() ? ty - 15 : (ty * 3 + l.y) / 4 - 31 + a * 0.57;
    envelope.style.left = x + "px";
    envelope.style.top = yy + "px";
    envelope.style.setProperty("--tilt", small() ? "10deg" : "-13deg");
    if (Math.abs(impulse.y) > 0 && time - impulse.t < 1200) {
      cancelAnimationFrame(artRAF);
      artRAF = frameNext(paintThread);
    }
  }
  listen($(".theatre"), "pointermove", (ev) => {
    if (!geom || small() || !motionOK() || ev.pointerType === "touch") return;
    const y = ev.clientY - $(".theatre").getBoundingClientRect().top;
    const t = performance.now();
    if (Math.abs(y - geom.ty) < 42 && t - impulse.t > 290) {
      Object.assign(impulse, { x: ev.clientX, y: clamp(ev.movementY * 3, -17, 17) || 9, t });
      paintThread(t);
    }
  });
  document.fonts.ready.then(() => {
    if (!life.signal.aborted) layoutArt();
  });
  listen(win, "load", layoutArt);
  listen(win, "resize", () => {
    layoutArt();
    if (drag) drop(null, false);
  });
  observe($(".theatre"), layoutArt);
  function closeNav() {
    $("#nav").classList.remove("active");
    $("#hamburger").setAttribute("aria-expanded", "false");
    $$("header details").forEach((node) => (node.open = false));
  }
  $("#hamburger").onclick = () => {
    const active = $("#nav").classList.toggle("active");
    $("#hamburger").setAttribute("aria-expanded", active);
  };
  listen(doc, "click", (e) => {
    if (e.target.closest("summary"))
      $$("header details")
        .filter((el) => !el.contains(e.target))
        .forEach((el) => (el.open = false));
    else if (!e.target.closest("#hamburger")) closeNav();
  });
  listen(doc, "keydown", (e) => {
    if (e.key === "Escape") closeNav();
  });
  const trackOf = (id) => $('[data-row="' + id + '"] .calls');
  // Hover or focus ties the event to its exact workday, including multi-day courses.
  const workArea = $("#workspace");
  function shadeDate(pos = -1, count = 1, mode = "scan") {
    const grid = $(".timeline .gridLines");
    if (!grid) return;
    const key = [pos, count, mode].join(":");
    if (grid.dataset.scan === key) return;
    grid.dataset.scan = key;
    const last = Math.min(9, pos + count);
    $$(".timeline .tick").forEach((tick, i) => {
      if (pos >= 0 && i >= pos && i < last) tick.dataset.tone = mode;
      else delete tick.dataset.tone;
    });
    if (pos < 0) {
      grid.removeAttribute("data-tone");
      return;
    }
    grid.dataset.tone = mode;
    grid.style.setProperty("--first", pos);
    grid.style.setProperty("--days", last - pos);
  }
  function readEvent(e) {
    if (drag || guide) return;
    const el = e.target.closest(".timeline .event,.timeline .tick");
    if (!el) return;
    if (el.dataset.planDay) shadeDate(DAYS.indexOf(+el.dataset.planDay) - start);
    else shadeDate(+el.style.getPropertyValue("--pos"), +el.style.getPropertyValue("--width"));
  }
  function leaveEvent(e) {
    if (drag || guide) return;
    const el = e.target.closest(".timeline .event,.timeline .tick");
    if (el && !el.contains(e.relatedTarget)) shadeDate();
  }
  for (const type of ["pointerover", "focusin"]) listen(workArea, type, readEvent);
  for (const type of ["pointerout", "focusout"]) listen(workArea, type, leaveEvent);

  function stampRow(p, day) {
    const label = $('[data-row="' + p.id + '"] .laneStamp');
    if (label) label.textContent = stampFor(p, day);
  }
  function forecast(p, day, showLabel = true) {
    const plan = movePlan(p, day);
    if (!plan) return;
    const track = trackOf(p.id);
    const tween = drag?.active && motionOK();
    const before = new Map();
    if (tween)
      track
        .querySelectorAll(".event:not(.keydate)")
        .forEach((el) => before.set(el.dataset.signal, el.getBoundingClientRect().left));
    track.innerHTML = lineContent(p, plan);
    stampRow(p, day);
    if (tween)
      track.querySelectorAll(".event:not(.keydate)").forEach((el) => {
        const delta = before.get(el.dataset.signal) - el.getBoundingClientRect().left;
        if (delta)
          el.animate([{ translate: delta + "px 0" }, { translate: "0px 0" }], {
            duration: 148,
            easing: "cubic-bezier(.15,.65,.34,1)",
          });
      });
    const btn = track.querySelector("[data-move]");
    if (!btn) return;
    btn.classList.add("pickedUp");
    if (showLabel) {
      const label = document.createElement("span");
      label.className = "moveTip";
      label.textContent = pretty(day);
      btn.appendChild(label);
    }
  }
  function drawDrop(d, day, reason) {
    const p = d.p,
      key = milestone(p);
    const col = day == null ? -1 : DAYS.indexOf(day) - start;
    const result = reason ? { reason } : checkMove(p, day);
    d.reason = result.reason;
    d.to = day;
    shadeDate(col, result.reason ? 1 : key.span, result.reason ? "blocked" : "moving");
    const tip = d.tip;
    tip.classList.toggle("blocked", !!result.reason);
    if (result.reason) {
      trackOf(p.id).innerHTML = lineContent(p);
      stampRow(p);
      tip.innerHTML = `<b>${day == null ? "Déplacement annulé" : dayName(day) + " " + short(day) + " · Date indisponible"}</b><span>${esc(result.reason)}</span>`;
    } else {
      forecast(p, day, false);
      const changes = relatedChanges(p, result.days);
      const date = dayName(day) + " " + (key.span === 1 ? short(day) : day + " au " + short(shift(day, key.span - 1)));
      const linked = changes.length ? changes.map((t) => esc(t.label) + " le " + t.to).join(" · ") : "";
      tip.innerHTML = `<b>${esc(key.label)} · ${date}</b>${linked ? "<span>" + linked + "</span>" : ""}`;
    }
    const rect = tip.getBoundingClientRect();
    const x = d.left + (col < 0 ? DAYS.indexOf(d.from) - start + 0.5 : col + 0.5) * d.col;
    tip.style.left = clamp(x - rect.width / 2, 8, document.documentElement.clientWidth - rect.width - 8) + "px";
    const above = d.center - rect.height - 32;
    tip.style.top = (above > 6 ? above : d.center + 34) + "px";
  }
  listen(workArea, "pointerdown", (e) => {
    const target = e.target.closest("[data-move]");
    if (!target || guide || e.button !== 0 || drag || e.isPrimary === false) return;
    const p = get(target.dataset.move),
      rect = trackOf(p.id).getBoundingClientRect();
    const from = milestone(p).day;
    const grip = clamp(
      Math.floor((9 * (e.clientX - rect.left)) / rect.width) - (DAYS.indexOf(from) - start),
      0,
      milestone(p).span - 1,
    );
    drag = {
      p,
      grip,
      from,
      to: from,
      x: e.clientX,
      y: e.clientY,
      col: rect.width / 9,
      left: rect.left,
      right: rect.right,
      center: rect.top + rect.height / 2,
      halfHeight: rect.height / 2,
      id: e.pointerId,
      active: false,
    };
  });
  function followPointer(e) {
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    let fresh = false;
    if (!drag.active) {
      if (Math.abs(dx) < (e.pointerType === "touch" ? 8 : 5)) return;
      if (e.pointerType === "touch" && Math.abs(dy) > Math.abs(dx)) return;
      drag.active = true;
      fresh = true;
      workArea.setPointerCapture(e.pointerId);
      host.classList.add("dragging");
      drag.tip = document.createElement("div");
      drag.tip.className = "dropDates";
      drag.tip.setAttribute("role", "status");
      drag.tip.setAttribute("aria-atomic", "true");
      host.appendChild(drag.tip);
      clearMessage();
    }
    if (e.cancelable) e.preventDefault();
    const day = dragTarget(drag, e.clientX, e.clientY);
    if (fresh || day !== drag.to) drawDrop(drag, day, day == null ? "Le pointeur est hors de la ligne." : "");
  }
  listen(doc, "pointermove", followPointer, { passive: false });
  function drop(e, commit) {
    if (!drag || (e && drag.id !== e.pointerId)) return;
    const d = drag;
    drag = null;
    if (!d.active) return;
    const { id, p, from } = d;
    if (workArea.hasPointerCapture(id)) workArea.releasePointerCapture(id);
    d.tip.remove();
    host.classList.remove("dragging");
    dragCooldown = true;
    setTimeout(() => (dragCooldown = false), 80);
    const to = commit && e ? dragTarget(d, e.clientX, e.clientY) : null;
    const reason = to == null ? "Déplacement annulé." : checkMove(p, to).reason;
    if (!reason && to !== from) {
      reschedule(p, to);
    } else {
      const track = trackOf(p.id);
      if (track) {
        track.innerHTML = lineContent(p);
        stampRow(p);
      }
      shadeDate();
      if (reason) message(to == null ? reason : "Date inchangée. " + reason);
    }
  }
  listen(doc, "pointerup", (e) => drop(e, true));
  listen(doc, "pointercancel", (e) => drop(e, false));
  listen(workArea, "lostpointercapture", (e) => {
    if (drag?.active && e.target === workArea) drop(e, false);
  });
  listen(win, "blur", () => drop(null, false));
  listen(
    win,
    "scroll",
    () => {
      if (drag?.active) drop(null, false);
    },
    { passive: true },
  );

  loadLocal();
  render();
  openRoute();
  if (location.hash === "#logiciel") frameNext(() => $("#logiciel").scrollIntoView());
  layoutArt();

  // The guided run drives a separate copy of the demo state. Closing restores the visitor's work.
  const tourLength = 18200;
  function startGuide() {
    if (guide) {
      endGuide(false);
      return;
    }
    closeNav();
    clearMessage();
    guide = {
      saved: { data, view, start, selection, undoData, interacted, filterDay, planDay },
      elapsed: 0,
      stamp: 0,
      paused: false,
      cue: -1,
      raf: 0,
    };
    undoData = null;
    data = makeData();
    selection = "all";
    view = "timeline";
    start = HOME;
    drawer = null;
    planDay = null;
    host.classList.add("onTour");
    host.querySelectorAll(".outside:not(.theatre)").forEach((el) => (el.inert = true));
    host.querySelector(".cta [data-go]").inert = true;
    $("#watch").innerHTML = icon("cross") + "Fermer la démo";
    $("#player").innerHTML = `<div class="playLine"></div>
 <button data-player="pause" aria-label="Mettre en pause">${icon("pause")}</button>
 <div role="status" id="caption"></div>
 <div class="progressTime" aria-hidden="true">0:00 / 0:18</div>
 <button data-player="take" class="take">Prendre la main</button>
 <button data-player="close" aria-label="Quitter la démo">${icon("cross")}</button>`;
    render();
    const y = $("#workspace").getBoundingClientRect();
    const delta = Math.max(16, (innerHeight - y.height) / 2);
    window.scrollTo({ top: window.scrollY + y.top - delta, behavior: motionOK() ? "smooth" : "instant" });
    $("[data-player=pause]").focus({ preventScroll: true });
    guide.raf = frameNext(tickGuide);
  }
  function endGuide(take) {
    if (!guide) return;
    cancelAnimationFrame(guide.raf);
    const snapshot = guide.saved;
    guide = null;
    host.classList.remove("onTour");
    host.querySelectorAll(".outside").forEach((el) => (el.inert = false));
    $(".cta [data-go]").inert = false;
    $("#watch").innerHTML = icon("playCircle") + "Voir la démo";
    $("#player").replaceChildren();
    $("#pointer").style.opacity = 0;
    $("#veil").inert = false;
    drawer = null;
    // Only merge the changes the demo actually showed, never discard added records.
    const visited = data[0];
    ({ data, view, start, selection, undoData, interacted, filterDay, planDay } = snapshot);
    if (take) {
      keepUndo();
      if (milestone(visited).day === 23 && movePlan(get(0), 23)) {
        reschedule(get(0), 23, false);
        if (visited.steps[1].done) get(0).steps[1].done = true;
        saveChanges();
      }
      view = "timeline";
      selection = "all";
      start = HOME;
    }
    render();
    if (take) {
      message("À vous de jouer.", "");
      $('[data-move="0"]')?.focus({ preventScroll: true });
    } else {
      $("#watch").focus({ preventScroll: true });
    }
  }
  function togglePlay() {
    const control = $("[data-player=pause]");
    guide.paused = !guide.paused;
    control.innerHTML = icon(guide.paused ? "playSolid" : "pause");
    control.setAttribute("aria-label", guide.paused ? "Reprendre" : "Mettre en pause");
    guide.stamp = 0;
    if (!guide.paused) guide.raf = frameNext(tickGuide);
    else cancelAnimationFrame(guide.raf);
  }
  function playerInput(action) {
    if (!guide) return;
    if (action === "close") endGuide(false);
    else if (action === "pause") togglePlay();
    else if (action === "replay") {
      endGuide(false);
      startGuide();
    } else endGuide(true);
  }
  function aimAt(el, dx = 0, dy = 0) {
    if (!el) return;
    const app = $("#workspace").getBoundingClientRect(),
      r = el.getBoundingClientRect();
    const point = $("#pointer");
    point.style.opacity = 1;
    point.style.transform = `translate3d(${r.left + r.width * 0.5 - app.left + dx}px,${r.top + r.height * 0.5 - app.top + dy}px,0)`;
  }
  function pulse() {
    const tip = $("#pointer");
    if (motionOK()) tip.animate([{ scale: "1" }, { scale: ".77" }, { scale: "1" }], { duration: 280 });
  }
  function say(caption) {
    $("#caption").textContent = caption;
  }
  function slideMilestones(day) {
    const track = trackOf(0);
    const points = [...track.querySelectorAll(".event")].map((e) => e.getBoundingClientRect().left);
    forecast(get(0), day, true);
    if (motionOK())
      track.querySelectorAll(".event").forEach((el, i) => {
        const dx = points[i] - el.getBoundingClientRect().left;
        el.animate([{ translate: dx + "px 0" }, { translate: "0px 0" }], {
          duration: 440,
          easing: "cubic-bezier(.15,.83,.3,1)",
          delay: (3 - i) * 60,
        });
      });
    const target = track.querySelector("[data-move]");
    // The cursor follows the centre of the target calendar column.
    const r = track.getBoundingClientRect();
    const to = r.left + ((DAYS.indexOf(day) - start + 0.5) / 9) * r.width;
    aimAt(target, to - target.getBoundingClientRect().left - target.getBoundingClientRect().width / 2, 4);
  }
  const cues = [
    [
      0,
      () => {
        say("Léa arrivera mercredi 23 au lieu du lundi 21.");
        aimAt($(".tick.now"), 12, 22);
      },
    ],
    [
      780,
      () => {
        $('[data-row="0"]').classList.add("glow");
        aimAt($('[data-move="0"]'), 6, 3);
      },
    ],
    [
      2100,
      () => {
        pulse();
        forecast(get(0), 21);
      },
    ],
    [2700, () => slideMilestones(22)],
    [3380, () => slideMilestones(23)],
    [
      4260,
      () => {
        reschedule(get(0), 23, false);
        say("Le matériel et les accès se décalent. Le contrat signé reste au 14.");
        $('[data-row="0"]').classList.add("glow");
        aimAt($('[data-move="0"]'), 14, 12);
      },
    ],
    [5400, () => aimAt($('[data-row="0"] .who'), 15, 0)],
    [
      6700,
      () => {
        pulse();
        openProfile(0);
        say("Dans la fiche de Léa, Thomas retrouve ses nouvelles échéances.");
        $("#pointer").style.opacity = 0;
      },
    ],
    [
      7600,
      () => {
        const item = $('[data-history="1"]');
        const body = $(".sheetBody");
        body.scrollTop = Math.max(0, item.offsetTop - body.clientHeight * 0.49);
        aimAt(item.querySelector(".check"), 0, 2);
      },
    ],
    [
      9270,
      () => {
        pulse();
        get(0).steps[1].done = true;
        drawer.highlight = 1;
        drawDrawer();
        aimAt($('[data-history="1"] .check'));
        say("L’ordinateur est prêt. Thomas coche son étape.");
      },
    ],
    [
      11100,
      () => {
        $("#pointer").style.opacity = 0;
        hideProfile();
        aimAt($('[data-view="table"]'), 4, 6);
      },
    ],
    [
      12200,
      () => {
        pulse();
        updateView("table");
        say("La prochaine tâche de Thomas apparaît dans le tableau.");
        $('[data-row="0"]').classList.add("glow");
        aimAt($(".nextStep"), 30, 7);
      },
    ],
    [
      14800,
      () => {
        aimAt($('[data-view="timeline"]'), 4, 6);
      },
    ],
    [
      15600,
      () => {
        pulse();
        updateView("timeline");
        say("Il reste à créer les accès le 22 et à accueillir Léa le 23.");
        $('[data-row="0"]').classList.add("glow");
        $("#pointer").style.opacity = 0;
      },
    ],
    [
      tourLength,
      () => {
        say("Déplacez une autre date ou ouvrez le dossier de Léa.");
        const btn = $("[data-player=pause]");
        btn.dataset.player = "replay";
        btn.setAttribute("aria-label", "Rejouer");
        btn.innerHTML = icon("reset");
      },
    ],
  ];
  function tickGuide(time) {
    if (!guide || guide.paused) return;
    const g = guide;
    if (g.stamp && !document.hidden) g.elapsed = Math.min(tourLength, g.elapsed + Math.max(0, time - g.stamp));
    g.stamp = time;
    while (g.cue < cues.length - 1 && g.elapsed >= cues[g.cue + 1][0]) cues[++g.cue][1]();
    $(".playLine").style.transform = "scaleX(" + Math.min(g.elapsed / tourLength, 1) + ")";
    $(".progressTime").textContent = "0:" + String(Math.floor(g.elapsed / 1000)).padStart(2, "0") + " / 0:18";
    if (g.elapsed < tourLength) g.raf = frameNext(tickGuide);
  }
  listen($("#watch"), "click", startGuide);
  listen(doc, "visibilitychange", () => {
    if (guide) guide.stamp = 0;
  });

  // seven/intro.js

  // A single clock for the skyline, the two strokes of the mark and the hand-off to the header.
  (() => {
    const root = host;
    const sheet = $("#oPaper"),
      mark = $("#oMark"),
      hero = $(".theatre");
    const limit = (x) => Math.max(0, Math.min(x, 1));
    const smooth = (x) => x * x * (3 - 2 * x);
    const out = (x) => 1 - Math.pow(1 - x, 3);
    const mix = (a, b, t) => a + (b - a) * t;
    let frame, timer, listeners;

    function finish() {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      listeners?.abort();
      root.classList.remove("opening");
      sheet.replaceChildren();
      sheet.removeAttribute("style");
      mark.removeAttribute("style");
      for (const name of ["--draw", "--letter", "--spark"]) hero.style.removeProperty(name);
    }
    function city(side, x, y, s) {
      const west = side === "west",
        full = side === "full";
      const w = (west ? 375 : full ? 600 : 284) * s,
        h = (full ? 159 : 171) * s;
      return skyline(side).replace(
        "<svg ",
        `<svg x="${x}" y="${y - (full ? 135 : 147) * s}" style="--sw:${w}px;--sh:${h}px" width="${w}" height="${h}" `,
      );
    }
    function compose(w, h, header) {
      const stack = w < 865 && h > 390;
      const scale =
        (stack ? Math.min(w * 0.665, 352, h * 0.69) : Math.min(w * 0.325, 510, (h - header.height) * 1.6)) / 215;
      const x = (w - 215 * scale) / 2;
      const floor = header.bottom + (h - header.bottom) * 0.48;
      const base = floor + (stack ? -Math.min(66, h * 0.07) : 22 * scale);
      const y = base - 55.5 * scale;
      const rx = x + 205 * scale,
        ry = base;
      const footX = x + 5.5 * scale,
        footY = y + 47.5 * scale;
      const space = stack ? Math.min(64, x * 0.95) : Math.min(x * 0.23, 112);
      const l = footX - space,
        r = rx + space * 0.78;
      const westS = Math.min(l / 375, 1.56, Math.max(0.34, (base - header.bottom - 4) / 147));
      const eastS = Math.min((w - r) / 284, westS * 1.1);
      const lowerS = Math.min(w / 603, (h - base - 42) / 188, 1.2);
      const rail = base + (stack ? Math.min(180, lowerS * 159 + Math.min(32, h * 0.046)) : 0);
      const lowerX = (w - 600 * lowerS) / 2;
      const landscape = stack
        ? city("full", lowerX, rail, lowerS)
        : city("west", l - westS * 375, base, westS) + city("east", r, base, eastS);
      // A small loop takes the line from the tram rail to the foot of the R.
      const a = space;
      const left = `M-3 ${base} H${l} c${a * 0.4} 0 ${a * 0.6} ${-a * 0.43} ${a * 0.36} ${-a * 0.48} c${-a * 0.24} ${-0.05 * a} ${-0.2 * a} ${a * 0.49} ${a * 0.23} ${a * 0.49} Q${footX - 5 * scale} ${base} ${footX} ${footY}`;
      const right = stack
        ? `M${rx + scale * 6.5} ${ry} C${w - 4} ${ry} ${w - 9} ${ry + 37} ${w - 9} ${rail - 28} Q${w - 9} ${rail} ${w - 43} ${rail} H-4`
        : `M${rx + scale * 6.5} ${ry} C${rx + space * 0.25} ${ry} ${r - space * 0.4} ${ry + space * 0.15} ${r} ${ry} H${w + 3}`;
      sheet.innerHTML = `<svg class="panorama" viewBox="0 0 ${w} ${h}" fill="none">
   <defs><clipPath id="oHorizon"><rect x="-5" y="-15" width="610" height="134"/></clipPath></defs>
   <g class="cityInk">${landscape}</g>
   <g stroke="#d2381f" stroke-linecap="round" stroke-width="${Math.min(3, Math.max(1.7, scale * 1.5))}">
    <path pathLength="1" stroke-dasharray="1" class="incoming" d="${left}"/>
    <path pathLength="1" stroke-dasharray="1" class="outgoing" d="${right}"/>
   </g>
   <circle class="oIris" cx="${rx}" cy="${ry}" r="0" stroke="#d2381f" stroke-width="${4.4 * scale}"/>
  </svg>`;
      const art = sheet.querySelector(".cityInk"),
        sun = art.querySelector(".decSun");
      sun.setAttribute("clip-path", "url(#oHorizon)");
      const iris = sheet.querySelector(".oIris");
      const tram = art.querySelector(".tramway"),
        birds = art.querySelectorAll(".birds");
      const leftLine = $(".incoming"),
        rightLine = $(".outgoing");
      const [ink, underline, ring, letterH, pilot] = mark.querySelector("svg").children;
      const dest = $(".mast .brand img").getBoundingClientRect();
      const endScale = dest.width / 215;
      const endY = dest.top + (dest.height - 64 * endScale) / 2;
      const maxRadius = Math.hypot(Math.max(rx, w - rx), Math.max(ry, h - ry)) + 5;
      const draw = (node, v) => {
        node.style.opacity = v > 0 ? 1 : 0;
        node.style.strokeDasharray = "1";
        node.style.strokeDashoffset = 1 - v;
      };
      const letter = (node, v) => {
        node.style.opacity = limit(v * 2);
        node.style.transform = `translateY(${(1 - v) * 7}px)`;
        node.style.clipPath = `inset(0 ${(1 - v) * 100}% 0 0)`;
      };
      const mask = CSS.supports("mask-image", "radial-gradient(black,transparent)");
      return (ms) => {
        const at = (s, t) => limit((ms - s) / (t - s));
        // The skyline belongs to the dashboard too. Its tram runs on the same line.
        const show = out(at(0, 460));
        const recede = 1 - smooth(at(1560, 1870));
        art.style.opacity = (0.28 + show * 0.72) * recede;
        sun.setAttribute("cy", 74 + 44 * (1 - out(at(10, 820))));
        tram.style.setProperty(
          "--tx",
          mix(stack ? 22 : -86, stack ? 431 : 240, 1 - Math.pow(1 - at(0, 2150), 1.52)) + "px",
        );
        for (const flock of birds)
          flock.setAttribute(
            "transform",
            `translate(${at(0, 2200) * 32 - 17} ${(stack ? 0 : -20) - 5 * Math.sin(ms * 0.003)})`,
          );
        draw(leftLine, (0.055 + 0.945 * out(at(0, 505))) * (1 - 0.29 * smooth(at(1290, 1610))));
        leftLine.style.opacity = recede;
        draw(ink, smooth(at(292, 790)));
        letter(letterH, out(at(545, 847)));
        letter(pilot, out(at(616, 1040)));
        draw(underline, smooth(at(733, 1045)));
        const pulse = at(972, 1190);
        ring.style.transform = `scale(${out(pulse) + Math.sin(Math.PI * pulse) * 0.19})`;
        draw(rightLine, out(at(1030, stack ? 1500 : 1400)));
        rightLine.style.opacity = recede;
        iris.setAttribute("r", ms > 1300 ? scale * 6.5 : 0);
        // The logo flies on an arc, clearing the opening circle before it reveals the page.
        const fly = smooth(at(1300, 1930));
        const lift = 1 - Math.pow(1 - fly, 1.9);
        const k = mix(scale, endScale, lift);
        const mx = mix(x, dest.left, fly);
        const my = mix(y, endY, lift);
        mark.style.transform = `translate3d(${mx}px,${my}px,0) scale(${k})`;
        mark.style.visibility = "visible";
        const reveal = smooth(at(1410, 2070));
        if (reveal > 0) {
          const radius = 7 * scale + reveal * maxRadius;
          iris.setAttribute("r", radius + 1);
          iris.style.strokeWidth = 2 + (1 - at(1410, 1530)) * (4.4 * scale - 2) + "px";
          iris.style.opacity = 1 - smooth(at(1500, 1700));
          if (mask)
            sheet.style.maskImage = `radial-gradient(circle at ${rx}px ${ry}px,transparent ${radius}px,black ${radius + 1}px)`;
          else sheet.style.opacity = 1 - reveal;
          if (reveal > 0.35) sheet.style.pointerEvents = "none";
        }
        hero.style.setProperty("--draw", 1 - out(at(1500, 2220)));
        hero.style.setProperty("--letter", out(at(1840, 2200)));
        hero.style.setProperty("--spark", out(at(1940, 2220)));
      };
    }
    function play() {
      if (!motionOK() || document.hidden || expanded || guide || window.scrollY > 2) {
        finish();
        return;
      }
      root.classList.add("opening", "openedOnce");
      timer = setTimeout(finish, 2600);
      listeners = new AbortController();
      const options = { capture: true, passive: true, signal: listeners.signal };
      for (const type of ["pointerdown", "wheel", "touchstart", "keydown", "hashchange", "pagehide", "resize", "blur"])
        listen(win, type, finish, options);
      listen(doc, "visibilitychange", finish, options);
      matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", finish, options);
      try {
        sessionStorage.setItem("rhp-opening-v7", "1");
      } catch {}
      const paint = compose(root.clientWidth, innerHeight, $(".mast").getBoundingClientRect());
      const start = performance.now();
      function tick(now) {
        const elapsed = Math.max(0, now - start);
        if (elapsed >= 2220) {
          finish();
          return;
        }
        paint(elapsed);
        frame = frameNext(tick);
      }
      tick(start);
    }
    function replay() {
      finish();
      history.replaceState(null, "", location.pathname + location.search);
      openRoute();
      scrollTo({ top: 0, behavior: "instant" });
      $(".mast .brand").focus({ preventScroll: true });
      play();
    }
    disposables.push(finish);
    $("#replayIntro").onclick = () => (section ? location.assign("/#intro") : replay());
    if (location.hash === "#intro" && !section) {
      history.replaceState(null, "", location.pathname + location.search);
      root.classList.add("opening");
    }
    listen(win, "hashchange", () => {
      if (location.hash === "#intro") replay();
    });
    if (root.classList.contains("opening")) play();
    if (!section && location.hash === "#demo") frameNext(startGuide);
    if (
      section === "services" &&
      (location.hash === "#demo" || new URLSearchParams(location.search).get("demo") === "1")
    )
      expand("day");
  })();

  return () => {
    life.abort();
    disposables.forEach((fn) => fn());
    clearTimeout(noticeTimer);
    rafs.forEach((id) => window.cancelAnimationFrame(id));
    document.documentElement.style.scrollBehavior = "";
  };
}
