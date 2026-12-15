import { redirect } from "next/navigation";
import { getCurrentMembership } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getUserDisplayName } from "@/lib/displayName";
import { isOrganizationAdmin } from "@/lib/accessPolicy";
import { loadSpaceStatuses } from "@/lib/employee-space/admin-summary";
import { PageTop, Icon, dateText } from "@/components/atelier/Studio";
import { Directory } from "@/components/atelier/Directory";
import { dateKey } from "@/lib/pilotPlanning";
export const metadata = { title: "Espace salarié" };
export default async function Portal() {
  const m = await getCurrentMembership();
  if (!m || !isOrganizationAdmin(m)) redirect("/dashboard");
  const people = await prisma.employee.findMany({
    where: { organizationId: m.organizationId, deletedAt: null, isDemoData: false },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      position: true,
      hireDate: true,
      contractType: true,
      managerMembership: { select: { user: { select: { firstName: true, lastName: true, email: true } } } },
    },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
  });
  const status = await loadSpaceStatuses(
    m.organizationId,
    people.map((e) => e.id),
  );
  const labels = {
    NONE: "À inviter",
    ACTIVE: "Activé",
    INVITED: "Invitation envoyée",
    EXPIRED: "Invitation expirée",
    REVOKED: "Accès retiré",
  };
  return (
    <>
      <PageTop title="Espace salarié" icon="phone" />
      <div id="board">
        <div className="office">
          <div className="officeTitle">
            <h2>Les accès</h2>
          </div>
          <details className="studioSwitch">
            <summary>Ouvrir mon espace salarié</summary>
            <p>Cette action quitte l’espace RH. Pour y revenir, utilisez la connexion RH.</p>
            {/* Never prefetch an entry that changes the active authentication context. */}
            <a href="/espace" className="textAction">
              Accéder au portail salarié <Icon name="arrow" />
            </a>
          </details>
        </div>
        <Directory
          portal
          rows={people.map((e) => ({
            id: e.id,
            name: e.firstName + " " + e.lastName,
            job: e.position || "—",
            contract: e.contractType || "—",
            manager: e.managerMembership ? getUserDisplayName(e.managerMembership.user) : "—",
            date: dateText(dateKey(e.hireDate), { day: "numeric", month: "short", year: "numeric" }),
            track: labels[status.get(e.id)?.status || "NONE"],
            tint: status.get(e.id)?.status === "ACTIVE" ? "congé" : "contrat",
          }))}
        />
      </div>
    </>
  );
}
