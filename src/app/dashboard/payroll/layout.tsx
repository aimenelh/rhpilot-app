import { redirect } from "next/navigation";
import { getPayrollMembership } from "@/lib/payrollAccess";

export const dynamic = "force-dynamic";

// Paie en accès anticipé : réservée aux organisations pilotes (voir lib/payrollAccess).
export default async function PayrollPreviewLayout({ children }: { children: React.ReactNode }) {
  const membership = await getPayrollMembership();
  if (!membership) redirect("/dashboard");

  return <>{children}</>;
}
