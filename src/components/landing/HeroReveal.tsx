"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { Bell } from "lucide-react";
import { Logomark } from "@/components/Brand";
import { ProductWindow } from "./home/ProductWindow";
import { PERSONNAGES } from "./personnages";
import s from "./HeroReveal.module.css";

// Haut de page : l'aplat corail, « Gardez le fil. » souligné par le fil blanc,
// puis le tableau de bord de l'application tel qu'il est, avec une entreprise
// fictive dont les dates suivent le jour de la visite. Autour, deux moments du
// même écran : un rappel qui part, une question posée au Copilote. Les noms et
// les dates sont ceux du tableau de bord affiché.

const DAY = 86_400_000;
const dayMonth = (todayIso: string, days: number) =>
  new Date(new Date(todayIso).getTime() + days * DAY).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "Europe/Paris" });

export function HeroReveal({ today }: { today: string }) {
  const root = useRef<HTMLElement>(null);
  const thread = useRef<SVGSVGElement>(null);
  const fil = useRef<HTMLSpanElement>(null);

  // Le fil passe sous « Gardez le fil. » et fait sa boucle après le point.
  // Tracé en pixels à partir des positions réelles du titre.
  useEffect(() => {
    const hero = root.current;
    if (!hero) return;
    const offsetIn = (el: HTMLElement) => {
      let x = 0;
      let y = 0;
      let node: HTMLElement | null = el;
      while (node && node !== hero) {
        x += node.offsetLeft;
        y += node.offsetTop;
        node = node.offsetParent as HTMLElement | null;
      }
      return { x, y };
    };
    const draw = () => {
      const svg = thread.current;
      const word = fil.current;
      if (!svg || !word) return;
      const W = hero.clientWidth;
      const H = hero.clientHeight;
      const fs = parseFloat(getComputedStyle(word).fontSize) || 100;
      const o = offsetIn(word);
      const titleLeft = offsetIn(word.parentElement as HTMLElement).x;
      const probe = document.createElement("span");
      probe.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline";
      word.appendChild(probe);
      const yB = offsetIn(probe).y;
      probe.remove();
      const yU = yB + fs * 0.1;
      const px = o.x + word.offsetWidth + fs * 0.2;
      const py = yB - fs * 0.13;
      const r = fs * 0.16;
      const f = (n: number) => n.toFixed(1);
      const d = [
        `M -40 ${f(yU + fs * 0.18)}`,
        `C ${f(titleLeft * 0.6)} ${f(yU + fs * 0.12)} ${f(titleLeft)} ${f(yU)} ${f(titleLeft + fs)} ${f(yU - fs * 0.02)}`,
        `S ${f(px - fs * 1.4)} ${f(yU + fs * 0.05)} ${f(px - r * 1.4)} ${f(yU)}`,
        `C ${f(px)} ${f(yU)} ${f(px + r)} ${f(py + r * 0.7)} ${f(px + r)} ${f(py)}`,
        `C ${f(px + r)} ${f(py - r * 1.3)} ${f(px - r)} ${f(py - r * 1.3)} ${f(px - r)} ${f(py)}`,
        `C ${f(px - r)} ${f(py + r * 1.25)} ${f(px + r * 1.6)} ${f(yU + r * 0.15)} ${f(px + r * 3)} ${f(yU + r * 0.1)}`,
        `C ${f(px + fs * 2)} ${f(yU)} ${f(W * 0.78)} ${f(yU - fs * 0.22)} ${f(W + 40)} ${f(yU + fs * 0.04)}`,
      ].join(" ");
      svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
      svg.querySelector("path")?.setAttribute("d", d);
      svg.dataset.ready = "true";
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(hero);
    void document.fonts?.ready.then(draw);
    return () => ro.disconnect();
  }, []);

  return (
    <section ref={root} className={s.hero} aria-labelledby="hero-title">
      <svg ref={thread} className={s.thread} aria-hidden="true">
        <path pathLength={1} />
      </svg>

      <div className={s.copy}>
        <h1 id="hero-title" className={s.title}>
          <span className={s.line}>
            <span>
              Gardez le{" "}
              <span ref={fil} className={s.fil}>
                fil.
              </span>
            </span>
          </span>
        </h1>
        <div className={s.below}>
          <p className={s.lead}>
            RH Pilot est le logiciel RH des TPE et PME : salariés, embauches, absences, documents et paie au même
            endroit. Vous notez une embauche, une fin d’essai ou une visite médicale, et les étapes, les dates et
            les rappels suivent.
          </p>
          {/* Assis sur le bord haut de la fenêtre, entre le texte et les boutons */}
          <span className={s.perch} aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              className={s.sitter}
              src={PERSONNAGES.assisJambeTendue.src}
              width={PERSONNAGES.assisJambeTendue.width}
              height={PERSONNAGES.assisJambeTendue.height}
              alt=""
            />
          </span>
          <div className={s.actions}>
            <Link href="/sign-up" className={s.primary}>
              Créer mon espace gratuit
            </Link>
            <Link href="/services#demo" className={s.secondary}>
              Essayer sans compte
            </Link>
          </div>
        </div>
      </div>

      <div className={s.stage}>
        <div className={s.scene}>
          <ProductWindow today={today} />

          <div className={`${s.float} ${s.toast}`} aria-hidden="true">
            <Bell size={16} strokeWidth={2.2} />
            <p>
              <strong>Rappel envoyé à Thomas</strong>
              Préparer le premier jour de Léa, pour le {dayMonth(today, 5)}.
            </p>
          </div>

          <figure className={`${s.float} ${s.copilot}`}>
            <figcaption className={s.copilotHead}>
              <Logomark size={30} />
              <span>
                <strong>Copilote RH</strong>
                Répond à partir de votre espace
              </span>
            </figcaption>
            <p className={s.ask}>Qui termine sa période d’essai ce mois-ci ?</p>
            <p className={s.answer}>
              Karim Benali, le {dayMonth(today, 9)}. Le point avec lui est prévu le {dayMonth(today, 6)}.
            </p>
          </figure>
        </div>
        <p className={s.caption}>Le tableau de bord de RH Pilot, avec une entreprise fictive.</p>
      </div>
    </section>
  );
}
