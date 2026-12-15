import type { ReactNode } from "react";
import Link from "next/link";
import { Art, Icon } from "@/components/atelier/Studio";
import { Montpellier } from "@/components/pilot/Montpellier";
import { Almanac } from "./Almanac";
import "./access.css";

export function AccessFrame({
  children,
  employee = false,
  create = false,
  login = false,
  controls,
  note,
}: {
  children: ReactNode;
  employee?: boolean;
  create?: boolean;
  login?: boolean;
  controls?: ReactNode;
  note?: ReactNode;
}) {
  return (
    <div className={"accessPage" + (employee ? " forEmployee" : "") + (create ? " forCreation" : "")}>
      <header>
        <Link href="/" aria-label="RH Pilot, accueil">
          <Art asset="/pilot/signature.svg" width={126} height={38} />
        </Link>
        {controls || (
          <Link className="accessSwitch" href={employee ? "/sign-in" : "/espace/connexion"}>
            {employee ? "Espace RH" : "Espace salarié"} <Icon name="arrow" />
          </Link>
        )}
      </header>
      <div className="accessScene" aria-hidden="true">
        <Almanac create={create} />
        <svg className="accessFlight" viewBox="0 0 640 224" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path
            pathLength="1"
            className="flightLine"
            stroke="currentColor"
            strokeWidth="2.4"
            d="M-9 135 C80 132 79 174 211 161 C393 143 378 78 342 91 C307 103 358 187 516 48"
          />
          <g className="envelope" transform="translate(508 33) rotate(-23)">
            <path fill="#191a1d" d="m1 4 58 2-1 35-58-2z" />
            <path
              fill="white"
              stroke="#191a1d"
              strokeWidth="2.2"
              d="m0 0 57 1-2 36-57-1zM-1 34l22-18m34 19L35 17M1 1l26 22L56 2"
            />
            <path stroke="currentColor" strokeWidth="2.7" d="M67 1l6-6m-4 16h10m-19-20 1-7" />
          </g>
        </svg>
        <Montpellier />
      </div>
      <main className="accessMain">
        <div className={"accessBody" + (login ? " accessClerk" : "")}>
          {login ? (
            <h1 className="accessHeading">
              {employee
                ? create
                  ? "Activer mon accès"
                  : "Espace salarié"
                : create
                  ? "Créer mon espace"
                  : "Connexion RH"}
              <em>.</em>
            </h1>
          ) : null}
          {children}
          {note ? <div className="accessNote">{note}</div> : null}
        </div>
      </main>
      <footer>
        <Link href="/">
          <Icon name="left" />
          Retour au site
        </Link>
        <Link href="/securite">Sécurité et confidentialité</Link>
      </footer>
    </div>
  );
}
