import { monthBounds, toIsoDay, addDays } from "@/lib/payroll/bulletin/calendar";
import { monthlyLedger, unitFor } from "@/lib/payroll/monthly-ledger";
import { getBulletinVariable } from "@/lib/payroll/bulletin/variables";
import { effectiveAbsenceEnd } from "@/lib/payroll/work-stoppage";
import { paletteFor } from "@/lib/presence";
import { dateKey } from "@/lib/pilotPlanning";
import { countLeave, unitName } from "./leave";
import { leaveContexts } from "./leave-server";
import {
  type CabinetRow,
  type BatchInfo,
  type Worksheet,
  type Person,
  compareRows,
  monthKey,
  batchCsv,
} from "./format";
import { type Db, type Context, digest, roster, CabinetError } from "./register";

export async function sheet(db: Db, ctx: Context, month: string, staff?: Person[]): Promise<Worksheet> {
  if (!monthKey(month)) throw new CabinetError("Mois de préparation invalide.");
  const { organizationId, payroll } = ctx;
  const [year, num] = month.split("-").map(Number);
  const { first, last } = monthBounds(year, num);
  const [people, manual, absences, batches, period] = await Promise.all([
    staff ?? roster(db, organizationId),
    db.cabinetVariable.findMany({ where: { organizationId, month }, orderBy: { id: "asc" } }),
    db.absence.findMany({
      where: {
        organizationId,
        employee: { deletedAt: null },
        status: { not: "REJECTED" },
        startDate: { lte: new Date(last) },
        OR: [
          { endDate: { gte: new Date(first) } },
          { type: "PAID_LEAVE", endDate: { gte: new Date(addDays(first, -31)) } },
        ],
      },
      select: {
        id: true,
        employeeId: true,
        type: true,
        startDate: true,
        endDate: true,
        status: true,
        returnDate: true,
        returnReasonCode: true,
      },
      orderBy: [{ startDate: "asc" }, { id: "asc" }],
    }),
    db.cabinetBatch.findMany({
      where: { organizationId, month, ...(!payroll ? { includesPayroll: false } : {}) },
      orderBy: { version: "desc" },
      select: { id: true, version: true, destination: true, createdAt: true, checksum: true, revision: true },
    }),
    payroll
      ? db.payrollPeriod.findFirst({
          where: { organizationId, year, month: num },
          select: { id: true, year: true, month: true, status: true },
        })
      : null,
  ]);
  const rows: CabinetRow[] = [],
    issues: Worksheet["issues"] = [];
  const seen = new Set<string>(),
    byId = new Map(people.map((p) => [p.id, p]));
  const demo = people.length > 0 && people.every((p) => p.demo);
  if (!demo && people.some((p) => p.demo))
    issues.push({
      message: "Séparez les fiches de démonstration de votre équipe avant l’export.",
      href: "/dashboard/employees",
    });
  const link = (id: string) =>
    "/dashboard/cabinet?vue=soldes&mois=" + month + "&salarie=" + encodeURIComponent(id);
  const add = (id: string, item: Omit<CabinetRow, "employeeId" | "employee" | "reference">) => {
    const p = byId.get(id);
    if (!p || p.hire > last || (p.until && p.until < first)) {
      issues.push({
        message: "Une variable concerne une fiche absente ou hors contrat ce mois-ci.",
        href: "/dashboard/employees",
      });
      if (!p) {
        if (item.source === "Cabinet")
          rows.push({ ...item, employeeId: id, employee: "Fiche archivée", reference: "" });
        return;
      }
    }
    if (!p.reference && !issues.some((x) => x.href === link(id)))
      issues.push({ message: p.name + " · Associez son matricule.", href: link(id) });
    if (seen.has(item.key))
      issues.push({
        message: p.name + " · " + item.label + " est présent deux fois. Retirez la ligne en double.",
        href: "#lignes",
      });
    seen.add(item.key);
    rows.push({ ...item, employeeId: id, employee: p.name, reference: p.reference });
  };
  for (const entry of manual) {
    const def = getBulletinVariable(entry.code);
    if (!def)
      issues.push({ message: "Variable inconnue. Vérifiez le code " + entry.code + ".", href: "#lignes" });
    add(entry.employeeId, {
      key: "V-" + entry.employeeId + "-" + entry.code,
      code: entry.code,
      label: def?.label ?? entry.code,
      unit: def ? unitFor(def.unit) : "",
      amount: Number(entry.amount),
      source: "Cabinet",
      sourceId: entry.id,
      start: "",
      end: "",
    });
  }
  let includesPayroll = false;
  if (period) {
    const ledger = await monthlyLedger(db, organizationId, period);
    const href = "/dashboard/payroll?periode=" + period.id;
    if (ledger.outside) issues.push({ message: "Vérifiez les lignes hors période dans la paie.", href });
    for (const entry of ledger.rows.filter((r) => !r.absenceId)) {
      includesPayroll = true;
      const [start = "", end = ""] = entry.memo.split(" – ");
      add(entry.employeeId, {
        key: "V-" + entry.employeeId + "-" + entry.code,
        code: entry.code,
        label: entry.label,
        unit: entry.unit,
        amount: entry.value,
        source: "Paie",
        sourceId: entry.id,
        start,
        end,
      });
      if (!entry.checked && period.status === "DRAFT")
        issues.push({
          message: entry.employee + " · Vérifiez la ligne « " + entry.label + " » dans Variables de paie.",
          href,
        });
    }
  }
  let pending = 0;
  const today = dateKey(new Date());
  const paid = absences.filter((a) => a.type === "PAID_LEAVE" && a.status === "VALIDATED");
  const calendars = await leaveContexts(
    db,
    organizationId,
    [...new Set(paid.map((a) => a.employeeId))],
    today > last ? last : today,
    true,
  );
  const countedDays = new Set<string>();
  for (const a of absences) {
    const employee = byId.get(a.employeeId);
    if (!employee) continue;
    const href = "/dashboard/absences?demande=" + encodeURIComponent(a.id);
    const start = toIsoDay(a.startDate),
      end = toIsoDay(a.endDate);
    if (a.status !== "VALIDATED") {
      if (end >= first) pending++;
      continue;
    }
    const core = { key: "A-" + a.id, code: a.type, label: paletteFor(a.type).label, sourceId: a.id };
    if (a.type === "PAID_LEAVE") {
      const { calendar } = calendars.get(a.employeeId)!;
      const result = countLeave(calendar, { start, end }, first, last);
      if (result.issue) {
        if (end < first) continue;
        issues.push({ message: employee.name + " · " + result.issue, href: link(employee.id) });
      } else if (result.days.length) {
        if (result.days.some((d) => countedDays.has(employee.id + "/" + d)))
          issues.push({
            message: employee.name + " · Deux demandes comptent le même jour. Vérifiez le registre.",
            href,
          });
        result.days.forEach((d) => countedDays.add(employee.id + "/" + d));
        add(employee.id, {
          ...core,
          source: "Congés",
          unit: unitName(calendar.method),
          amount: result.days.length,
          start: result.days[0],
          end: result.days[result.days.length - 1],
        });
      } else if (!result.back && end >= first) {
        issues.push({
          message: employee.name + " · Aucune journée de travail sur ces dates. Vérifiez la demande.",
          href,
        });
      }
    } else {
      let effective: string;
      try {
        effective = toIsoDay(effectiveAbsenceEnd(a));
      } catch {
        issues.push({ message: employee.name + " · Reprise à vérifier dans le registre.", href });
        continue;
      }
      const from = start < first ? first : start,
        to = effective > last ? last : effective;
      if (from <= to)
        add(employee.id, {
          ...core,
          source: "Absences",
          unit: "j calendaires",
          amount: 1 + (Date.parse(to) - Date.parse(from)) / 86400000,
          start: from,
          end: to,
        });
    }
  }
  rows.sort((a, b) => a.reference.localeCompare(b.reference, "fr") || a.key.localeCompare(b.key));
  // La revue inclut les alertes et les demandes en attente. Seules les
  // données du fichier déterminent si une nouvelle version est nécessaire.
  const revision = digest([organizationId, month, rows, pending, issues, demo]);
  const contentRevision = digest([organizationId, demo, batchCsv("", month, 0, "", rows)]);
  const events = batches.length
    ? await db.auditLog.findMany({
        where: { organizationId, entityType: "CabinetBatch", entityId: { in: batches.map((b) => b.id) } },
        orderBy: { createdAt: "asc" },
        select: {
          entityId: true,
          createdAt: true,
          action: true,
          metadata: true,
          actor: { select: { firstName: true, lastName: true, email: true } },
        },
      })
    : [];
  const history: BatchInfo[] = batches.map((batch) => {
    const changes = events.filter((e) => e.entityId === batch.id);
    const has = (stage: string) => changes.some((e) => e.action === "cabinet." + stage);
    const author = changes.find((e) => e.action === "cabinet.prepared")?.actor;
    const display = (who: typeof author) =>
      [who?.firstName, who?.lastName].filter(Boolean).join(" ") || who?.email || "Équipe RH";
    const labels: Record<string, string> = {
      "cabinet.prepared": "Préparation",
      "cabinet.download": "Téléchargement demandé",
      "cabinet.sent": "Remise confirmée",
      "cabinet.checked": "Import contrôlé",
    };
    const trace = changes
      .filter((e) => labels[e.action])
      .map((e) => ({ at: e.createdAt.toISOString(), by: display(e.actor), label: labels[e.action] }));
    return {
      trace,
      id: batch.id,
      created: batch.createdAt.toISOString(),
      month,
      version: batch.version,
      destination: batch.destination,
      checksum: batch.checksum,
      count: Number(
        (changes.find((e) => e.action === "cabinet.prepared")?.metadata as { count?: number })?.count ?? 0,
      ),
      actor: display(author),
      current: batch.revision === contentRevision,
      stage: has("checked") ? "CHECKED" : has("sent") ? "SENT" : has("download") ? "DOWNLOAD" : "READY",
    };
  });
  const base = history.find((b) => b.stage === "SENT" || b.stage === "CHECKED");
  const prior = base
    ? await db.cabinetBatch.findFirstOrThrow({
        where: { id: base.id, organizationId },
        select: { payload: true },
      })
    : null;
  return {
    month,
    periodId: period?.id ?? null,
    revision,
    contentRevision,
    rows,
    issues,
    pending,
    history,
    base: base?.version ?? null,
    changes: compareRows(prior ? (prior.payload as unknown as CabinetRow[]) : [], rows),
    destination: history[0]?.destination ?? "",
    payroll: includesPayroll,
    demo,
  };
}
