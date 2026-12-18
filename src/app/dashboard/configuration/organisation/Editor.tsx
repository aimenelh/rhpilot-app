"use client";
import { useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { saveCompanySection } from "../../settings/organizationActions";
const base = "/dashboard/configuration/organisation";
export function Editor({ section, version, children }: { section: string; version: string; children: ReactNode }) {
  const router = useRouter(),
    guard = useRef(false);
  const [pending, setPending] = useState(false),
    [error, setError] = useState("");
  return (
    <form
      className="cfgForm"
      onSubmit={async (e) => {
        e.preventDefault();
        if (guard.current) return;
        guard.current = true;
        setPending(true);
        setError("");
        const values = new FormData(e.currentTarget);
        try {
          const response = await saveCompanySection(section, version, values);
          if (response.ok) {
            router.replace(base + "?saved=" + section);
            return;
          }
          setError(response.error ?? "Vérifiez les informations saisies.");
        } catch {
          setError("Connexion interrompue. Vérifiez la page avant de réessayer.");
        }
        guard.current = false;
        setPending(false);
      }}
    >
      {children}
      {error ? (
        <p role="alert" className="cfgWarn">
          {error}
        </p>
      ) : null}
      <div className="cfgActions">
        <button className="cfgBtn primary" disabled={pending}>
          {pending ? "Enregistrement…" : "Enregistrer"}
        </button>
        <Link className="cfgBtn" href={base}>
          Annuler
        </Link>
      </div>
    </form>
  );
}
