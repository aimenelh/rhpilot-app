"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { estimateOwnLeave, estimateRequestedLeave } from "@/app/espace/leaveEstimate";
import { LeaveSummary } from "./LeaveSummary";

export function LeaveEstimate({
  start = "",
  end = "",
  request,
  employee,
}: {
  start?: string;
  end?: string;
  request?: string;
  employee?: string;
}) {
  const key = [request, start, end].join("/");
  const [result, setResult] = useState<{
    key: string;
    value: Awaited<ReturnType<typeof estimateOwnLeave>>;
  }>();
  useEffect(() => {
    if (!request && (!start || !end || end < start)) return;
    let active = true;
    const timer = setTimeout(
      async () => {
        try {
          const value = await (request ? estimateRequestedLeave(request) : estimateOwnLeave(start, end));
          if (active) setResult({ key, value });
        } catch {
          if (active) setResult({ key, value: null });
        }
      },
      request ? 0 : 280,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [key, start, end, request]);
  if (!request && (!start || !end || end < start)) return null;
  const loaded = result?.key === key;
  return (
    <div
      aria-live="polite"
      className="mt-4 rounded-xl border border-surface-border bg-surface-subtle p-4 text-sm"
    >
      {!loaded ? (
        "Estimation en cours…"
      ) : result.value ? (
        <LeaveSummary view={result.value} />
      ) : (
        "Décompte à confirmer par les RH."
      )}
      {loaded &&
        (!result.value?.reference || result.value?.estimate?.after == null) &&
        (request ? (
          <Link
            href={"/dashboard/cabinet?vue=soldes&salarie=" + encodeURIComponent(employee || "")}
            className="mt-2 inline-flex font-semibold underline"
          >
            Vérifier les compteurs
          </Link>
        ) : (
          <p className="mt-2 text-ink-soft">Vous pouvez transmettre la demande pour vérification.</p>
        ))}
    </div>
  );
}
