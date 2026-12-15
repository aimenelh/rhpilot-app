import type { Prisma } from "@prisma/client";
import { createHash } from "node:crypto";
import { effectiveAbsenceEnd } from "./work-stoppage";
import { entryTabOf } from "./entry-grid";
import { paletteFor } from "../presence";
import { toIsoDay } from "./bulletin/calendar";
export type LedgerRow = {
  id: string;
  employeeId: string;
  employee: string;
  code: string;
  label: string;
  value: number;
  unit: string;
  origin: string;
  memo: string;
  version: string;
  absenceId?: string;
  editable: boolean;
  checked: boolean;
};
export type PeriodRef = { id: string; year: number; month: number; status: string };
export type Ledger = {
  period: PeriodRef;
  rows: LedgerRow[];
  people: { id: string; name: string; partTime: boolean | null }[];
  revision: string;
  pending: number;
  outside: number;
  unresolved: number;
};
export const LEDGER_CHECK = "payroll.variables.review";
const hash = (x: unknown) => createHash("sha256").update(JSON.stringify(x)).digest("hex");
export const unitFor = (code: string) =>
  (({ EUR: "€", HOURS: "h", UNITS: "unités" }) as Record<string, string>)[code] ?? code;
type Dates = { type: string; startDate: Date; endDate: Date; returnDate: Date | null; returnReasonCode: string | null };
export function spanInMonth(a: Dates, first: Date, last: Date) {
  const from = Math.max(+a.startDate, +first),
    to = Math.min(+effectiveAbsenceEnd(a), +last);
  if (to < from) return null;
  return {
    value: Math.floor((to - from) / 86400000) + 1,
    memo: [from, to].map((t) => toIsoDay(new Date(t)).split("-").reverse().join("/")).join(" – "),
  };
}
export function csvForLedger(ledger: Ledger) {
  if (!ledger.rows.length || ledger.outside || ledger.unresolved || ledger.rows.some((r) => !r.checked)) return null;
  const quote = (s: string) => {
    const line = s.replace(/[\n\r\t]+/g, " ");
    return '"' + (/^[\s\uFEFF]*[=+\-@]/.test(line) ? "'" : "") + line.replace(/"/g, '""') + '"';
  };
  const key = ledger.period.year + "-" + String(ledger.period.month).padStart(2, "0");
  const lines = [
    ["Mois", "Salarié", "Variable", "Valeur", "Unité", "Origine", "Période"],
    ...ledger.rows.map((r) => [key, r.employee, r.label, String(r.value).replace(".", ","), r.unit, r.origin, r.memo]),
  ];
  return "\uFEFF" + lines.map((row) => row.map(quote).join(";")).join("\r\n") + "\r\n";
}
export async function monthlyLedger(
  db: Prisma.TransactionClient,
  organizationId: string,
  p: PeriodRef,
): Promise<Ledger> {
  const { id, year, month, status } = p;
  const first = new Date(Date.UTC(year, month - 1, 1)),
    last = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));
  const scope = {
    organizationId,
    deletedAt: null,
    hireDate: { lte: last },
    OR: [{ contractEndDate: null }, { contractEndDate: { gte: first } }],
  };
  const [staff, profiles, values, absences, review] = await Promise.all([
    db.employee.findMany({
      where: scope,
      select: { id: true, firstName: true, lastName: true },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }, { id: "asc" }],
    }),
    db.payrollProfile.findMany({
      where: {
        organizationId,
        effectiveFrom: { lte: last },
        OR: [{ effectiveUntil: null }, { effectiveUntil: { gte: first } }],
      },
      select: { employeeId: true, monthlyHours: true },
      orderBy: { effectiveFrom: "desc" },
    }),
    db.payrollVariable.findMany({
      where: { organizationId, payrollPeriodId: id },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    }),
    db.absence.findMany({
      where: {
        organizationId,
        employee: scope,
        status: { not: "REJECTED" },
        startDate: { lte: last },
        endDate: { gte: first },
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
        updatedAt: true,
      },
      orderBy: [{ startDate: "asc" }, { id: "asc" }],
    }),
    db.auditLog.findFirst({
      where: { organizationId, entityType: "PayrollPeriod", entityId: id, action: LEDGER_CHECK },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { metadata: true },
    }),
  ]);
  const profile = new Map(profiles.reverse().map((p) => [p.employeeId, p.monthlyHours]));
  const people = staff.map((s) => ({
    id: s.id,
    name: (s.firstName + " " + s.lastName).trim(),
    partTime: profile.get(s.id) == null ? null : Number(profile.get(s.id)) < 151.66,
  }));
  const names = new Map(people.map((e) => [e.id, e.name]));
  const data = (review?.metadata as { versions?: unknown } | null)?.versions,
    checked = new Set(Array.isArray(data) ? data : []);
  const rows: LedgerRow[] = [];
  let pending = 0,
    unresolved = 0,
    outside = 0;
  function add(row: Omit<LedgerRow, "version" | "checked">, updatedAt: Date) {
    const version = hash([organizationId, id, updatedAt, row]);
    rows.push({ ...row, version, checked: checked.has(version) });
  }
  for (const a of absences) {
    if (a.status !== "VALIDATED") {
      pending++;
      continue;
    }
    let span;
    try {
      span = spanInMonth(a, first, last);
    } catch {
      unresolved++;
      continue;
    }
    if (!span || !names.has(a.employeeId)) continue;
    add(
      {
        id: "off-" + a.id,
        employeeId: a.employeeId,
        employee: names.get(a.employeeId)!,
        label: paletteFor(a.type).label,
        code: a.type,
        ...span,
        unit: "j calendaires",
        origin: "Absences",
        absenceId: a.id,
        editable: false,
      },
      a.updatedAt,
    );
  }
  for (const v of values) {
    const employee = names.get(v.employeeId);
    if (employee === undefined) {
      outside++;
      continue;
    }
    add(
      {
        id: v.id,
        employeeId: v.employeeId,
        employee,
        code: v.code,
        label: v.label,
        value: Number(v.amount),
        unit: unitFor(v.unit),
        origin: v.source === "MANUAL" ? "Saisie" : v.reference ? "Absences" : "Report",
        memo:
          v.attachmentStart && v.attachmentEnd ? toIsoDay(v.attachmentStart) + " – " + toIsoDay(v.attachmentEnd) : "",
        editable: !v.reference && !!entryTabOf(v.code) && v.source === "MANUAL",
      },
      v.updatedAt,
    );
  }
  const period = { id, year, month, status };
  return {
    period,
    people,
    rows,
    pending,
    unresolved,
    outside,
    revision: hash([period, rows.map((r) => [r.version, r.checked]), pending, unresolved, outside]),
  };
}
