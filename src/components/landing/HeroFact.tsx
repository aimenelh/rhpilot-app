import type { Personnage } from "./personnages";
import s from "./HeroFact.module.css";

/**
 * À droite d'un en-tête : la question qu'un dirigeant se pose, et la réponse
 * tirée du produit. Avec `ask`, la composition est un échange (une bulle
 * claire, puis une bulle foncée qui porte le chiffre) ; sans, un chiffre clé
 * posé comme une note en marge.
 */
export function HeroFact({
  ask,
  peep,
  label,
  value,
  note,
  tone = "coral",
  className,
}: {
  /** La question, dans une bulle : « Combien pour 12 salariés ? ». */
  ask?: string;
  /** La personne qui pose la question, debout sur le bord de l'en-tête. */
  peep?: Personnage;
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
    const bubbles = (
      <>
        <p className={s.ask}>{fr(`« ${ask} »`)}</p>
        <figcaption className={s.reply}>
          <span className={s.replyValue}>{fr(value)}</span>
          {note ? <span className={s.replyNote}>{fr(note)}</span> : null}
        </figcaption>
      </>
    );
    if (peep) {
      return (
        <figure className={`${s.talk} ${s.withPeep} ${paper} ${className ?? ""}`} data-peep="true">
          <div className={s.bubbles}>{bubbles}</div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={s.peep} src={peep.src} width={peep.width} height={peep.height} alt="" />
        </figure>
      );
    }
    return <figure className={`${s.talk} ${paper} ${className ?? ""}`}>{bubbles}</figure>;
  }
  return (
    <figure className={`${s.fact} ${paper} ${className ?? ""}`}>
      {label ? <figcaption className={s.label}>{label}</figcaption> : null}
      <p className={s.value}>{value}</p>
      {note ? <p className={s.note}>{note}</p> : null}
    </figure>
  );
}

/** Un personnage seul, posé sur le bord bas de l'en-tête (page introuvable). */
export function PeepAlone({ peep, className }: { peep: Personnage; className?: string }) {
  return (
    <div className={`${s.alone} ${className ?? ""}`} data-peep="true" aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className={s.peep} src={peep.src} width={peep.width} height={peep.height} alt="" />
    </div>
  );
}
