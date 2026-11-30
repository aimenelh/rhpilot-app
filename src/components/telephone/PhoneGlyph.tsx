import { Logomark } from "@/components/Brand";
import type { ReactNode } from "react";

export type Glyph = "calendar" | "photos" | "clock" | "notes" | "files" | "reminders" | "settings" | "rhpilot" | "phone" | "messages" | "mail" | "browser" | "contacts";

const backgrounds: Record<Glyph, string> = {
  calendar: "#fff", photos: "#fff", clock: "#131314", notes: "#fff", files: "#fff", reminders: "#fff",
  contacts: "#d5d2cd", settings: "#a9abb1", rhpilot: "transparent", phone: "linear-gradient(#65f980,#09bd30)",
  messages: "linear-gradient(#65f980,#09bd30)", mail: "linear-gradient(#1676ef,#68cafa)", browser: "#fff",
};

export function tileBackground(glyph: Glyph) { return backgrounds[glyph]; }

export function PhoneGlyph({ glyph, weekday, day, time }: { glyph: Glyph; weekday: string; day: string; time: string }) {
  if (glyph === "rhpilot") return <Logomark size={62} />;
  let art: ReactNode;
  switch (glyph) {
    case "calendar":
      art = <g textAnchor="middle" fontFamily="Arial, sans-serif"><text x="32" y="17" fontSize="11" fontWeight="700" fill="#ec3743">{weekday.slice(0, 3).toUpperCase()}.</text><text x="32" y="54" fontSize="41" letterSpacing="-2" fill="#161618">{day}</text></g>;
      break;
    case "photos":
      art = ["#ffbc17","#ff8c17","#ff5747","#e95294","#a06acf","#559fe3","#68be87","#aed045"].map((fill, i) => <ellipse key={fill} cx="32" cy="18.2" rx="8.1" ry="13.8" transform={`rotate(${i * 45} 32 32)`} fill={fill} opacity=".84" />);
      break;
    case "clock": {
      const [h, m] = (time || "00:00").split(":").map(Number);
      art = <><circle cx="32" cy="32" r="28" fill="#fff"/>{Array.from({ length: 12 }, (_, i) => {
        const a = i * Math.PI / 6;
        return <text key={i} x={32 + 22 * Math.sin(a)} y={35 + -22 * Math.cos(a)} fontFamily="Arial, sans-serif" fontSize="8.5" fontWeight="600" textAnchor="middle" fill="#161616">{i || 12}</text>;
      })}<g stroke="#191919" strokeLinecap="round"><path d="M32 32V18" strokeWidth="3" transform={`rotate(${(h % 12) * 30 + m / 2} 32 32)`}/><path d="M32 32V12" strokeWidth="2" transform={`rotate(${m * 6} 32 32)`}/></g><circle cx="32" cy="32" r="2" fill="#fb961d"/></>;
      break;
    }
    case "notes":
      art = <><path fill="#ffcd32" d="M0 0h64v21H0z"/><path fill="#ffe384" d="M0 17h64v4H0z"/><path d="M0 30h64M0 41h64M0 52h64" stroke="#d7d6d3" strokeWidth="1.2"/><path d="M0 21h64" stroke="#eeb21b" strokeDasharray="2 2"/></>;
      break;
    case "files":
      art = <><path fill="#0379e7" d="M6 17q0-4 4-4h13l6 5h24q5 0 5 5v25H6z"/><path fill="#53b9ff" d="M6 23h51v24q0 5-5 5H11q-5 0-5-5z"/><path stroke="#a8e1ff" d="M8 23h47"/></>;
      break;
    case "reminders":
      art = <>{["#fa5254","#299bfa","#ffac16"].map((color, i) => <g key={color} transform={`translate(0 ${i * 15})`}><circle cx="14" cy="17" r="5.6" fill="none" stroke={color}/><circle cx="14" cy="17" r="3.7" fill={color}/><path d="M25 17h29" stroke="#c3c4c7" strokeWidth="1.6"/></g>)}</>;
      break;
    case "contacts":
      art = <><path d="M56 0h8v20h-8z" fill="#efb74f"/><path d="M56 20h8v23h-8z" fill="#72b898"/><path d="M56 43h8v21h-8z" fill="#509ada"/><circle cx="28" cy="24" r="11" fill="#8d8a85"/><path d="M8 53c1-10 8-16 20-16s19 6 20 16z" fill="#8d8a85"/><path d="M54 0v64" stroke="#bab6b0"/></>;
      break;
    case "settings":
      art = <><circle cx="32" cy="32" r="27" fill="#575960" stroke="#e2e3e7" strokeWidth="2"/>{Array.from({length: 32}, (_, i) => <path key={i} d="M32 7v7" stroke="#c5c6cb" strokeWidth="2" transform={`rotate(${i * 11.25} 32 32)`}/>)}<circle cx="32" cy="32" r="17" fill="#676970" stroke="#d0d1d5" strokeWidth="2"/>{[0,120,240].map(a=><path key={a} d="M30 30l-5-13 4-1 6 14z" transform={`rotate(${a} 32 32)`} fill="#d2d3d5"/>)}<circle cx="32" cy="32" r="6" fill="#44464c" stroke="#bfc1c6" strokeWidth="2"/></>;
      break;
    case "messages":
      art = <path fill="#fff" d="M32 10C17 10 7 19 7 30c0 7 4 13 10 17-.5 3-2.7 6.1-5.8 8.3 6 .1 10.1-2.5 13.2-5.1 2.4.6 4.9.9 7.6.9 14.6 0 25-8.5 25-20.2C57 18.9 46 10 32 10Z"/>;
      break;
    case "phone":
      art = <path fill="#fff" d="M15.1 8.8c-3.1.4-7.5 4.7-7.2 9.4.7 9 5.7 18.2 13.8 26.1C30.2 52.3 39.9 57 47 56.4c4.3-.4 8.1-4.1 8.8-7.4.4-1.6-.4-2.8-1.8-3.6l-9.6-5.3c-1.5-.8-3-.6-4.1.7l-4.4 4.1c-4.2-1.9-7.3-4.2-10.5-7.4-3.1-3.2-5.4-6.2-7.3-10.4l4.4-4.6c1-1 1.3-2.4.6-4l-5-8.7c-.8-1-1.8-1.3-3-1Z"/>;
      break;
    case "mail":
      art = <><rect x="7" y="15" width="50" height="35" rx="4" fill="white"/><g stroke="#399bf1" strokeWidth="2" fill="none"><path d="m8 17 21 17q3 2.5 6 0l21-17"/><path d="m8 49 16-15m32 15L40 34"/></g></>;
      break;
    case "browser":
      art = <><circle cx="32" cy="32" r="28" fill="#1faaf7"/>{Array.from({ length: 40 }, (_, i) => <path key={i} d={i % 2 ? "M32 7v2" : "M32 7v4"} stroke="white" transform={`rotate(${i * 9} 32 32)`}/>)}<path d="m48 13-11 24-10-10z" fill="#ff5046"/><path d="M16 51l11-24 10 10z" fill="#fff"/><path d="M16 51 48 13 37 37z" fill="#303955" opacity=".19"/></>;
  }
  return <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">{art}</svg>;
}
