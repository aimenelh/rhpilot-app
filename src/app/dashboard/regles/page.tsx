import {PageTop,Icon} from "@/components/atelier/Studio";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentMembership } from "@/lib/auth";
import { isOrganizationAdmin } from "@/lib/accessPolicy";
import { prisma } from "@/lib/prisma";
import { parisDayKey } from "@/lib/hr-rules/engine";
import { loadEngineEmployees, loadLegalContext, loadSimulationAbsences } from "@/lib/hr-rules/server";
import { parseLeaveRuleSpec } from "@/lib/hr-rules/spec";
import { isRuleTranslationEnabled } from "@/lib/hr-rules/translate";
import RulesWorkspace, { type RuleListItem } from "./RulesWorkspace";

export const metadata = { title: "Règles de congés" };
export const dynamic = "force-dynamic";

export default async function HouseRulesPage() {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/dashboard");
  if (!isOrganizationAdmin(membership)) redirect("/dashboard");
  const organizationId = membership.organizationId;

  const [rows, decisions, employees, absences, legalContext] = await Promise.all([
    prisma.hr_rules.findMany({ where: { organizationId }, orderBy: [{ createdAt: "desc" }], take: 200 }),
    prisma.hr_rule_decisions.findMany({ where: { organizationId }, select: { ruleIds: true, decidedBy: true, followedRules: true }, orderBy: { createdAt: "desc" }, take: 5000 }),
    loadEngineEmployees(organizationId),
    loadSimulationAbsences(organizationId),
    loadLegalContext(organizationId),
  ]);

  const stats = new Map<string, { automatic: number; followed: number; overridden: number }>();
  for (const decision of decisions) {
    for (const ruleId of decision.ruleIds) {
      const entry = stats.get(ruleId) ?? { automatic: 0, followed: 0, overridden: 0 };
      if (decision.decidedBy === "RULE") entry.automatic += 1;
      else if (decision.followedRules) entry.followed += 1;
      else entry.overridden += 1;
      stats.set(ruleId, entry);
    }
  }

  const rules: RuleListItem[] = rows.flatMap((row) => {
    const parsed = parseLeaveRuleSpec(row.spec);
    if (!parsed.ok) return [];
    return [{
      id: row.id,
      lineageId: row.lineageId,
      version: row.version,
      title: row.title,
      sourceText: row.sourceText,
      spec: parsed.spec,
      mode: row.mode === "AUTO_APPROVE" ? "AUTO_APPROVE" : "PROPOSE",
      status: row.status === "ACTIVE" ? "ACTIVE" : "ARCHIVED",
      effectiveFrom: row.effectiveFrom.toISOString().slice(0, 10),
      createdAt: row.createdAt.toISOString(),
      archivedAt: row.archivedAt?.toISOString() ?? null,
      stats: stats.get(row.id) ?? { automatic: 0, followed: 0, overridden: 0 },
    }];
  });

  return (
    <><PageTop icon="sun" title="Congés et absences"><Link className="add" href="/dashboard/absences"><Icon name="left"/>Demandes</Link></PageTop>
    <div id="board"><div className="office config"><div className="officeTitle"><h2>Règles de congés</h2></div><div className="studioNative">
      <RulesWorkspace
        rules={rules}
        employees={employees.map((employee) => ({ ...employee, hireDate: employee.hireDate.toISOString() }))}
        absences={absences.map((absence) => ({ ...absence, startDate: absence.startDate.toISOString(), endDate: absence.endDate.toISOString(), createdAt: absence.createdAt.toISOString() }))}
        legalContext={legalContext}
        translationEnabled={isRuleTranslationEnabled()}
        today={parisDayKey(new Date())}
      />
    </div></div></div></>
  );
}
