"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import {
  CalendarDays, Camera, Check, ChevronLeft, Clock, Cloud, Flashlight, Globe, Image as ImageIcon, Landmark, Lock, Mail, Map as MapIcon,
  MessageCircle, Mic, Music, Paperclip, Phone, PhoneMissed, PhoneOff, Search, Settings, SquarePen, StickyNote, Voicemail,
} from "lucide-react";
import { Logomark } from "@/components/Brand";
import { CANONICAL_SITE_URL } from "@/lib/appUrl";
import { buildStory, type Bubble, type LiveEvent, type Mail as MailItem, type Story } from "./story";
import s from "./ClairePhone.module.css";

// « Le téléphone de Claire » : une gérante de TPE a perdu son téléphone, le visiteur
// le fouille. Chaque application montre un morceau du désordre RH de sa semaine, et le
// téléphone vit pendant la visite (messages, appel manqué puis message vocal, batterie
// faible). L'application RH Pilot montre les mêmes situations réglées ; la fin dit que
// Claire n'existe pas. Icônes et fond d'écran propres à RH Pilot : aucune icône d'Apple.

type AppId = "messages" | "mail" | "notes" | "calendar" | "phone" | "photos" | "rhpilot";
type Screen = "lock" | "home" | "app";
type Target = { app: AppId; id?: string | null };
type Banner = { key: number; app: "messages" | "mail" | "phone"; title: string; text: string; target: Target };
type Call = { caller: string; lines: string[]; voicemail: string; phase: "ringing" | "active"; shown: number; seconds: number };
type Badges = { messages: number; mail: number; phone: number };
type VoicemailItem = { from: string; duration: string; text: string; fresh: boolean; when: string };
type Recent = { who: string; detail: string; time: string; missed: boolean };

const ICONS: Record<string, { label: string; icon: ReactNode; background: string; app?: AppId; badge?: keyof Badges }> = {
  calendar: { label: "Calendrier", icon: <CalendarDays size={30} strokeWidth={1.9} />, background: "linear-gradient(170deg,#ff9a7a 0%,#f25a3c 55%,#d93c22 100%)", app: "calendar" },
  photos: { label: "Photos", icon: <ImageIcon size={30} strokeWidth={1.9} />, background: "linear-gradient(170deg,#ffb3d9 0%,#c27cf0 50%,#7c5cf2 100%)", app: "photos" },
  camera: { label: "Caméra", icon: <Camera size={30} strokeWidth={1.9} />, background: "linear-gradient(170deg,#c7cad1 0%,#8d929c 55%,#5b6069 100%)" },
  weather: { label: "Météo", icon: <Cloud size={30} strokeWidth={1.9} fill="currentColor" />, background: "linear-gradient(170deg,#8fd3ff 0%,#3f8cf0 60%,#2563eb 100%)" },
  notes: { label: "Notes", icon: <StickyNote size={30} strokeWidth={1.9} />, background: "linear-gradient(170deg,#fff0a8 0%,#fcd34d 50%,#f59e0b 100%)", app: "notes" },
  clock: { label: "Horloge", icon: <Clock size={32} strokeWidth={1.8} />, background: "linear-gradient(170deg,#4b4b52 0%,#1c1c20 60%,#050506 100%)" },
  maps: { label: "Plans", icon: <MapIcon size={30} strokeWidth={1.9} />, background: "linear-gradient(170deg,#a7f3c0 0%,#34c46a 55%,#15924a 100%)" },
  settings: { label: "Réglages", icon: <Settings size={32} strokeWidth={1.8} />, background: "linear-gradient(170deg,#e4e4e7 0%,#a1a1aa 55%,#6b6b73 100%)" },
  rhpilot: { label: "RH Pilot", icon: null, background: "transparent", app: "rhpilot" },
  bank: { label: "Ma banque", icon: <Landmark size={30} strokeWidth={1.9} />, background: "linear-gradient(170deg,#7ff0dc 0%,#14b8a6 55%,#0f766e 100%)" },
  music: { label: "Musique", icon: <Music size={30} strokeWidth={2} />, background: "linear-gradient(170deg,#ffb4c0 0%,#fb5b7a 55%,#e11d48 100%)" },
  internet: { label: "Internet", icon: <Globe size={31} strokeWidth={1.8} />, background: "linear-gradient(170deg,#a9d4ff 0%,#4a90f5 55%,#1d4ed8 100%)" },
  phone: { label: "Téléphone", icon: <Phone size={28} strokeWidth={2} fill="currentColor" />, background: "linear-gradient(170deg,#8ef0b4 0%,#34c46a 55%,#16a34a 100%)", app: "phone", badge: "phone" },
  messages: { label: "Messages", icon: <MessageCircle size={30} strokeWidth={2} fill="currentColor" />, background: "linear-gradient(170deg,#8ef0b4 0%,#34c46a 55%,#1f9d55 100%)", app: "messages", badge: "messages" },
  mail: { label: "Mail", icon: <Mail size={30} strokeWidth={1.9} />, background: "linear-gradient(170deg,#9fd4ff 0%,#4a95f5 55%,#2563eb 100%)", app: "mail", badge: "mail" },
};
const GRID = ["calendar", "photos", "camera", "weather", "notes", "clock", "maps", "settings", "rhpilot", "bank", "music", "internet"];
const DOCK = ["phone", "messages", "mail", "internet"];

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const parisTime = () => new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });
const buzz = (pattern: number | number[]) => { try { navigator.vibrate?.(pattern); } catch { /* vibration indisponible */ } };

function StatusBar({ time, dark, battery }: { time: string; dark: boolean; battery: { level: number; saver: boolean } }) {
  return (
    <div className={`${s.status} ${dark ? s.statusDark : ""}`} aria-hidden="true">
      <span className={s.statusTime} suppressHydrationWarning>{time}</span>
      <span className={s.statusIcons}>
        <svg width="18" height="12" viewBox="0 0 18 12"><rect x="0" y="8" width="3" height="4" rx="1" fill="currentColor" /><rect x="5" y="5.5" width="3" height="6.5" rx="1" fill="currentColor" /><rect x="10" y="3" width="3" height="9" rx="1" fill="currentColor" /><rect x="15" y="0" width="3" height="12" rx="1" fill="currentColor" opacity="0.35" /></svg>
        <svg width="16" height="12" viewBox="0 0 16 12"><path d="M8 11.5 5.6 9a3.4 3.4 0 0 1 4.8 0L8 11.5Zm-4.2-4.3L2.4 5.8a8 8 0 0 1 11.2 0l-1.4 1.4a6 6 0 0 0-8.4 0ZM.9 4.3-.5 2.9a12 12 0 0 1 17 0L15 4.3a10 10 0 0 0-14.1 0Z" fill="currentColor" /></svg>
        <span className={s.battery}><span className={s.batteryLevel} style={{ width: `${Math.max(2.5, battery.level * 0.21)}px`, background: battery.saver ? "#ffd60a" : "#ff3b30" }} /></span>
      </span>
    </div>
  );
}

function AppIcon({ id, onOpen, badges, size = "grid" }: { id: string; onOpen: (event: MouseEvent<HTMLElement>, app: AppId) => void; badges: Badges; size?: "grid" | "dock" }) {
  const icon = ICONS[id];
  const [pressed, setPressed] = useState(false);
  const count = icon.badge ? badges[icon.badge] : 0;
  return (
    <button
      type="button"
      className={`${s.appIcon} ${size === "dock" ? s.dockIcon : ""} ${pressed ? s.pressed : ""}`}
      onClick={(event) => {
        if (icon.app) onOpen(event, icon.app);
        else { setPressed(true); window.setTimeout(() => setPressed(false), 260); }
      }}
      aria-label={count ? `${icon.label}, ${count} non lus` : icon.label}
    >
      <span className={`${s.iconTile} ${id === "rhpilot" ? s.iconPilot : ""}`} style={{ background: icon.background }}>
        {id === "rhpilot" ? <span className={s.pilotTile}><Logomark size={62} /></span> : <span className={s.glyph}>{icon.icon}</span>}
        {count ? <span className={s.badge} key={count}>{count}</span> : null}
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
function MessagesApp({ story, extras, order, openId, setOpenId, onHome }: { story: Story; extras: Record<string, Bubble[]>; order: string[]; openId: string | null; setOpenId: (id: string | null) => void; onHome: () => void }) {
  const conversations = useMemo(() => {
    const rank = (id: string) => order.indexOf(id);
    return [...story.conversations]
      .map((item) => {
        const added = extras[item.id];
        return added?.length ? { ...item, preview: added[added.length - 1].text, time: "maintenant", unread: true } : item;
      })
      .sort((a, b) => rank(b.id) - rank(a.id));
  }, [story, extras, order]);
  const conversation = conversations.find((item) => item.id === openId);
  const scroller = useRef<HTMLDivElement>(null);
  const added = conversation ? extras[conversation.id] ?? [] : [];
  useEffect(() => { if (scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight; }, [openId, added.length]);
  if (conversation) {
    const thread: Array<{ divider: string } | Bubble> = [...conversation.thread, ...(added.length ? [{ divider: "À l'instant" }, ...added] : [])];
    return (
      <div className={s.app}>
        <div className={s.threadHead}>
          <button type="button" className={s.back} onClick={() => setOpenId(null)}><ChevronLeft size={26} strokeWidth={2.4} /><span className={s.backCount}>{14 + Object.values(extras).reduce((total, list) => total + list.length, 0)}</span></button>
          <span className={s.threadWho}><span className={`${s.avatar} ${s.avatarSmall}`}>{conversation.initials}</span>{conversation.name}</span>
          <span />
        </div>
        <div className={s.thread} ref={scroller}>
          {thread.map((item, index) => {
            if ("divider" in item) return <p key={index} className={s.divider}>{item.divider}</p>;
            const bubble = item as Bubble;
            const next = thread[index + 1];
            const tail = !next || "divider" in next || (next as Bubble).from !== bubble.from;
            return (
              <div key={index} className={`${s.bubbleRow} ${bubble.from === "me" ? s.mine : ""}`}>
                {bubble.author ? <span className={s.author}>{bubble.author}</span> : null}
                <p className={`${s.bubble} ${tail ? s.tail : ""}`}>{bubble.text}</p>
              </div>
            );
          })}
          {conversation.typing && !added.length ? <div className={s.bubbleRow}><p className={`${s.bubble} ${s.typing}`}><i /><i /><i /></p></div> : null}
        </div>
        <div className={s.composer}><span className={s.plus}>+</span><span className={s.field}>Message</span><Mic size={20} className={s.mic} /></div>
      </div>
    );
  }
  return (
    <div className={s.app}>
      <NavBar back="Filtres" onBack={onHome} right={<SquarePen size={22} />} />
      <h2 className={s.largeTitle}>Messages</h2>
      <SearchField />
      <ul className={s.list}>
        {conversations.map((item) => (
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
function MailApp({ mails, openId, setOpenId, onHome, unread }: { mails: MailItem[]; openId: string | null; setOpenId: (id: string | null) => void; onHome: () => void; unread: number }) {
  const mail = mails.find((item) => item.id === openId);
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
        {mails.map((item) => (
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
      <p className={s.listFoot}>Mis à jour à l&apos;instant · {unread} non lus</p>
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
      <NavBar back={capitalize(story.dateLabel.split(" ").slice(-1)[0])} onBack={onHome} right={<Search size={20} />} />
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
function PhoneApp({ recents, voicemails, onHome }: { recents: Recent[]; voicemails: VoicemailItem[]; onHome: () => void }) {
  return (
    <div className={s.app}>
      <NavBar back="Favoris" onBack={onHome} />
      <h2 className={s.largeTitle}>Messagerie</h2>
      {voicemails.map((voicemail, index) => (
        <div key={`${voicemail.from}-${index}`} className={`${s.voicemail} ${voicemail.fresh ? s.voicemailFresh : ""}`}>
          <p className={s.voicemailHead}>{voicemail.fresh ? <span className={s.freshDot} /> : <Voicemail size={18} />}<strong>{voicemail.from}</strong><span>{voicemail.when} · {voicemail.duration}</span></p>
          <p className={s.voicemailText}>{voicemail.text}</p>
          <p className={s.voicemailNote}>Transcription</p>
        </div>
      ))}
      <h3 className={s.sectionTitle}>Récents</h3>
      <ul className={s.list}>
        {recents.map((call, index) => (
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

// ---------------------------------------------------------------- Photos
function PhotosApp({ story, openId, setOpenId, onHome }: { story: Story; openId: string | null; setOpenId: (id: string | null) => void; onHome: () => void }) {
  const photo = story.photos.find((item) => item.src === openId);
  if (photo) {
    return (
      <div className={`${s.app} ${s.photoViewer}`}>
        <div className={s.viewerHead}>
          <button type="button" className={s.back} onClick={() => setOpenId(null)}><ChevronLeft size={26} strokeWidth={2.4} /></button>
          <span className={s.viewerTitle}><strong>{photo.label}</strong>{photo.when}</span>
          <span />
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className={s.viewerImage} src={photo.src} alt="" />
      </div>
    );
  }
  return (
    <div className={s.app}>
      <NavBar back="Albums" onBack={onHome} right={<span className={s.select}>Sélectionner</span>} />
      <h2 className={s.largeTitle}>Photothèque</h2>
      <p className={s.photoCount}>{story.photos.length} photos et captures</p>
      <div className={s.photoGrid}>
        {story.photos.map((item) => (
          <button key={item.src} type="button" className={s.photoThumb} onClick={() => setOpenId(item.src)} aria-label={`${item.label}, ${item.when}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={item.src} alt="" loading="lazy" />
          </button>
        ))}
      </div>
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
          <p className={s.revealTitle}>Claire n&apos;existe pas.<br />Son lundi matin, si.</p>
          <p className={s.revealText}>RH Pilot suit les congés, les périodes d&apos;essai, les arrivées, les visites médicales et la paie des TPE et PME. Les dates et les rappels suivent tout seuls.</p>
          {/* Adresses complètes : la page est aussi servie sur le domaine de la campagne. */}
          <a href={`${CANONICAL_SITE_URL}/services#demo`} className={s.revealPrimary}>Essayer sans compte</a>
          <a href={`${CANONICAL_SITE_URL}/sign-up`} className={s.revealSecondary}>Créer mon espace gratuit</a>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Appel entrant
function IncomingCall({ call, onDecline, onAccept }: { call: Call; onDecline: () => void; onAccept: () => void }) {
  const active = call.phase === "active";
  return (
    <div className={s.callScreen} role="dialog" aria-label={`Appel de ${call.caller}`}>
      <div className={s.callTop}>
        <p className={s.callState}>{active ? `00:${String(call.seconds).padStart(2, "0")}` : "Appel mobile…"}</p>
        <p className={s.callName}>{call.caller}</p>
      </div>
      {active ? (
        <div className={s.callTranscript}>
          {call.lines.slice(0, call.shown).map((line, index) => <p key={index}>{line}</p>)}
        </div>
      ) : null}
      <div className={s.callActions}>
        {active ? (
          <button type="button" className={s.callButton} onClick={onDecline}><span className={s.decline}><PhoneOff size={30} /></span>Raccrocher</button>
        ) : (
          <>
            <button type="button" className={s.callButton} onClick={onDecline}><span className={s.decline}><PhoneOff size={30} /></span>Refuser</button>
            <button type="button" className={s.callButton} onClick={onAccept}><span className={s.accept}><Phone size={30} fill="currentColor" /></span>Accepter</button>
          </>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Téléphone complet
export function ClairePhone({ today }: { today: string }) {
  const story = useMemo(() => buildStory(today), [today]);
  const [screen, setScreen] = useState<Screen>("lock");
  const [app, setApp] = useState<AppId | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [origin, setOrigin] = useState("50% 50%");
  const [leaving, setLeaving] = useState<"lock" | "app" | null>(null);
  const [time, setTime] = useState("");
  const [scale, setScale] = useState(1);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  // Ce qui arrive pendant la visite
  const [banner, setBanner] = useState<Banner | null>(null);
  const [call, setCall] = useState<Call | null>(null);
  const [batteryAlert, setBatteryAlert] = useState(false);
  const [battery, setBattery] = useState({ level: 4, saver: false });
  const [badges, setBadges] = useState<Badges>({ messages: 14, mail: 27, phone: 3 });
  const [extras, setExtras] = useState<Record<string, Bubble[]>>({});
  const [order, setOrder] = useState<string[]>([]);
  const [mails, setMails] = useState<MailItem[]>(story.mails);
  const [recents, setRecents] = useState<Recent[]>([
    { who: "Cabinet Morel", detail: "Appel manqué (2)", time: "08:02", missed: true },
    { who: "Médecine du travail", detail: "Appel manqué", time: "Hier", missed: true },
    { who: "Karim Benali", detail: "Appel manqué", time: "Hier", missed: true },
    { who: "Mutuelle", detail: "Sortant", time: "Hier", missed: false },
    { who: "Maman", detail: "Entrant", time: "Sam.", missed: false },
  ]);
  const [voicemails, setVoicemails] = useState<VoicemailItem[]>([
    { from: "Médecine du travail", duration: "0:24", when: "Hier", fresh: false, text: "« Bonjour Madame, c'est le service de santé au travail. Nous attendons toujours vos disponibilités pour la visite de M. Petit. Merci de nous rappeler. »" },
  ]);

  const screenRef = useRef<HTMLDivElement>(null);
  const swipeStart = useRef<number | null>(null);
  const timers = useRef<number[]>([]);
  const later = useCallback((delay: number, run: () => void) => { timers.current.push(window.setTimeout(run, delay)); }, []);
  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((timer) => window.clearTimeout(timer));
  }, []);

  useEffect(() => {
    setTime(parisTime());
    const timer = window.setInterval(() => setTime(parisTime()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  // Sur ordinateur, le téléphone occupe la hauteur de la fenêtre ; sur téléphone, la page est le téléphone.
  useEffect(() => {
    const fit = () => setScale(window.innerWidth <= 520 ? 1 : Math.min(1.12, (window.innerHeight - 36) / 868));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  const unlock = useCallback((then?: () => void) => {
    setLeaving("lock");
    window.setTimeout(() => { setLeaving(null); setScreen(then ? "app" : "home"); then?.(); }, 320);
  }, []);

  const openTarget = useCallback((target: Target) => {
    const go = () => { setApp(target.app); setOpenId(target.id ?? null); setOrigin("50% 12%"); setScreen("app"); };
    if (screen === "lock") unlock(go); else go();
  }, [screen, unlock]);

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

  const showBanner = useCallback((next: Omit<Banner, "key">) => {
    const key = Date.now();
    setBanner({ ...next, key });
    buzz(120);
    later(5200, () => setBanner((current) => (current?.key === key ? null : current)));
  }, [later]);

  // Fin d'appel, refusé ou décroché : appel manqué si refusé, puis le message vocal arrive.
  const endCall = useCallback((current: Call, answered: boolean) => {
    setCall(null);
    buzz(0);
    if (!answered) {
      setBadges((value) => ({ ...value, phone: value.phone + 1 }));
      setRecents((list) => [{ who: current.caller, detail: "Appel manqué", time: "maintenant", missed: true }, ...list]);
      later(700, () => showBanner({ app: "phone", title: "Appel manqué", text: current.caller, target: { app: "phone" } }));
    } else {
      setRecents((list) => [{ who: current.caller, detail: "Entrant · 0:08", time: "maintenant", missed: false }, ...list]);
    }
    later(answered ? 2500 : 7000, () => {
      setVoicemails((list) => [{ from: current.caller, duration: "0:38", when: "À l'instant", fresh: true, text: current.voicemail }, ...list.map((item) => ({ ...item, fresh: false }))]);
      setBadges((value) => ({ ...value, phone: value.phone + 1 }));
      showBanner({ app: "phone", title: "Messagerie", text: `${current.caller} a laissé un message (0:38)`, target: { app: "phone" } });
    });
  }, [later, showBanner]);

  const fire = useCallback((event: LiveEvent) => {
    if (event.kind === "message") {
      setExtras((current) => ({ ...current, [event.conversation]: [...(current[event.conversation] ?? []), { from: "them", text: event.text }] }));
      setOrder((current) => [...current.filter((id) => id !== event.conversation), event.conversation]);
      setBadges((value) => ({ ...value, messages: value.messages + 1 }));
      showBanner({ app: "messages", title: event.title, text: event.text, target: { app: "messages", id: event.conversation } });
    } else if (event.kind === "mail") {
      setMails((current) => [event.mail, ...current]);
      setBadges((value) => ({ ...value, mail: value.mail + 1 }));
      showBanner({ app: "mail", title: event.mail.from, text: event.mail.subject, target: { app: "mail", id: event.mail.id } });
    } else if (event.kind === "call") {
      setBanner(null);
      setCall({ caller: event.caller, lines: event.lines, voicemail: event.voicemail, phase: "ringing", shown: 0, seconds: 0 });
      buzz([500, 300, 500, 300, 500, 300, 500]);
    } else {
      setBattery((value) => ({ ...value, level: 3 }));
      setBatteryAlert(true);
      buzz(200);
    }
  }, [showBanner]);

  // Horloge de la visite : elle avance quand rien n'occupe l'écran, et s'arrête dans
  // l'application RH Pilot, où tout est calme.
  const state = useRef({ app, screen, call, batteryAlert });
  useEffect(() => { state.current = { app, screen, call, batteryAlert }; }, [app, screen, call, batteryAlert]);
  useEffect(() => {
    let elapsed = 0;
    let next = 0;
    const timer = window.setInterval(() => {
      const current = state.current;
      if (current.call || current.batteryAlert || (current.screen === "app" && current.app === "rhpilot")) return;
      elapsed += 1;
      if (next < story.events.length && story.events[next].at <= elapsed) {
        fire(story.events[next]);
        next += 1;
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [story, fire]);

  // Appel : il sonne huit secondes, puis il est manqué ; décroché, la comptable parle puis raccroche.
  const ringing = call?.phase === "ringing" ? call : null;
  useEffect(() => {
    if (!ringing) return;
    const timer = window.setTimeout(() => endCall(ringing, false), 8000);
    return () => window.clearTimeout(timer);
  }, [ringing, endCall]);
  const activeCall = call?.phase === "active";
  useEffect(() => {
    if (!activeCall) return;
    const timer = window.setInterval(() => {
      setCall((current) => {
        if (!current || current.phase !== "active") return current;
        const seconds = current.seconds + 1;
        return { ...current, seconds, shown: Math.min(current.lines.length, Math.floor(seconds / 2) + 1) };
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeCall]);
  // La fin d'appel reste hors de la mise à jour d'état, pour ne se produire qu'une fois.
  const hungUp = call?.phase === "active" && call.seconds >= 8 ? call : null;
  useEffect(() => {
    if (hungUp) endCall(hungUp, true);
  }, [hungUp, endCall]);

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    if (window.innerWidth <= 520 || event.pointerType !== "mouse") return;
    setTilt({ x: event.clientX / window.innerWidth - 0.5, y: event.clientY / window.innerHeight - 0.5 });
  };

  const dark = screen === "app";
  const deviceStyle = { zoom: scale, transform: `rotateY(${tilt.x * 9}deg) rotateX(${-tilt.y * 7}deg)`, "--gx": `${50 + tilt.x * 90}%`, "--gy": `${30 + tilt.y * 70}%` } as CSSProperties;

  return (
    <main className={s.page} onPointerMove={onPointerMove} onPointerLeave={() => setTilt({ x: 0, y: 0 })}>
      <div className={s.stage}>
        <div className={s.device} style={deviceStyle}>
          <div className={s.screen} ref={screenRef} data-screen={screen}>
            <div className={s.wallpaper} aria-hidden="true" />
            <StatusBar time={time} dark={dark && app !== null && !call} battery={battery} />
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
                  {story.notifications.slice(0, 3).map((notification, index) => (
                    <button
                      key={index}
                      type="button"
                      className={`${s.notif} ${index === 2 ? s.stack : ""}`}
                      style={{ animationDelay: `${0.5 + index * 1.3}s` }}
                      onClick={() => openTarget({ app: notification.target.app, id: notification.target.id })}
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
                  <p className={s.more}>+ 35 autres notifications</p>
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
                    <span style={{ "--tone": "#e8432e" } as CSSProperties}><b>11:30</b>Point Karim ?? fin d&apos;essai</span>
                    <span style={{ "--tone": "#f59e0b" } as CSSProperties}><b>14:00</b>Préparer l&apos;arrivée de Léa</span>
                  </span>
                </button>
                <p className={s.widgetLabel}>Calendrier</p>
                <div className={s.grid}>{GRID.map((id) => <AppIcon key={id} id={id} onOpen={open} badges={badges} />)}</div>
                <p className={s.pageDots}><i data-on /><i /><i /></p>
                <div className={s.dock}>{DOCK.map((id) => <AppIcon key={id} id={id} onOpen={open} badges={badges} size="dock" />)}</div>
              </section>
            ) : null}

            {screen === "app" && app ? (
              <section className={`${s.appLayer} ${leaving === "app" ? s.appLeaving : ""}`} style={{ transformOrigin: origin }}>
                {app === "messages" ? <MessagesApp story={story} extras={extras} order={order} openId={openId} setOpenId={setOpenId} onHome={home} /> : null}
                {app === "mail" ? <MailApp mails={mails} openId={openId} setOpenId={setOpenId} onHome={home} unread={badges.mail} /> : null}
                {app === "notes" ? <NotesApp story={story} openId={openId} setOpenId={setOpenId} onHome={home} /> : null}
                {app === "calendar" ? <CalendarApp story={story} onHome={home} /> : null}
                {app === "phone" ? <PhoneApp recents={recents} voicemails={voicemails} onHome={home} /> : null}
                {app === "photos" ? <PhotosApp story={story} openId={openId} setOpenId={setOpenId} onHome={home} /> : null}
                {app === "rhpilot" ? <PilotApp story={story} /> : null}
              </section>
            ) : null}

            {banner && !call ? (
              <button key={banner.key} type="button" className={s.banner} onClick={() => { setBanner(null); openTarget(banner.target); }}>
                <span className={s.notifIcon} style={{ background: ICONS[banner.app].background }}>
                  {banner.app === "messages" ? <MessageCircle size={13} fill="currentColor" /> : banner.app === "mail" ? <Mail size={13} /> : <Phone size={13} fill="currentColor" />}
                </span>
                <span className={s.notifBody}>
                  <span className={s.notifTop}><strong>{banner.title}</strong><span>maintenant</span></span>
                  <span className={s.notifText}>{banner.text}</span>
                </span>
              </button>
            ) : null}

            {call ? (
              <IncomingCall
                call={call}
                onDecline={() => endCall(call, call.phase === "active")}
                onAccept={() => { buzz(0); setCall({ ...call, phase: "active", shown: 1, seconds: 0 }); }}
              />
            ) : null}

            {batteryAlert ? (
              <div className={s.alertLayer}>
                <div className={s.alert} role="alertdialog" aria-label="Batterie faible">
                  <p className={s.alertTitle}>Batterie faible</p>
                  <p className={s.alertText}>3 % de batterie restante</p>
                  <div className={s.alertButtons}>
                    <button type="button" onClick={() => { setBattery({ level: 3, saver: true }); setBatteryAlert(false); }}>Mode Économie d&apos;énergie</button>
                    <button type="button" onClick={() => setBatteryAlert(false)}>Fermer</button>
                  </div>
                </div>
              </div>
            ) : null}

            <button type="button" className={`${s.homeBar} ${dark && !call ? s.homeBarDark : ""}`} onClick={home} aria-label={screen === "lock" ? "Déverrouiller" : "Retour à l'accueil"} />
            <div className={s.glare} aria-hidden="true" />
          </div>
        </div>
      </div>
    </main>
  );
}
