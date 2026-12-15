import { getAnomalies } from "@/lib/anomalies";
import { getCurrentMemberships } from "@/lib/auth";
import { canUsePayroll } from "@/lib/payrollAccess";
import { isOrganizationAdmin, taskAccessWhere } from "@/lib/accessPolicy";
import { ACTIVE_TASK_SCOPE } from "@/lib/activeTaskScope";
import { prisma } from "@/lib/prisma";
import { isAiEnabled } from "@/lib/ai";
import { PageTop } from "@/components/atelier/Studio";
import { AskAboutOrganization } from "@/components/AskAboutOrganization";
import { dateKey, addDays, asDay } from "@/lib/pilotPlanning";
export const metadata = { title: "Copilote RH" };
export default async function Copilot() {
  const {
    user,
    memberships: [m],
  } = await getCurrentMemberships();
  if (!user || !m) return null;
  const admin = isOrganizationAdmin(m),
    day = dateKey(new Date());
  const tasks = await prisma.task.findMany({
    where: {
      organizationId: m.organizationId,
      AND: [ACTIVE_TASK_SCOPE, taskAccessWhere(m)],
      status: { notIn: ["DONE", "CANCELLED"] },
      dueDate: { gte: asDay(addDays(day, -1)), lt: asDay(addDays(day, 1)) },
    },
    select: {
      id: true,
      dueDate: true,
      label: true,
      employeeEvent: { select: { id: true, employee: { select: { id: true, firstName: true, lastName: true } } } },
    },
    orderBy: { dueDate: "asc" },
  });
  const signals = admin ? await getAnomalies(m.organizationId) : [];
  return (
    <>
      <PageTop title="Copilote RH" icon="compass" />
      <div id="board">
        <AskAboutOrganization
          firstName={user.firstName || ""}
          signals={signals.map((s) => ({
            title: s.message,
            subtitle: s.link?.label || s.action?.label || "Consulter le dossier",
            href:
              s.link?.href ||
              (s.action ? "/dashboard/employees/" + s.action.employeeId + "#lancer-parcours" : "/dashboard/employees"),
          }))}
          aiEnabled={isAiEnabled()}
          admin={admin}
          payroll={admin && canUsePayroll(m)}
          today={tasks
            .filter((t) => dateKey(t.dueDate) === day)
            .map((t) => ({
              title: t.label,
              subtitle: t.employeeEvent.employee.firstName + " " + t.employeeEvent.employee.lastName,
              href: `/dashboard/employees/${t.employeeEvent.employee.id}?parcours=${t.employeeEvent.id}&etape=${t.id}`,
            }))}
        />
      </div>
    </>
  );
}
