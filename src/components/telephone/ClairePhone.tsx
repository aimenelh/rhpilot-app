"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import {
  CalendarDays, Camera, Check, ChevronLeft, Clock, Cloud, Flashlight, Globe, Image as ImageIcon, Landmark, Lock, Mail, Map as MapIcon,
  MessageCircle, Music, Paperclip, Phone, PhoneMissed, Search, Settings, SquarePen, StickyNote, Voicemail,
} from "lucide-react";
import { Logomark } from "@/components/Brand";
import { CANONICAL_SITE_URL } from "@/lib/appUrl";
import { buildStory, type Bubble, type Story } from "./story";
import s from "./ClairePhone.module.css";

// « Le téléphone de Claire » : une gérante de TPE a perdu son téléphone, le visiteur
// le fouille. Chaque application montre un morceau du désordre RH de sa semaine ;
// l'application RH Pilot montre les mêmes situations réglées. Personnage et entreprise
// inventés, ce que la fin de la visite dit clairement. Icônes et fond d'écran dessinés
// pour RH Pilot : aucune icône ni aucun logo d'Apple.

type AppId = "messages" | "mail" | "notes" | "calendar" | "phone" | "rhpilot";
type Screen = "off" | "lock" | "home" | "app";

const ICONS: Record<string, { label: string; icon: ReactNode; background: string; app?: AppId; badge?: number }> = {
  calendar: { label: "Calendrier", icon: <CalendarDays size={30} strokeWidth={1.9} />, background: "linear-gradient(160deg,#ff8a65,#e8432e)", app: "calendar" },
  photos: { label: "Photos", icon: <ImageIcon size={30} strokeWidth={1.9} />, background: "linear-gradient(160deg,#f7a6d0,#8b5cf6)" },
  camera: { label: "Caméra", icon: <Camera size={30} strokeWidth={1.9} />, background: "linear-gradient(160deg,#9ca3af,#4b5563)" },
  weather: { label: "Météo", icon: <Cloud size={30} strokeWidth={1.9} />, background: "linear-gradient(160deg,#7dd3fc,#2563eb)" },
  notes: { label: "Notes", icon: <StickyNote size={30} strokeWidth={1.9} />, background: "linear-gradient(160deg,#fde68a,#f59e0b)", app: "notes" },
  clock: { label: "Horloge", icon: <Clock size={30} strokeWidth={1.9} />, background: "linear-gradient(160deg,#3f3f46,#09090b)" },
  maps: { label: "Plans", icon: <MapIcon size={30} strokeWidth={1.9} />, background: "linear-gradient(160deg,#86efac,#16a34a)" },
  settings: { label: "Réglages", icon: <Settings size={30} strokeWidth={1.9} />, background: "linear-gradient(160deg,#d4d4d8,#71717a)" },
  rhpilot: { label: "RH Pilot", icon: null, background: "transparent", app: "rhpilot" },
  bank: { label: "Ma banque", icon: <Landmark size={30} strokeWidth={1.9} />, background: "linear-gradient(160deg,#5eead4,#0f766e)" },
  music: { label: "Musique", icon: <Music size={30} strokeWidth={1.9} />, background: "linear-gradient(160deg,#fda4af,#e11d48)" },
  internet: { label: "Internet", icon: <Globe size={30} strokeWidth={1.9} />, background: "linear-gradient(160deg,#93c5fd,#1d4ed8)" },
  phone: { label: "Téléphone", icon: <Phone size={28} strokeWidth={2} fill="currentColor" />, background: "linear-gradient(160deg,#6ee7a0,#16a34a)", app: "phone", badge: 3 },
  messages: { label: "Messages", icon: <MessageCircle size={30} strokeWidth={2} fill="currentColor" />, background: "linear-gradient(160deg,#6ee7a0,#22a45d)", app: "messages", badge: 14 },
  mail: { label: "Mail", icon: <Mail size={30} strokeWidth={1.9} />, background: "linear-gradient(160deg,#7cc4ff,#2b6fe8)", app: "mail", badge: 27 },
};
const GRID = ["calendar", "photos", "camera", "weather", "notes", "clock", "maps", "settings", "rhpilot", "bank", "music", "internet"];
const DOCK = ["phone", "messages", "mail", "internet"];

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function parisTime(): string {
  return new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });
}

function StatusBar({ time, dark }: { time: string; dark: boolean }) {
  return (
    <div className={`${s.status} ${dark ? s.statusDark : ""}`} aria-hidden="true">
      <span className={s.statusTime} suppressHydrationWarning>{time}</span>
      <span className={s.statusIcons}>
        <svg width="18" height="12" viewBox="0 0 18 12"><rect x="0" y="8" width="3" height="4" rx="1" fill="currentColor" /><rect x="5" y="5.5" width="3" height="6.5" rx="1" fill="currentColor" /><rect x="10" y="3" width="3" height="9" rx="1" fill="currentColor" /><rect x="15" y="0" width="3" height="12" rx="1" fill="currentColor" opacity="0.35" /></svg>
        <svg width="16" height="12" viewBox="0 0 16 12"><path d="M8 11.5 5.6 9a3.4 3.4 0 0 1 4.8 0L8 11.5Zm-4.2-4.3L2.4 5.8a8 8 0 0 1 11.2 0l-1.4 1.4a6 6 0 0 0-8.4 0ZM.9 4.3-.5 2.9a12 12 0 0 1 17 0L15 4.3a10 10 0 0 0-14.1 0Z" fill="currentColor" /></svg>
        <span className={s.battery}><span className={s.batteryLevel} /></span>
      </span>
    </div>
  );
}

function AppIcon({ id, onOpen, size = "grid" }: { id: string; onOpen: (event: MouseEvent<HTMLElement>, app: AppId) => void; size?: "grid" | "dock" }) {
  const icon = ICONS[id];
  const [pressed, setPressed] = useState(false);
  return (
    <button
      type="button"
      className={`${s.appIcon} ${size === "dock" ? s.dockIcon : ""} ${pressed ? s.pressed : ""}`}
      onClick={(event) => {
        if (icon.app) onOpen(event, icon.app);
        else { setPressed(true); window.setTimeout(() => setPressed(false), 260); }
      }}
      aria-label={icon.badge ? `${icon.label}, ${icon.badge} non lus` : icon.label}
    >
      <span className={s.iconTile} style={{ background: icon.background }}>
        {id === "rhpilot" ? <span className={s.pilotTile}><Logomark size={62} /></span> : icon.icon}
        {icon.badge ? <span className={s.badge}>{icon.badge}</span> : null}
      </span>
      {size === "grid" ? <span className={s.iconLabel}>{icon.label}</span> : null}
    </button>
  );
}

function NavBar({ back, onBack, title, right }: { back?: string; onBack?: () => void; title?: string; right?: ReactNode }) {
  return (
    <div className={s.nav}>
      {back ? <button type="button" className={s.back} onClick={onBack}><ChevronLeft size={26} strokeWidth={2.4} />{back}</button> : <span />}
      {title ? <span className={s.navTitle}>{title}</span> : <span />}
      <span className={s.navRight}>{right}</span>
    </div>
  );
}

function SearchField() {
  return <div className={s.search}><Search size={15} strokeWidth={2.4} />Rechercher</div>;
}

// ---------------------------------------------------------------- Messages
function MessagesApp({ story, openId, setOpenId, onHome }: { story: Story; openId: string | null; setOpenId: (id: string | null) => void; onHome: () => void }) {
  const conversation = story.conversations.find((item) => item.id === openId);
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => { if (conversation && scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight; }, [conversation]);
  if (conversation) {
    return (
      <div className={s.app}>
        <div className={s.threadHead}>
          <button type="button" className={s.back} onClick={() => setOpenId(null)}><ChevronLeft size={26} strokeWidth={2.4} /><span className={s.backCount}>14</span></button>
          <span className={s.threadWho}><span className={`${s.avatar} ${s.avatarSmall}`}>{conversation.initials}</span>{conversation.name}</span>
          <span />
        </div>
        <div className={s.thread} ref={scroller}>
          {conversation.thread.map((item, index) => {
            if ("divider" in item) return <p key={index} className={s.divider}>{item.divider}</p>;
            const bubble = item as Bubble;
            const next = conversation.thread[index + 1];
            const tail = !next || "divider" in next || (next as Bubble).from !== bubble.from;
            return (
              <div key={index} className={`${s.bubbleRow} ${bubble.from === "me" ? s.mine : ""}`}>
                {bubble.author ? <span className={s.author}>{bubble.author}</span> : null}
                <p className={`${s.bubble} ${tail ? s.tail : ""}`}>{bubble.text}</p>
              </div>
            );
          })}
          {conversation.typing ? <div className={s.bubbleRow}><p className={`${s.bubble} ${s.typing}`}><i /><i /><i /></p></div> : null}
        </div>
        <div className={s.composer}><span className={s.plus}>+</span><span className={s.field}>Message</span></div>
      </div>
    );
  }
  return (
    <div className={s.app}>
      <NavBar back="Filtres" onBack={onHome} right={<SquarePen size={22} />} />
      <h2 className={s.largeTitle}>Messages</h2>
      <SearchField />
      <ul className={s.list}>
        {story.conversations.map((item) => (
          <li key={item.id}>
            <button type="button" className={s.convRow} onClick={() => setOpenId(item.id)}>
              <span className={s.unreadDot} data-on={item.unread || undefined} />
              <span className={s.avatar}>{item.initials}</span>
              <span className={s.convText}>
                <span className={s.convTop}><strong>{item.name}</strong><span className={s.convTime}>{item.time} ›</span></span>
                <span className={s.convPreview}>{item.preview}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------- Mail
function MailApp({ story, openId, setOpenId, onHome }: { story: Story; openId: string | null; setOpenId: (id: string | null) => void; onHome: () => void }) {
  const mail = story.mails.find((item) => item.id === openId);
  if (mail) {
    return (
      <div className={s.app}>
        <NavBar back="Réception" onBack={() => setOpenId(null)} />
        <div className={s.mailRead}>
          <p className={s.mailFrom}><span className={`${s.avatar} ${s.avatarSmall}`}>{mail.from.charAt(0)}</span><span><strong>{mail.from}</strong><span>À : Claire · {mail.time}</span></span></p>
          <h3 className={s.mailSubject}>{mail.subject}</h3>
          {mail.body.map((paragraph, index) => <p key={index} className={s.mailBody}>{paragraph}</p>)}
          {mail.attachments ? <ul className={s.attachments}>{mail.attachments.map((file) => <li key={file}><Paperclip size={14} />{file}</li>)}</ul> : null}
        </div>
      </div>
    );
  }
  return (
    <div className={s.app}>
      <NavBar back="Boîtes" onBack={onHome} right={<SquarePen size={22} />} />
      <h2 className={s.largeTitle}>Réception</h2>
      <SearchField />
      <ul className={s.list}>
        {story.mails.map((item) => (
          <li key={item.id}>
            <button type="button" className={s.mailRow} onClick={() => setOpenId(item.id)}>
              <span className={s.unreadDot} data-on={item.unread || undefined} />
              <span className={s.convText}>
                <span className={s.convTop}><strong>{item.from}</strong><span className={s.convTime}>{item.time} ›</span></span>
                <span className={s.mailSubjectLine}>{item.subject}</span>
                <span className={s.convPreview}>{item.preview}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className={s.listFoot}>Mis à jour à l'instant · 27 non lus</p>
    </div>
  );
}

// ---------------------------------------------------------------- Notes
function NotesApp({ story, openId, setOpenId, onHome }: { story: Story; openId: string | null; setOpenId: (id: string | null) => void; onHome: () => void }) {
  const note = story.notes.find((item) => item.id === openId);
  if (note) {
    return (
      <div className={`${s.app} ${s.notesApp}`}>
        <NavBar back="Notes" onBack={() => setOpenId(null)} right={<span className={s.ok}>OK</span>} />
        <div className={s.noteBody}>
          {note.lines.map((line, index) => line.heading
            ? <h3 key={index} className={s.noteTitle}>{line.text}</h3>
            : <p key={index} className={`${s.noteLine} ${line.done ? s.noteDone : ""}`}><span className={s.check} data-done={line.done || undefined}>{line.done ? <Check size={12} strokeWidth={3} /> : null}</span>{line.text}</p>)}
        </div>
      </div>
    );
  }
  return (
    <div className={`${s.app} ${s.notesApp}`}>
      <NavBar back="Dossiers" onBack={onHome} />
      <h2 className={s.largeTitle}>Notes</h2>
      <SearchField />
      <ul className={`${s.list} ${s.card}`}>
        {story.notes.map((item) => (
          <li key={item.id}>
            <button type="button" className={s.noteRow} onClick={() => setOpenId(item.id)}>
              <strong>{item.title}</strong>
              <span><span className={s.convTime}>{item.time}</span> {item.preview}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className={s.listFoot}>3 notes</p>
    </div>
  );
}

// ---------------------------------------------------------------- Calendrier
function CalendarApp({ story, onHome }: { story: Story; onHome: () => void }) {
  const events = [
    { time: "09:00", title: "Visite médicale Hugo ?? relancer la médecine du travail", tone: "#e8432e" },
    { time: "09:00", title: "Fournisseur bois (rappeler)", tone: "#2b6fe8" },
    { time: "11:30", title: "Point Karim ?? fin d'essai, vérifier la date", tone: "#e8432e" },
    { time: "14:00", title: "Préparer l'arrivée de Léa (contrat, badge, mutuelle)", tone: "#f59e0b" },
    { time: "16:00", title: "Hugo part (rendez-vous médecin)", tone: "#16a34a" },
    { time: "17:30", title: "Envoyer les variables à Sophie !!!", tone: "#e8432e" },
  ];
  return (
    <div className={s.app}>
      <NavBar back="Novembre" onBack={onHome} right={<Search size={20} />} />
      <h2 className={s.largeTitle}>{capitalize(story.dateLabel)}</h2>
      <ul className={s.events}>
        {events.map((event, index) => (
          <li key={index} className={s.event} style={{ "--tone": event.tone } as CSSProperties}>
            <span className={s.eventTime}>{event.time}</span>
            <span className={s.eventTitle}>{event.title}</span>
          </li>
        ))}
      </ul>
      <p className={s.listFoot}>Deux événements se chevauchent à 9:00</p>
    </div>
  );
}

// ---------------------------------------------------------------- Téléphone
function PhoneApp({ onHome }: { onHome: () => void }) {
  const calls = [
    { who: "Cabinet Morel", detail: "Appel manqué (2)", time: "08:02", missed: true },
    { who: "Médecine du travail", detail: "Appel manqué", time: "Hier", missed: true },
    { who: "Karim Benali", detail: "Appel manqué", time: "Hier", missed: true },
    { who: "Mutuelle", detail: "Sortant", time: "Hier", missed: false },
    { who: "Maman", detail: "Entrant", time: "Sam.", missed: false },
  ];
  return (
    <div className={s.app}>
      <NavBar back="Favoris" onBack={onHome} />
      <h2 className={s.largeTitle}>Récents</h2>
      <div className={s.voicemail}>
        <p className={s.voicemailHead}><Voicemail size={18} /><strong>Messagerie · Cabinet Morel</strong><span>0:42</span></p>
        <p className={s.voicemailText}>« Oui bonjour Claire, c'est Sophie du cabinet. Je n'ai toujours rien pour les variables du mois… Si je n'ai rien jeudi matin je reprends le mois dernier, mais il y aura des régularisations après. Rappelez-moi. »</p>
        <p className={s.voicemailNote}>Transcription</p>
      </div>
      <ul className={s.list}>
        {calls.map((call, index) => (
          <li key={index} className={s.callRow}>
            <span className={s.callIcon}>{call.missed ? <PhoneMissed size={16} /> : null}</span>
            <span className={s.convText}><strong className={call.missed ? s.missed : ""}>{call.who}</strong><span className={s.convPreview}>{call.detail}</span></span>
            <span className={s.convTime}>{call.time}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------- RH Pilot
function PilotApp({ story }: { story: Story }) {
  const [done, setDone] = useState<Record<string, boolean>>({});
  return (
    <div className={`${s.app} ${s.pilotApp}`}>
      <div className={s.pilotHead}>
        <Logomark size={28} />
        <span>Atelier & Co</span>
      </div>
      <div className={s.pilotScroll}>
        <p className={s.pilotDate}>{capitalize(story.dateLabel)}</p>
        <h2 className={s.pilotHello}>Bonjour Claire<span>.</span></h2>
        <p className={s.pilotLead}>Cette semaine, tout est ici. Rien ne dépend de votre mémoire.</p>
        <ul className={s.pilotList}>
          {story.pilot.map((item) => (
            <li key={item.id} className={s.pilotCard}>
              <p className={s.pilotKind}>{item.kind}</p>
              <p className={s.pilotWho}><strong>{item.who}</strong><span>{item.when}</span></p>
              <p className={s.pilotDetail}>{item.detail}</p>
              {item.action ? (
                done[item.id]
                  ? <p className={s.pilotDone}><Check size={15} strokeWidth={3} />{item.action.done}</p>
                  : <button type="button" className={s.pilotButton} onClick={() => setDone((current) => ({ ...current, [item.id]: true }))}>{item.action.label}</button>
              ) : null}
            </li>
          ))}
        </ul>
        <p className={s.pilotSum}>Tout ce que vous venez de lire dans ce téléphone, au même endroit.</p>
        <div className={s.reveal}>
          <p className={s.revealTitle}>Claire n'existe pas.<br />Son lundi matin, si.</p>
          <p className={s.revealText}>RH Pilot suit les congés, les périodes d'essai, les arrivées, les visites médicales et la paie des TPE et PME. Les dates et les rappels suivent tout seuls.</p>
          {/* Adresses complètes : la page est aussi servie sur le domaine de la campagne. */}
          <a href={`${CANONICAL_SITE_URL}/services#demo`} className={s.revealPrimary}>Essayer sans compte</a>
          <a href={`${CANONICAL_SITE_URL}/sign-up`} className={s.revealSecondary}>Créer mon espace gratuit</a>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Téléphone complet
export function ClairePhone({ today }: { today: string }) {
  const story = useMemo(() => buildStory(today), [today]);
  const [screen, setScreen] = useState<Screen>("off");
  const [app, setApp] = useState<AppId | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [origin, setOrigin] = useState("50% 50%");
  const [leaving, setLeaving] = useState<"lock" | "app" | null>(null);
  const [time, setTime] = useState("");
  const [scale, setScale] = useState(1);
  const screenRef = useRef<HTMLDivElement>(null);
  const swipeStart = useRef<number | null>(null);

  useEffect(() => {
    setTime(parisTime());
    const timer = window.setInterval(() => setTime(parisTime()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  // Sur ordinateur, le téléphone tient dans la hauteur de la fenêtre ; sur téléphone, la page est le téléphone.
  useEffect(() => {
    const fit = () => setScale(window.innerWidth <= 520 ? 1 : Math.min(1, (window.innerHeight - 120) / 868));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  const unlock = useCallback((then?: () => void) => {
    setLeaving("lock");
    window.setTimeout(() => { setLeaving(null); setScreen(then ? "app" : "home"); then?.(); }, 320);
  }, []);

  const open = useCallback((event: MouseEvent<HTMLElement>, id: AppId) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const box = screenRef.current?.getBoundingClientRect();
    if (box) setOrigin(`${(rect.left + rect.width / 2 - box.left) / scale}px ${(rect.top + 30 - box.top) / scale}px`);
    setApp(id);
    setOpenId(null);
    setScreen("app");
  }, [scale]);

  const home = useCallback(() => {
    if (screen === "lock") { unlock(); return; }
    if (screen !== "app") return;
    setLeaving("app");
    window.setTimeout(() => { setLeaving(null); setScreen("home"); setApp(null); setOpenId(null); }, 260);
  }, [screen, unlock]);

  const dark = screen === "app";
  const unread = story.notifications.length;

  return (
    <main className={s.page}>
      <div className={s.stage}>
        <div className={s.device} style={{ zoom: scale } as CSSProperties}>
          <div className={s.screen} ref={screenRef} data-screen={screen}>
            <div className={s.wallpaper} aria-hidden="true" />

            {screen === "off" ? (
              <button type="button" className={s.off} onClick={() => setScreen("lock")}>
                <span className={s.offTitle}>Tu as trouvé le téléphone de Claire.</span>
                <span className={s.offText}>Elle dirige une entreprise de douze personnes. Elle n'a pas mis de code.</span>
                <span className={s.offCta}>Fouille-le</span>
              </button>
            ) : null}

            {screen !== "off" ? <StatusBar time={time} dark={dark && app !== null} /> : null}
            <div className={s.island} aria-hidden="true" />

            {screen === "lock" ? (
              <section
                className={`${s.lock} ${leaving === "lock" ? s.lockLeaving : ""}`}
                onPointerDown={(event) => { swipeStart.current = event.clientY; }}
                onPointerUp={(event) => { if (swipeStart.current !== null && swipeStart.current - event.clientY > 40) unlock(); swipeStart.current = null; }}
                aria-label="Écran verrouillé"
              >
                <Lock size={16} className={s.padlock} />
                <p className={s.lockDate}>{capitalize(story.dateLabel)}</p>
                <p className={s.lockTime} suppressHydrationWarning>{time}</p>
                <div className={s.notifs}>
                  {story.notifications.map((notification, index) => (
                    <button
                      key={index}
                      type="button"
                      className={s.notif}
                      style={{ animationDelay: `${0.15 + index * 0.09}s` }}
                      onClick={() => unlock(() => { setApp(notification.target.app); setOpenId(notification.target.id ?? null); setOrigin("50% 30%"); })}
                    >
                      <span className={s.notifIcon} style={{ background: ICONS[notification.app === "calendar" ? "calendar" : notification.app].background }}>
                        {notification.app === "messages" ? <MessageCircle size={13} fill="currentColor" /> : notification.app === "mail" ? <Mail size={13} /> : <CalendarDays size={13} />}
                      </span>
                      <span className={s.notifBody}>
                        <span className={s.notifTop}><strong>{notification.title}</strong><span>{notification.time}</span></span>
                        <span className={s.notifText}>{notification.text}</span>
                      </span>
                    </button>
                  ))}
                  <p className={s.more}>+ {38 - unread} autres notifications</p>
                </div>
                <div className={s.lockActions}>
                  <span className={s.lockButton}><Flashlight size={20} /></span>
                  <span className={s.lockButton}><Camera size={20} /></span>
                </div>
                <button type="button" className={s.swipeHint} onClick={() => unlock()}>Balayez vers le haut pour ouvrir</button>
              </section>
            ) : null}

            {screen === "home" || (screen === "app" && leaving === "app") ? (
              <section className={s.home} aria-label="Écran d'accueil">
                <button type="button" className={s.widget} onClick={(event) => open(event, "calendar")} aria-label="Widget Calendrier">
                  <span className={s.widgetDay}><span>{story.weekdayLabel}</span><strong>{story.dayNumber}</strong><em>6 événements</em></span>
                  <span className={s.widgetEvents}>
                    <span style={{ "--tone": "#e8432e" } as CSSProperties}><b>09:00</b>Visite médicale Hugo ??</span>
                    <span style={{ "--tone": "#e8432e" } as CSSProperties}><b>11:30</b>Point Karim ?? fin d'essai</span>
                    <span style={{ "--tone": "#f59e0b" } as CSSProperties}><b>14:00</b>Préparer l'arrivée de Léa</span>
                  </span>
                </button>
                <p className={s.widgetLabel}>Calendrier</p>
                <div className={s.grid}>{GRID.map((id) => <AppIcon key={id} id={id} onOpen={open} />)}</div>
                <p className={s.pageDots}><i data-on /><i /><i /></p>
                <div className={s.dock}>{DOCK.map((id) => <AppIcon key={id} id={id} onOpen={open} size="dock" />)}</div>
              </section>
            ) : null}

            {screen === "app" && app ? (
              <section className={`${s.appLayer} ${leaving === "app" ? s.appLeaving : ""}`} style={{ transformOrigin: origin }}>
                {app === "messages" ? <MessagesApp story={story} openId={openId} setOpenId={setOpenId} onHome={home} /> : null}
                {app === "mail" ? <MailApp story={story} openId={openId} setOpenId={setOpenId} onHome={home} /> : null}
                {app === "notes" ? <NotesApp story={story} openId={openId} setOpenId={setOpenId} onHome={home} /> : null}
                {app === "calendar" ? <CalendarApp story={story} onHome={home} /> : null}
                {app === "phone" ? <PhoneApp onHome={home} /> : null}
                {app === "rhpilot" ? <PilotApp story={story} /> : null}
              </section>
            ) : null}

            {screen !== "off" ? <button type="button" className={`${s.homeBar} ${dark ? s.homeBarDark : ""}`} onClick={home} aria-label={screen === "lock" ? "Déverrouiller" : "Retour à l'accueil"} /> : null}
          </div>
        </div>
      </div>
      <p className={s.credit}>Une histoire inventée par <a href={CANONICAL_SITE_URL}>RH Pilot</a>. Claire et Atelier & Co n'existent pas.</p>
    </main>
  );
}
