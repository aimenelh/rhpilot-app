import Link from "next/link";
import { redirect } from "next/navigation";
import { Icon, PageTop, Art } from "@/components/atelier/Studio";
import { getCurrentMembership } from "@/lib/auth";
import { isOrganizationAdmin } from "@/lib/accessPolicy";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const metadata = { title: "Documents" };

export default async function DocumentsPage({ searchParams }: { searchParams?: { q?: string; page?: string } }) {
  const membership = await getCurrentMembership();
  if (!membership || !isOrganizationAdmin(membership)) redirect("/dashboard");
  const q = typeof searchParams?.q === "string" ? searchParams.q.trim().slice(0, 100) : "";
  const page = Math.min(100000, Math.max(1, parseInt(searchParams?.page || "1", 10) || 1));
  const matches = { contains: q, mode: "insensitive" as const };
  const results = await prisma.employee_documents.findMany({
    where: {
      organizationId: membership.organizationId,
      replacedAt: null,
      ...(q
        ? { OR: [{ title: matches }, { employees: { firstName: matches } }, { employees: { lastName: matches } }] }
        : {}),
      employees: { organizationId: membership.organizationId, deletedAt: null },
    },
    select: {
      id: true,
      title: true,
      publishedAt: true,
      employees: { select: { id: true, firstName: true, lastName: true } },
    },
    orderBy: [{ publishedAt: "desc" }, { id: "asc" }],
    skip: (page - 1) * 50,
    take: 51,
  });
  const documents = results.slice(0, 50);
  return (
    <>
      <PageTop title="Documents" icon="folder">
        <Link href="/dashboard/portail" className="add" aria-label="Partager depuis une fiche salarié">
          <Icon name="plus" />
          <span>Partager un document</span>
        </Link>
      </PageTop>
      <div id="board">
        <div className="office">
          <div className="officeTitle">
            <h2>Dossiers partagés</h2>
            <form method="get" className="row">
              <label className="inSearch">
                <Icon name="search" />
                <input
                  type="search"
                  maxLength={100}
                  name="q"
                  defaultValue={q}
                  aria-label="Rechercher un document ou un salarié"
                  placeholder="Document ou salarié"
                />
              </label>
              <button type="submit" className="tool" aria-label="Rechercher">
                <Icon name="arrow" />
              </button>
              {q ? <Link href="/dashboard/documents">Effacer</Link> : null}
            </form>
          </div>
          <div className="libraryList">
            <div>
              <p>
                {documents.length} document{documents.length === 1 ? "" : "s"}
                {results.length > 50 || page > 1 ? " sur cette page" : ""}
              </p>
              {documents.map((d) => (
                <div key={d.id} className="docItem">
                  <i>
                    <Icon name="file" />
                  </i>
                  <span>
                    <b>
                      <a href={"/api/employee-documents/" + d.id} target="_blank" rel="noopener noreferrer">
                        {d.title}
                      </a>
                    </b>
                    <small>
                      <Link href={"/dashboard/employees/" + d.employees.id + "?onglet=espace"}>
                        {d.employees.firstName} {d.employees.lastName}
                      </Link>{" "}
                      · {d.publishedAt.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })}
                    </small>
                  </span>
                  <a
                    href={"/api/employee-documents/" + d.id}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={"Ouvrir " + d.title}
                  >
                    <Icon name="right" />
                  </a>
                </div>
              ))}
              {!documents.length ? (
                <p className="quiet">{q ? "Aucun résultat pour cette recherche." : "Aucun document partagé."}</p>
              ) : null}
              <div className="row between">
                {page > 1 ? (
                  <Link href={{ pathname: "/dashboard/documents", query: { q, page: page - 1 } }}>Page précédente</Link>
                ) : null}
                {results.length > 50 ? (
                  <Link href={{ pathname: "/dashboard/documents", query: { q, page: page + 1 } }}>Page suivante</Link>
                ) : null}
              </div>
            </div>
            <aside className="docArt">
              <Art asset="/pilot/archives.svg" />
              <Art asset="accroupi-cherche" />
            </aside>
          </div>
        </div>
      </div>
    </>
  );
}
