import type { ReactNode } from "react";
import { AccessFrame } from "@/components/auth/AccessFrame";

export function EspaceAuthFrame({
  children,
  organizationName,
  note,
  mode,
}: {
  children: ReactNode;
  organizationName?: string | null;
  note?: ReactNode;
  mode?: "login" | "create";
}) {
  return (
    <AccessFrame employee login={!!mode} create={mode === "create"} note={note}>
      {organizationName ? (
        <p className="accessOrg">
          Espace salarié de <strong>{organizationName}</strong>
        </p>
      ) : null}
      {children}
    </AccessFrame>
  );
}
