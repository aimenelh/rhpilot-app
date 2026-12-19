import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentMembership } from "@/lib/auth";
import { isOrganizationAdmin } from "@/lib/accessPolicy";
import { PageTop, Icon } from "@/components/atelier/Studio";
import { siteWorkspace } from "./data";
import { Sites } from "./Sites";
import "../settings.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sites et établissements" };
export default async function SitesPage({ searchParams }: { searchParams: { salarie?: string } }) {
  const member = await getCurrentMembership();
  if (!member || !isOrganizationAdmin(member)) redirect("/dashboard/configuration");
  const data = await siteWorkspace(member.organizationId);
  return (
    <>
      <PageTop title="Sites et établissements" icon="users">
        <Link className="textAction" href="/dashboard/configuration">
          <Icon name="left" /> Configuration
        </Link>
      </PageTop>
      <div id="board">
        <div className="office settingsDesk">
          {data ? <Sites {...data} person={searchParams.salarie} /> : <p>La mise à jour des sites est en cours.</p>}
        </div>
      </div>
    </>
  );
}
