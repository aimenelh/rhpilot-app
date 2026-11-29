"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import s from "./FounderChapter.module.css";

// Chapitre fondateur : le parcours d'Aimen, en quelques lignes signées.
// Pas de témoignages tant qu'il n'y a pas de clients pour en donner.

/**
 * Lecteur de la vidéo « Gardez le fil ». Le fichier ne se charge qu'au clic.
 * Si la lecture échoue (fichier absent, format refusé), un lien direct vers le
 * fichier remplace le bouton, plutôt qu'un cadre vide.
 */
export function FounderVideo({ className }: { className?: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<"idle" | "playing" | "error">("idle");

  function play() {
    const el = video.current;
    if (!el) return;
    setState("playing");
    el.controls = true;
    el.play().catch((error: unknown) => {
      // Lecture automatique refusée : les contrôles natifs restent disponibles.
      if (error instanceof DOMException && error.name === "NotAllowedError") return;
      setState("error");
    });
  }

  return (
    <div className={`${s.player} ${className ?? ""}`} data-started={state !== "idle" ? "true" : undefined}>
      <video
        ref={video}
        preload="none"
        playsInline
        className={s.video}
        aria-label="L’histoire de RH Pilot, racontée par son fondateur"
        onError={() => setState("error")}
      >
        <source src="/marketing/rhpilot-histoire.mp4" type="video/mp4" onError={() => setState("error")} />
        Votre navigateur ne permet pas la lecture de cette vidéo.
      </video>
      {state === "idle" && (
        <div className={s.cover} aria-hidden="true">
          <p className={s.coverQuote}>« Pourquoi on court autant, pour avancer si peu ? »</p>
          <svg className={s.coverThread} viewBox="0 0 1200 120" preserveAspectRatio="none">
            <path d="M-20 88 C 220 70 420 104 640 92 C 820 82 930 60 1000 66 C 1062 72 1074 100 1044 104 C 1012 108 1004 80 1044 72 C 1110 60 1170 74 1220 60" />
          </svg>
        </div>
      )}
      {state === "idle" && (
        <button type="button" className={s.play} onClick={play} aria-label="Lire la vidéo : l’histoire de RH Pilot, 1 min 25">
          <span className={s.playIcon} aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22">
              <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />
            </svg>
          </span>
          <span className={s.playText}>
            Voir l’histoire
            <small>1 min 25 · avec le son</small>
          </span>
        </button>
      )}
      {state === "error" && (
        <p className={s.videoError}>
          La vidéo ne se lance pas ici. <a href="/marketing/rhpilot-histoire.mp4">Ouvrir le fichier vidéo</a>
        </p>
      )}
    </div>
  );
}

export function FounderChapter() {
  return (
    <section className={s.chapter} aria-labelledby="fondateur-title" id="histoire">
      <div className={s.inner}>
        <div className={s.head}>
          <div>
            <h2 id="fondateur-title">
              Le terrain comme
              <br />
              point de départ.
            </h2>
          </div>
          <div className={s.story}>
            <p>
              Bachelor puis Master RH en alternance : d’une start-up de bornes de recharge à un groupe de
              treize cabinets d’ophtalmologie. Partout, des échéances dispersées entre des fichiers, des e-mails
              et des agendas, et la même question chaque semaine : qu’est-ce qu’il reste à faire, et qui s’en
              occupe ? J’ai construit RH Pilot pour garder le fil.
            </p>
            <p className={s.signature}>
              <strong>Aimen El Housseini</strong>
              Fondateur de RH Pilot · Montpellier
            </p>
            <Link href="/a-propos" className={s.link}>
              Lire l’histoire du projet
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
