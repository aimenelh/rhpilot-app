"use client";
import { useRouter } from "next/navigation";
import { NO_SITE, siteLabel, type LocationOption } from "@/lib/workSites";
import "./siteFilter.css";

export function SiteFilter({
  options,
  value,
  onChange,
  href,
}: {
  options: LocationOption[];
  value: string;
  onChange?: (site: string) => void;
  href?: string;
}) {
  const router = useRouter();
  if (!options.length) return null;
  return (
    <label className="locationFilter">
      Site
      <select
        aria-label="Filtrer par site"
        value={value}
        onChange={(e) => {
          const id = e.target.value;
          if (onChange) onChange(id);
          else if (href) {
            const target = new URL(href, location.origin);
            if (id) target.searchParams.set("site", id);
            else target.searchParams.delete("site");
            router.push(target.pathname + target.search, { scroll: false });
          }
        }}
      >
        <option value="">Tous les sites</option>
        {options.map((s) => (
          <option key={s.id} value={s.id}>
            {siteLabel(options, s.id)}
          </option>
        ))}
        <option value={NO_SITE}>Sans site</option>
      </select>
    </label>
  );
}
