import { notFound, redirect } from "next/navigation";
import { getCurrentMembership } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { eventAccessWhere } from "@/lib/accessPolicy";
export const dynamic = "force-dynamic";

// Keep saved links, notifications and reminders pointing at the single dossier.
export default async function EventDetailPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: { flash?: string; etape?: string };
}) {
  const member = await getCurrentMembership();
  if (!member) redirect("/dashboard");
  const event = await prisma.employeeEvent.findFirst({
    where: {
      id: params.id,
      organizationId: member.organizationId,
      deletedAt: null,
      employee: { deletedAt: null },
      ...eventAccessWhere(member),
    },
    select: { employeeId: true, id: true },
  });
  if (!event) notFound();
  const query = new URLSearchParams({ parcours: event.id });
  if (typeof searchParams.etape === "string") query.set("etape", searchParams.etape.slice(0, 120));
  if (typeof searchParams.flash === "string") query.set("flash", searchParams.flash.slice(0, 200));
  redirect("/dashboard/employees/" + event.employeeId + "?" + query);
}
