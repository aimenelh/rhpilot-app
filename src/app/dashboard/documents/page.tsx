import Link from "next/link";
import { redirect } from "next/navigation";
import { FileText, ArrowUpRight } from "lucide-react";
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
    <div className="max-w-5xl">
      <h1 className="text-3xl font-bold tracking-tight">Documents</h1>
      <form method="get" className="flex flex-wrap gap-3 items-center mt-6 text-sm">
        <input
          type="search"
          name="q"
          maxLength={100}
          defaultValue={q}
          aria-label="Rechercher un document ou un salarié"
          placeholder="Document ou salarié"
          className="rounded-lg border border-surface-border px-3 py-2 w-72 max-w-full"
        />
        <button type="submit">Rechercher</button>
        {q && <Link href="/dashboard/documents">Effacer</Link>}
      </form>
      <div className="mt-6 overflow-hidden rounded-xl border border-surface-border bg-white">
        {documents.length ? (
          <ul className="divide-y divide-surface-border">
            {documents.map((document) => (
              <li key={document.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                <FileText size={20} className="text-ink-faint" />
                <div className="min-w-0 flex-1">
                  <a
                    href={`/api/employee-documents/${document.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm font-medium hover:text-brand-primary"
                  >
                    {document.title}
                  </a>
                  <p className="mt-1 text-xs text-ink-faint">
                    <Link href={`/dashboard/employees/${document.employees.id}`} className="hover:underline">
                      {document.employees.firstName} {document.employees.lastName}
                    </Link>{" "}
                    · Publié le {document.publishedAt.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })}
                  </p>
                </div>
                <a
                  href={`/api/employee-documents/${document.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-xs text-brand-primary"
                  aria-label={`Ouvrir ${document.title} dans un nouvel onglet`}
                >
                  Ouvrir <ArrowUpRight size={14} />
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <div className="px-6 py-12 text-center">
            <FileText size={28} className="mx-auto text-ink-faint" />
            <h2 className="mt-4 text-lg font-medium">Les pièces au bon endroit.</h2>
            <p className="mt-2 text-sm text-ink-soft">
              Publiez un document depuis la fiche d’un salarié pour le retrouver ici.
            </p>
            <Link href="/dashboard/employees" className="mt-5 inline-block text-sm text-brand-primary">
              Voir les salariés
            </Link>
          </div>
        )}
      </div>
      <nav className="flex justify-between gap-6 py-5 text-sm" aria-label="Pages des documents">
        {page > 1 && (
          <Link href={{ pathname: "/dashboard/documents", query: { q, page: page - 1 } }}>← Page précédente</Link>
        )}
        {results.length > 50 && (
          <Link className="ml-auto" href={{ pathname: "/dashboard/documents", query: { q, page: page + 1 } }}>
            Page suivante →
          </Link>
        )}
      </nav>
    </div>
  );
}
