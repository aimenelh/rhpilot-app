"use client";
import { useState, useEffect } from "react";
export function Almanac({ create }: { create: boolean }) {
  const [day, setDay] = useState<Date>();
  useEffect(() => {
    const update = () => setDay(new Date());
    update();
    const timer = setInterval(update, 60000);
    return () => clearInterval(timer);
  }, []);
  const hour = day
    ? Number(day.toLocaleString("fr-FR", { hour: "2-digit", hourCycle: "h23", timeZone: "Europe/Paris" }).slice(0, 2))
    : 12;
  return (
    <div className="accessPrint">
      <span>{day?.toLocaleDateString("fr-FR", { dateStyle: "full", timeZone: "Europe/Paris" })}</span>
      <p>
        {create ? "Bienvenue" : hour < 5 || hour >= 18 ? "Bonsoir" : "Bonjour"}
        <em>.</em>
      </p>
    </div>
  );
}
