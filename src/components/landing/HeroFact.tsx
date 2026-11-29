import s from "./HeroFact.module.css";

/**
 * Un chiffre tiré du produit, posé à droite d'un en-tête : la question qu'un
 * dirigeant se pose, la réponse en grand, et d'où elle vient. Remplace les
 * personnages illustrés : la preuve plutôt que la mise en scène.
 */
export function HeroFact({
  label,
  value,
  note,
  tone = "coral",
  className,
}: {
  /** La situation, en une ligne : « Pour 12 salariés ». */
  label: string;
  /** La réponse, affichée en grand : « 51 € HT ». */
  value: string;
  /** Ce que recouvre le chiffre, ou sa source. */
  note?: string;
  /** "paper" sur un fond clair. */
  tone?: "coral" | "paper";
  className?: string;
}) {
  return (
    <figure className={`${s.fact} ${tone === "paper" ? s.paper : ""} ${className ?? ""}`}>
      <figcaption className={s.label}>{label}</figcaption>
      <p className={s.value}>{value}</p>
      {note ? <p className={s.note}>{note}</p> : null}
    </figure>
  );
}
