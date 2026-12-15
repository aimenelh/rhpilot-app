import type { CSSProperties, ReactNode } from "react";
import { ink } from "./icons";

export type IconName = keyof typeof ink;
export function Icon({ name, className = "" }: { name: IconName; className?: string }) {
  return (
    <svg
      className={`ico ${className}`}
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === "drag" ? 3.15 : 1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={ink[name]} />
    </svg>
  );
}
export function Art({
  asset,
  className,
  style,
  width,
  height,
}: {
  asset: string;
  className?: string;
  style?: CSSProperties;
  width?: number;
  height?: number;
}) {
  // Local editorial SVGs use the same cropping as the public atelier.
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      alt=""
      draggable={false}
      src={asset.startsWith("/") ? asset : `/illustrations/personnages/${asset}.svg`}
      className={className}
      width={width}
      height={height}
      style={style}
    />
  );
}
const portraits = [
  ["lunettes-explique", 2.08, 49, 1, "#ffded3"],
  ["chemise-pois", 1.88, 51, 0, "#e1ddfa"],
  ["marche-telephone", 1.68, 60, 1, "#c7e9dd"],
  ["casquette-bras-croises", 1.88, 62, 1, "#d7e8fc"],
  ["arrive-marche", 1.44, 60, 10, "#ffe6b4"],
  ["carre-explique", 1.99, 48, 1, "#ffd9c8"],
  ["chapeau-explique", 1.95, 46, 2, "#d1e6fa"],
  ["chignon-pointe", 1.81, 39, 1, "#f3dffe"],
  ["voile-debout", 1.85, 52, 1, "#deeee0"],
  ["pointe-idee", 1.82, 50, 1, "#f6dfc5"],
  ["casquette-debout", 1.78, 46, 1, "#dde4ff"],
  ["blazer-debout", 1.93, 50, 1, "#dbe9de"],
] as const;
// These drawings are visual identifiers. Their selection uses only an opaque record id.
export function artIndex(id: string) {
  let number = 0;
  for (const letter of id) number = (Math.imul(number, 31) + letter.charCodeAt(0)) >>> 0;
  return number % portraits.length;
}
export function Face({ id, size = 34 }: { id: string; size?: number }) {
  const [asset, scale, x, y, color] = portraits[artIndex(id)];
  return (
    <span
      className="portrait"
      aria-hidden="true"
      style={{ "--s": size + "px", backgroundColor: color } as CSSProperties}
    >
      <Art asset={asset} style={{ width: scale * 100 + "%", left: 50 - x * scale + "%", top: -y + "%" }} />
    </span>
  );
}
export function PortalArt({ id }: { id: string }) {
  return <Art className="portalArt" asset={portraits[artIndex(id)][0]} />;
}
export function JacketArt({ id }: { id: string }) {
  const [asset] = portraits[artIndex(id)];
  return (
    <>
      <svg className="dossierLine" aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 1000 65">
        <path
          pathLength="1"
          stroke="var(--bar)"
          strokeLinecap="round"
          strokeWidth="2.35"
          vectorEffect="non-scaling-stroke"
          fill="none"
          d="M-3 20C70 21 79 58 200 47S503 41 652 43C720 44 728 13 700 13S693 64 810 42Q927 19 1003 41"
        />
      </svg>
      <div className="artBust" aria-hidden="true">
        <svg
          className="artRays"
          viewBox="0 0 173 156"
          fill="none"
          stroke="var(--bar)"
          strokeWidth="2.9"
          strokeLinecap="round"
        >
          <path d="M124 38q6-10 9-16m2 24 16-10m-10 21 15-2" />
        </svg>
        <Art asset={asset} />
      </div>
    </>
  );
}
export const colors = ["coral", "lilac", "pine", "sky", "amber"] as const;
export function theme(key: string) {
  const text = key.toLowerCase();
  if (/essai|contrat|renouvel/.test(text)) return "lilac";
  if (/cong|absen|arr.t|maladie/.test(text)) return "pine";
  if (/visit|m.dic|sant/.test(text)) return "sky";
  if (/embauche|int.gration|arriv/.test(text)) return "coral";
  return "amber";
}
export function symbol(label: string): IconName {
  if (/contrat|sign|document|dossier|justifi|avenant/i.test(label)) return "file";
  if (/mat.riel|poste|ordinat/i.test(label)) return "computer";
  if (/acc.s|clef|cl.s/i.test(label)) return "key";
  if (/entretien|r.union/i.test(label)) return "chat";
  if (/m.dic|sant./i.test(label)) return "heart";
  if (/mail|convoc|envoi|envoy/i.test(label)) return "mail";
  if (/cong.|absence/i.test(label)) return "sun";
  if (/formation/i.test(label)) return "book";
  return "flag";
}
export function PageTop({ title, icon, children }: { title: string; icon: IconName; children?: ReactNode }) {
  return (
    <div id="tools">
      <div className="pageTop row between">
        <h1 className="crumb">
          <Icon name={icon} />
          {title}
        </h1>
        <div className="row actions">{children}</div>
      </div>
    </div>
  );
}
export function Meter({ total, done }: { total: number; done: number }) {
  return (
    <span className="meter" aria-label={`${done} étapes terminées sur ${total}`}>
      <span>
        {Array.from({ length: Math.min(18, total) }, (_, i) => (
          <i key={i} className={i < Math.round((done * Math.min(total, 18)) / total) ? "filled" : ""} />
        ))}
      </span>
      {done}/{total}
    </span>
  );
}
export const dateText = (day: string, options: Intl.DateTimeFormatOptions = { day: "numeric", month: "long" }) =>
  new Date(day.slice(0, 10) + "T00:00:00Z").toLocaleDateString("fr-FR", { ...options, timeZone: "UTC" });
export const longDay = (day: string) => {
  const label = dateText(day, { weekday: "long", day: "numeric", month: "long" });
  return label[0].toUpperCase() + label.slice(1);
};
export const weekName = (day: string) => longDay(day).slice(0, 3) + ".";
