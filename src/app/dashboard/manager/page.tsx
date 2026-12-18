import Link from "next/link";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { AUTH_CONTEXT_COOKIE } from "@/lib/authContext";
import { PageTop, Icon } from "@/components/atelier/Studio";
import { getCurrentMembership } from "@/lib/auth";
import { loadWorkspace } from "./data";
import { Delegations, MyTeam } from "./Workspace";
import "./manager.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Équipe et congés" };

export default async function ManagerPage() {
  if (cookies().get(AUTH_CONTEXT_COOKIE)?.value === "employee") redirect("/espace");
  const member = await getCurrentMembership();
  if (!member) redirect("/dashboard");
  const data = await loadWorkspace(member);
  if (!data) redirect("/dashboard");
  const admin = member.accessRole !== "MEMBER";
  return (
    <>
      <PageTop title={admin ? "Délégations de congés" : "Mon équipe"} icon="users">
        {admin ? (
          <Link className="textAction" href="/dashboard/absences">
            <Icon name="sun" />
            Demandes
          </Link>
        ) : null}
      </PageTop>
      <div id="board">
        <div className="office managerWorkspace">
          {data.view === "admin" ? (
            <Delegations {...data} />
          ) : data.view === "team" ? (
            <MyTeam {...data} />
          ) : (
            <p>La mise à jour des délégations est en cours. Les RH conservent la main sur les demandes.</p>
          )}
        </div>
      </div>
    </>
  );
}
