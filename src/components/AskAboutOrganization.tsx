"use client";
import Link from "next/link";
import { useState } from "react";
import { Chat, type Hit } from "./AppCopilote";
import { Icon } from "./atelier/Studio";

export function AskAboutOrganization({
  admin,
  payroll,
  today,
  signals = [],
}: {
  admin: boolean;
  payroll: boolean;
  today: Hit[];
  signals?: Hit[];
}) {
  const [checks, toggle] = useState(false);
  const items = checks ? signals : today;
  return (
    <div className="office helpDesk">
      <div className="chatLayout">
        <Chat />
        <aside>
          <div className="chatTabs" role="group" aria-label="Suivi du jour">
            <button aria-pressed={!checks} onClick={() => toggle(false)}>
              Aujourd’hui · {today.length}
            </button>
            {admin ? (
              <button aria-pressed={checks} onClick={() => toggle(true)}>
                À vérifier · {signals.length}
              </button>
            ) : null}
          </div>
          {items.map((item, i) => (
            <Link key={i} className="chatResult" href={item.href}>
              <span>
                {item.title}
                <small>{item.subtitle}</small>
              </span>
              <Icon name="right" />
            </Link>
          ))}
          {!items.length ? (
            <p className="quiet">{checks ? "Aucun point à vérifier." : "Aucune tâche prévue aujourd’hui."}</p>
          ) : null}
          <div className="chatLinks">
            <Link href="/dashboard/calendar">
              <Icon name="calendar" />
              Calendrier
            </Link>
            {admin ? (
              <Link href="/dashboard/absences">
                <Icon name="sun" />
                Demandes de congés
              </Link>
            ) : null}
            {payroll ? (
              <Link href="/dashboard/payroll?vue=controle">
                <Icon name="file" />
                Variables à vérifier
              </Link>
            ) : null}
          </div>
        </aside>
      </div>
    </div>
  );
}
