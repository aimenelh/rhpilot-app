import s from "./HeroFact.module.css";

/**
 * À droite d'un en-tête : la question qu'un dirigeant se pose, et la réponse
 * tirée du produit. Avec `ask`, la composition est un échange (une bulle
 * claire, puis une bulle foncée qui porte le chiffre) ; sans, un chiffre clé
 * posé comme une note en marge.
 */
export function HeroFact({
  ask,
  label,
  value,
  note,
  tone = "coral",
  className,
}: {
  /** La question, dans une bulle : « Combien pour 12 salariés ? ». */
  ask?: string;
  /** La situation, en une ligne, quand il n'y a pas de question. */
  label?: string;
  /** La réponse, affichée en grand : « 51 € HT ». */
  value: string;
  /** Ce que recouvre le chiffre, ou sa source. */
  note?: string;
  /** "paper" sur un fond clair. */
  tone?: "coral" | "paper";
  className?: string;
}) {
  const paper = tone === "paper" ? s.paper : "";
  // Espaces insécables du français : pas de « ? » seul en début de ligne.
  const fr = (text: string) => text.replace(/ ([?!:;»])/g, "\u00a0$1").replace(/« /g, "«\u00a0");
  if (ask) {
    return (
      <figure className={`${s.talk} ${paper} ${className ?? ""}`}>
        <p className={s.ask}>{fr(`« ${ask} »`)}</p>
        <figcaption className={s.reply}>
          <span className={s.replyValue}>{fr(value)}</span>
          {note ? <span className={s.replyNote}>{fr(note)}</span> : null}
        </figcaption>
      </figure>
    );
  }
  return (
    <figure className={`${s.fact} ${paper} ${className ?? ""}`}>
      {label ? <figcaption className={s.label}>{label}</figcaption> : null}
      <p className={s.value}>{value}</p>
      {note ? <p className={s.note}>{note}</p> : null}
    </figure>
  );
}
