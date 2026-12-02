"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import {
  ArrowUpRight, BatteryCharging, Camera, Check, ChevronLeft, ChevronRight, FileText, Flashlight, Lock, Mic, Paperclip, Phone, PhoneMissed, PhoneOff,
  Search, SlidersHorizontal, SquarePen, Sun, Voicemail,
} from "lucide-react";
import { Logomark } from "@/components/Brand";
import { CANONICAL_SITE_URL } from "@/lib/appUrl";
import { buildStory, type Bubble, type CaseId, type LiveEvent, type Mail as MailItem, type Story } from "./story";
import { ContactsApp } from "./ContactsApp";
import { PhoneGlyph, tileBackground, type Glyph } from "./PhoneGlyph";
import s from "./ClairePhone.module.css";

// « Le téléphone de Claire » : une gérante de TPE a perdu son téléphone, le visiteur
// le fouille. Chaque application montre un morceau du désordre RH de sa semaine, et le
// téléphone vit pendant la visite (messages, appel manqué puis message vocal, batterie
// faible). L'application RH Pilot montre les mêmes situations réglées ; la fin dit que
// Claire n'existe pas. Le fond d'écran et les documents appartiennent à son histoire.

type AppId = "messages" | "mail" | "notes" | "calendar" | "phone" | "photos" | "rhpilot" | "clock" | "files" | "reminders" | "browser" | "settings" | "contacts";
type Screen = "lock" | "home" | "app";
type Target = { app: AppId; id?: string | null };
type Banner = { key: number; app: "messages" | "mail" | "phone" | "rhpilot"; title: string; text: string; target: Target };
type Call = { caller: string; lines: string[]; voicemail: string; phase: "ringing" | "active"; seconds: number };
type Badges = { messages: number; mail: number; phone: number };
type VoicemailItem = { from: string; duration: string; text: string; fresh: boolean; when: string };
type Recent = { who: string; detail: string; time: string; missed: boolean };

type Shortcut = Target & { label: string; glyph: Glyph; badge?: keyof Badges };
const GRID: Shortcut[] = [
  { app: "calendar", glyph: "calendar", label: "Calendrier" }, { app: "photos", glyph: "photos", label: "Photos" },
  { app: "clock", glyph: "clock", label: "Horloge" }, { app: "reminders", glyph: "reminders", label: "Rappels" },
  { app: "notes", glyph: "notes", label: "Notes" }, { app: "files", glyph: "files", label: "Fichiers" },
  { app: "settings", glyph: "settings", label: "Réglages" }, { app: "contacts", glyph: "contacts", label: "Contacts" }, { app: "rhpilot", glyph: "rhpilot", label: "RH Pilot" },
];
const ATELIER: Shortcut[] = [
  { app: "notes", id: "planning", glyph: "notes", label: "Planning" },
  { app: "photos", id: "/telephone/galerie/photo-contrat.jpg", glyph: "files", label: "Contrat" },
  { app: "messages", id: "thomas", glyph: "messages", label: "Atelier" },
  { app: "mail", id: "morel", glyph: "mail", label: "Paie" },
];
const DOCK: Shortcut[] = [
  { app: "phone", glyph: "phone", label: "Téléphone", badge: "phone" }, { app: "browser", glyph: "browser", label: "Safari" },
  { app: "messages", glyph: "messages", label: "Messages", badge: "messages" }, { app: "mail", glyph: "mail", label: "Mail", badge: "mail" },
];
type IconDate = { weekday: string; day: string; time: string };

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

function AppIcon({ shortcut, onOpen, badges, date, dock, installProgress }: {
  shortcut: Shortcut; onOpen: (event: MouseEvent<HTMLElement>, target: Target) => void; badges: Badges; date: IconDate; dock?: boolean; installProgress?: number;
}) {
  const installing = installProgress !== undefined && installProgress < 1;
  const count = shortcut.badge ? badges[shortcut.badge] : 0;
  return (
    <button type="button" className={s.appIcon} disabled={installing} onClick={(event) => onOpen(event, shortcut)}
      aria-label={installing ? "Installation de RH Pilot en cours" : count ? `${shortcut.label}, ${count} non lus` : shortcut.label}>
      <span className={s.iconTile}>
        <span className={s.tileArt} style={{ background: tileBackground(shortcut.glyph) }}><PhoneGlyph glyph={shortcut.glyph} {...date} /></span>
        {installing && <span className={s.installMask} aria-hidden="true"><i style={{ background: `conic-gradient(white ${installProgress! * 360}deg, transparent 0deg)` }} /></span>}
        {count ? <span className={s.badge} key={count}>{count}</span> : null}
      </span>
      {!dock && <span className={s.iconLabel}>{installing ? "Installation…" : shortcut.label}</span>}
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

const CASE_TITLES: Record<CaseId, string> = {
  julie: "Les congés de Julie",
  karim: "La période d’essai de Karim",
  lea: "L’arrivée de Léa",
  hugo: "La visite médicale d’Hugo",
  paie: "Les variables de paie",
};
function LiveBanner({ banner, date, onDismiss, onOpen }: {
  banner: Banner; date: IconDate; onDismiss: () => void; onOpen: () => void;
}) {
  const start = useRef<{ id: number; x: number; y: number } | null>(null);
  return (
    <button type="button" className={s.banner} onClick={onOpen}
      onKeyDown={e => { if (e.key === "Escape") { e.stopPropagation(); onDismiss(); } }}
      onPointerDown={e => {
        if (!e.isPrimary || e.button !== 0) return;
        start.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={e => {
        if (start.current?.id !== e.pointerId) return;
        e.currentTarget.style.translate = `0 ${Math.min(0, e.clientY - start.current.y)}px`;
      }}
      onPointerCancel={e => { start.current = null; e.currentTarget.style.translate = ""; }}
      onPointerUp={e => {
        const origin = start.current;
        if (origin?.id !== e.pointerId) return;
        start.current = null;
        e.currentTarget.style.translate = "";
        const lift = origin.y - e.clientY;
        if (lift > 24 && lift > Math.abs(e.clientX - origin.x)) { e.preventDefault(); onDismiss(); }
      }}>
      <span className={s.notifIcon} style={{ background: tileBackground(banner.app) }}><PhoneGlyph glyph={banner.app} {...date} /></span>
      <span className={s.notifBody}>
        <span className={s.notifTop}><strong>{banner.title}</strong><span>maintenant</span></span>
        <span className={s.notifText}>{banner.text}</span>
      </span>
    </button>
  );
}

function campaignUrl(destination: "demo" | "signup", source: string) {
  const params = new URLSearchParams({ utm_source: "telephone_de_claire", utm_medium: "referral", utm_campaign: "atelier", utm_content: source });
  return destination === "demo" ? `${CANONICAL_SITE_URL}/services?${params}#demo` : `${CANONICAL_SITE_URL}/sign-up?${params}`;
}

// ---------------------------------------------------------------- Messages
function MessagesApp({ story, extras, order, openId, setOpenId, onHome, unread }: { story: Story; extras: Record<string, Bubble[]>; order: string[]; openId: string | null; setOpenId: (id: string | null) => void; onHome: () => void; unread: Record<string, number> }) {
  const conversations = useMemo(() => {
    const rank = (id: string) => order.indexOf(id);
    return [...story.conversations]
      .map((item) => {
        const added = extras[item.id];
        return added?.length ? { ...item, preview: added[added.length - 1].text, time: "maintenant" } : item;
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
          <button type="button" className={s.back} aria-label="Retour aux messages" onClick={() => setOpenId(null)}><ChevronLeft size={26} strokeWidth={2.4} /><span className={s.backCount}>{Object.values(unread).reduce((total, count) => total + count, 0)}</span></button>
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
              <span className={s.unreadDot} data-on={unread[item.id] || undefined} />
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
function PilotApp({ story, selected, done, onComplete, onOverview, onSelect }: {
  story: Story; selected: string | null; done: Record<string, boolean>; onComplete: (id: string) => void; onOverview: () => void; onSelect: (id: CaseId) => void;
}) {
  const dossier = story.pilot.find(item => item.id === selected);
  const items = dossier ? [dossier] : story.pilot;
  return (
    <div className={`${s.app} ${s.pilotApp}`}>
      <div className={s.pilotHead}>
        <Logomark size={28} />
        <span>RH Pilot · Atelier & Co</span>
      </div>
      <div className={s.pilotScroll}>
        <p className={s.pilotDate}>{capitalize(story.dateLabel)}</p>
        <h2 className={s.pilotHello}>{dossier ? CASE_TITLES[dossier.id] : "Bonjour Claire"}<span>.</span></h2>
        {!dossier && <p className={s.pilotLead}>Les cinq dossiers de l’atelier cette semaine.</p>}
        <ul className={s.pilotList}>
          {items.map((item) => (
            <li key={item.id} className={s.pilotCard}>
              {dossier ? <p className={s.pilotKind}>{item.kind}</p> : <button className={s.dossierLink} onClick={() => onSelect(item.id)}>{item.kind}<ChevronRight size={16}/></button>}
              <p className={s.pilotWho}><strong>{item.who}</strong><span>{item.when}</span></p>
              <p className={s.pilotDetail}>{item.detail}</p>
              {item.action ? (
                done[item.id]
                  ? <p className={s.pilotDone}><Check size={15} strokeWidth={3} />{item.action.done}</p>
                  : <button type="button" className={s.pilotButton} onClick={() => onComplete(item.id)}>{item.action.label}</button>
              ) : null}
            </li>
          ))}
        </ul>
        {dossier ? (
          <div className={s.caseNext}>
            <a className={s.tryDemo} href={campaignUrl("demo", dossier.id)}>Essayer RH Pilot sans compte <ArrowUpRight size={17} aria-hidden="true" /></a>
            {done[dossier.id] && <a className={s.signupLink} href={campaignUrl("signup", dossier.id)}>Créer mon espace RH Pilot</a>}
            <button type="button" onClick={onOverview}>Voir les cinq dossiers de Claire</button>
          </div>
        ) : (<>
          <p className={s.pilotSum}>Tout ce que vous venez de lire dans ce téléphone, au même endroit.</p>
          <div className={s.reveal}>
            <p className={s.revealTitle}>Claire n&apos;existe pas.<br />Son lundi matin, si.</p>
            <p className={s.revealText}>RH Pilot suit les congés, les périodes d&apos;essai, les arrivées, les visites médicales et la paie des TPE et PME. Les dates et les rappels suivent tout seuls.</p>
            {/* Adresses complètes : la page est aussi servie sur le domaine de la campagne. */}
            <a href={campaignUrl("demo", "bilan")} className={s.revealPrimary}>Essayer sans compte</a>
            <a href={campaignUrl("signup", "bilan")} className={s.revealSecondary}>Créer mon espace gratuit</a>
          </div>
        </>)}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Appel entrant
function IncomingCall({ call, onDecline, onAccept }: { call: Call; onDecline: () => void; onAccept: () => void }) {
  const active = call.phase === "active";
  const audio = useRef<HTMLAudioElement>(null);
  const closed = useRef(false);
  const accepted = useRef(false);
  const [transcript, setTranscript] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const player = audio.current;
    closed.current = false;
    return () => {
      closed.current = true;
      player?.pause();
    };
  }, []);

  const play = () => {
    const player = audio.current;
    if (!player || closed.current) return;
    setUnavailable(false);
    // Appelé directement depuis le clic : conserve l'autorisation audio sur iOS.
    void player.play().then(() => {
      if (closed.current) player.pause();
    }).catch(() => {
      if (!closed.current) { setUnavailable(true); setTranscript(true); }
    });
  };
  const hangUp = () => {
    if (closed.current) return;
    closed.current = true;
    audio.current?.pause();
    onDecline();
  };
  const accept = () => {
    if (accepted.current || closed.current) return;
    accepted.current = true;
    onAccept();
    play();
  };

  return (
    <div className={s.callScreen} role="dialog" aria-modal="true" aria-label={`Appel de ${call.caller}`}>
      <audio ref={audio} src="/telephone/audio/sophie-cabinet-v1.mp3" preload="auto"
        onEnded={hangUp}
        onError={() => { if (!closed.current) { setUnavailable(true); setTranscript(true); } }} />
      <div className={s.callTop}>
        <p className={s.callState}>{active ? `${String(Math.floor(call.seconds / 60)).padStart(2, "0")}:${String(call.seconds % 60).padStart(2, "0")}` : "Appel mobile…"}</p>
        <p className={s.callName}>{call.caller}</p>
      </div>
      {active ? (
        <div className={s.callDetails}>
          {unavailable && <p className={s.callAudioNotice} role="status">Le son n’a pas pu démarrer. Vous pouvez lire la transcription ou <button type="button" onClick={play}>réessayer</button>.</p>}
          <button type="button" className={s.callTranscriptToggle} aria-expanded={transcript} aria-controls="call-transcript" onClick={() => setTranscript(value => !value)}>
            {transcript ? "Masquer la transcription" : "Transcription"}
          </button>
          {transcript && <div id="call-transcript" className={s.callTranscript} tabIndex={0} role="region" aria-label="Transcription de l’appel">
            {call.lines.map((line, index) => <p key={index}>{line}</p>)}
          </div>}
        </div>
      ) : null}
      <div className={s.callActions}>
        {active ? (
          <button type="button" className={s.callButton} onClick={hangUp}><span className={s.decline}><PhoneOff size={30} /></span>Raccrocher</button>
        ) : (
          <>
            <button type="button" className={s.callButton} onClick={hangUp}><span className={s.decline}><PhoneOff size={30} /></span>Refuser</button>
            <button type="button" className={s.callButton} onClick={accept}><span className={s.accept}><Phone size={30} fill="currentColor" /></span>Accepter</button>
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
  const [done, setDone] = useState<Record<string, boolean>>({});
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
  const [phoneBadge, setPhoneBadge] = useState(3);
  const [unread, setUnread] = useState<Record<string, number>>(() =>
    Object.fromEntries(story.conversations.map(item => [item.id, Number(item.unread)])));
  const [installSeconds, setInstallSeconds] = useState(0);
  const installNotified = useRef(false);
  const installed = installSeconds >= 45;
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

  const badges: Badges = {
    phone: phoneBadge, messages: Object.values(unread).reduce((a, b) => a + b, 0),
    mail: mails.filter(item => item.unread).length,
  };

  const screenRef = useRef<HTMLDivElement>(null);
  const swipeStart = useRef<{ id: number; y: number } | null>(null);
  const pager = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [controls, setControls] = useState(false);
  const [brightness, setBrightness] = useState(100);
  const [torch, setTorch] = useState(false);
  const navigating = useRef(false);
  const lastTrigger = useRef<HTMLElement | null>(null);
  const ignoreClickUntil = useRef(0);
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
    if (navigating.current) return;
    navigating.current = true;
    setLeaving("lock");
    later(320, () => { navigating.current = false; setLeaving(null); setScreen(then ? "app" : "home"); then?.(); });
  }, [later]);

  const openTarget = useCallback((target: Target) => {
    if (navigating.current || (target.app === "rhpilot" && !installed)) return;
    const go = () => { lastTrigger.current = null; setApp(target.app); setOpenId(target.id ?? null); setOrigin("50% 12%"); setScreen("app"); };
    if (screen === "lock") unlock(go); else go();
  }, [screen, unlock, installed]);

  const open = useCallback((event: MouseEvent<HTMLElement>, target: Target) => {
    if (navigating.current || (target.app === "rhpilot" && !installed)) return;
    lastTrigger.current = event.currentTarget;
    const rect = (event.currentTarget.firstElementChild?.classList.contains(s.iconTile) ? event.currentTarget.firstElementChild : event.currentTarget).getBoundingClientRect();
    const box = screenRef.current?.getBoundingClientRect();
    if (box) setOrigin(`${100 * (rect.left + rect.width / 2 - box.left) / box.width}% ${100 * (rect.top + rect.height / 2 - box.top) / box.height}%`);
    setApp(target.app);
    setOpenId(target.id ?? null);
    setScreen("app");
  }, [installed]);

  const home = useCallback(() => {
    if (navigating.current || call || batteryAlert) return;
    if (controls) { setControls(false); return; }
    if (screen === "lock") { unlock(); return; }
    if (screen !== "app") return;
    navigating.current = true;
    setLeaving("app");
    later(260, () => {
      navigating.current = false; setLeaving(null); setScreen("home"); setApp(null); setOpenId(null);
      requestAnimationFrame(() => lastTrigger.current?.focus({ preventScroll: true }));
    });
  }, [screen, unlock, controls, call, batteryAlert, later]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") home(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [home]);

  const goToPage = (index: number) => {
    const pages = pager.current;
    if (pages) pages.scrollTo({ left: index * pages.clientWidth, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  };

  const showBanner = useCallback((next: Omit<Banner, "key">) => {
    const key = Date.now();
    setBanner({ ...next, key });
    buzz(120);
    later(5200, () => setBanner((current) => (current?.key === key ? null : current)));
  }, [later]);

  // L'installation avance pendant la visite, même si le scénario attend la fin d'un appel.
  useEffect(() => {
    if (installed) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setInstallSeconds(seconds => Math.min(45, seconds + 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [installed]);

  useEffect(() => {
    if (!installed || installNotified.current || call || batteryAlert || controls || banner) return;
    installNotified.current = true;
    if (app !== "rhpilot") showBanner({ app: "rhpilot", title: "RH Pilot", text: "L’installation de RH Pilot est terminée.", target: { app: "rhpilot" } });
  }, [installed, call, batteryAlert, controls, banner, app, showBanner]);

  const reading = screen === "app" && !call && !controls && !batteryAlert;
  const unreadHere = openId ? unread[openId] : 0;
  useEffect(() => {
    if (!reading || !openId) return;
    if (app === "messages" && unreadHere) setUnread(current => ({ ...current, [openId]: 0 }));
    if (app === "mail" && mails.some(item => item.id === openId && item.unread)) {
      setMails(current => current.map(item => item.id === openId ? { ...item, unread: false } : item));
    }
  }, [reading, app, openId, unreadHere, mails]);

  // Appel manqué : message vocal. Après décrochage : le mail annoncé par Sophie.
  const endCall = useCallback((current: Call, answered: boolean) => {
    setCall(null);
    buzz(0);
    if (!answered) {
      setPhoneBadge(count => count + 1);
      setRecents((list) => [{ who: current.caller, detail: "Appel manqué", time: "maintenant", missed: true }, ...list]);
      later(700, () => showBanner({ app: "phone", title: "Appel manqué", text: current.caller, target: { app: "phone" } }));
    } else {
      setRecents((list) => [{ who: current.caller, detail: `Entrant · ${Math.floor(current.seconds / 60)}:${String(current.seconds % 60).padStart(2, "0")}`, time: "maintenant", missed: false }, ...list]);
    }
    if (answered) {
      later(2500, () => {
        const mail: MailItem = {
          id: "cabinet-apres-appel", from: "Sophie — Cabinet Morel",
          subject: "Suite à mon appel — éléments de paie",
          preview: "Claire, je vous confirme qu’il me faudrait les éléments avant jeudi.",
          time: "maintenant", unread: true,
          body: ["Bonjour Claire,", "Je vous confirme qu’il me faudrait les heures supplémentaires et les absences avant jeudi pour préparer les bulletins.", "Pouvez-vous aussi me confirmer la date d’arrivée de la nouvelle salariée ?", "Merci, bonne journée !", "Sophie — Cabinet Morel"],
        };
        setMails(list => [mail, ...list.filter(item => item.id !== mail.id)]);
        showBanner({ app: "mail", title: mail.from, text: mail.subject, target: { app: "mail", id: mail.id } });
      });
      return;
    }
    later(7000, () => {
      setVoicemails((list) => [{ from: current.caller, duration: "0:38", when: "À l'instant", fresh: true, text: current.voicemail }, ...list.map((item) => ({ ...item, fresh: false }))]);
      setPhoneBadge(count => count + 1);
      showBanner({ app: "phone", title: "Messagerie", text: `${current.caller} a laissé un message (0:38)`, target: { app: "phone" } });
    });
  }, [later, showBanner]);

  const fire = useCallback((event: LiveEvent, visibleThread: string | null) => {
    if (event.kind === "message") {
      setExtras((current) => ({ ...current, [event.conversation]: [...(current[event.conversation] ?? []), { from: "them", text: event.text }] }));
      setOrder((current) => [...current.filter((id) => id !== event.conversation), event.conversation]);
      if (visibleThread === event.conversation) return;
      setUnread(current => ({ ...current, [event.conversation]: (current[event.conversation] ?? 0) + 1 }));
      showBanner({ app: "messages", title: event.title, text: event.text, target: { app: "messages", id: event.conversation } });
    } else if (event.kind === "mail") {
      setMails((current) => [event.mail, ...current]);
      showBanner({ app: "mail", title: event.mail.from, text: event.mail.subject, target: { app: "mail", id: event.mail.id } });
    } else if (event.kind === "call") {
      setBanner(null);
      setCall({ caller: event.caller, lines: event.lines, voicemail: event.voicemail, phase: "ringing", seconds: 0 });
      buzz([500, 300, 500, 300, 500, 300, 500]);
    } else {
      setBattery((value) => ({ ...value, level: 3 }));
      setBatteryAlert(true);
      buzz(200);
    }
  }, [showBanner]);

  // Horloge de la visite : elle avance quand rien n'occupe l'écran, et s'arrête dans
  // l'application RH Pilot, où tout est calme.
  const state = useRef({ app, openId, screen, call, batteryAlert, controls, done });
  useEffect(() => { state.current = { app, openId, screen, call, batteryAlert, controls, done }; }, [app, openId, screen, call, batteryAlert, controls, done]);
  useEffect(() => {
    let elapsed = 0;
    let next = 0;
    const timer = window.setInterval(() => {
      const current = state.current;
      if (current.controls || current.call || current.batteryAlert || (current.screen === "app" && current.app === "rhpilot")) return;
      elapsed += 1;
      if (next < story.events.length && story.events[next].at <= elapsed) {
        const event = story.events[next++];
        if (event.kind === "message" && event.conversation === "julie" && current.done.julie) return;
        if (event.kind === "mail" && event.mail.id === "spst-2" && current.done.hugo) return;
        fire(event, current.screen === "app" && current.app === "messages" ? current.openId : null);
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
        return { ...current, seconds };
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeCall]);
  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    if (window.innerWidth <= 520 || matchMedia("(prefers-reduced-motion: reduce)").matches || event.pointerType !== "mouse") return;
    setTilt({ x: event.clientX / window.innerWidth - 0.5, y: event.clientY / window.innerHeight - 0.5 });
  };

  const date = { weekday: story.weekdayLabel, day: story.dayNumber, time };
  const systemTile = (glyph: Glyph) => <span className={s.notifIcon} style={{ background: tileBackground(glyph) }}><PhoneGlyph glyph={glyph} {...date} /></span>;
  const lightStatus = app === "clock" || (app === "photos" && !!openId);
  const lockPointerUp = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerId !== swipeStart.current?.id) return;
    const distance = (swipeStart.current.y - event.clientY) / scale;
    swipeStart.current = null;
    if (distance > 42) { ignoreClickUntil.current = performance.now() + 400; unlock(); }
    else event.currentTarget.style.removeProperty("--lift");
  };
  const dark = screen === "app";
  const deviceStyle = { zoom: scale, transform: `rotateY(${tilt.x * 9}deg) rotateX(${-tilt.y * 7}deg)`, "--gx": `${50 + tilt.x * 90}%`, "--gy": `${30 + tilt.y * 70}%` } as CSSProperties;

  return (
    <main className={s.page} onPointerMove={onPointerMove} onPointerLeave={() => setTilt({ x: 0, y: 0 })}>
      <div className={s.stage}>
        <div className={s.device} style={deviceStyle}>
          <div className={s.screen} ref={screenRef} data-screen={screen} data-torch={torch || undefined}>
            <div className={s.wallpaper} aria-hidden="true" />
            <StatusBar time={time} dark={dark && !lightStatus && !call && !controls} battery={battery} />
            <div className={s.island} data-call={call?.phase} aria-hidden="true">{call && <><Phone size={13} fill="currentColor" /><span>{call.phase === "ringing" ? "Appel entrant" : `0:${String(call.seconds).padStart(2, "0")}`}</span><i>▂▅▃▆</i></>}</div>
            {!call && !batteryAlert && !controls && <button type="button" className={s.controlTrigger} aria-label="Centre de contrôle"
              onClick={() => setControls(true)} onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
              onPointerUp={(e) => { if (e.clientY > e.currentTarget.getBoundingClientRect().bottom + 20) setControls(true); }} />}

            {screen === "lock" ? (
              <section
                className={`${s.lock} ${leaving === "lock" ? s.lockLeaving : ""}`}
                data-expanded={expanded || undefined}
                onPointerDown={(e) => {
                  if (!e.isPrimary || leaving || (expanded && (e.target as Element).closest(`.${s.notifs}`))) return;
                  swipeStart.current = { id: e.pointerId, y: e.clientY };
                }}
                onPointerMove={(e) => {
                  if (swipeStart.current?.id !== e.pointerId || leaving) return;
                  const lift = Math.max(0, (swipeStart.current.y - e.clientY) / scale);
                  if (lift > 8) { e.currentTarget.setPointerCapture(e.pointerId); e.currentTarget.style.setProperty("--lift", `${lift}px`); }
                }}
                onPointerUp={lockPointerUp}
                onPointerCancel={(e) => { swipeStart.current = null; e.currentTarget.style.removeProperty("--lift"); }}
                onClickCapture={(e) => { if (performance.now() < ignoreClickUntil.current) e.stopPropagation(); }}
                ref={(el) => { if (el) el.inert = controls || !!call || batteryAlert; }}
                aria-label="Écran verrouillé"
              >
                <Lock size={16} className={s.padlock} />
                <p className={s.lockDate}>{capitalize(story.dateLabel)}</p>
                <p className={s.lockTime} suppressHydrationWarning>{time}</p>
                <div className={s.dogDepth} aria-hidden="true" />
                <div className={s.notifs}>
                  {story.notifications.slice(0, expanded ? undefined : 3).map((notification, index) => (
                    <button
                      key={index}
                      type="button"
                      className={`${s.notif} ${index === 2 && !expanded ? s.stack : ""}`}
                      style={{ animationDelay: expanded ? "0s" : `${0.12 + index * 0.18}s` }}
                      onClick={() => openTarget({ app: notification.target.app, id: notification.target.id })}
                    >
                      {systemTile(notification.app)}
                      <span className={s.notifBody}>
                        <span className={s.notifTop}><strong>{notification.title}</strong><span>{notification.time}</span></span>
                        <span className={s.notifText}>{notification.text}</span>
                      </span>
                    </button>
                  ))}
                  <button type="button" className={s.more} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? "Afficher moins" : `Afficher les ${story.notifications.length} notifications`}</button>
                </div>
                <div className={s.lockActions}>
                  <button type="button" className={s.lockButton} aria-label="Lampe torche" aria-pressed={torch} onClick={() => setTorch(!torch)}><Flashlight size={20} /></button>
                  <button type="button" className={s.lockButton} aria-label="Voir les photos de Claire" onClick={() => openTarget({ app: "photos" })}><Camera size={20} /></button>
                </div>
                <button type="button" className={s.swipeHint} onClick={() => unlock()}>Balayez vers le haut pour ouvrir</button>
              </section>
            ) : null}

            {screen !== "lock" || leaving === "lock" ? (
              <section className={s.home} aria-label="Écran d'accueil" aria-hidden={screen !== "home" || controls} ref={(el) => { if (el) el.inert = screen !== "home" || controls || !!call || batteryAlert; }}>
                <div ref={pager} className={s.pager} onScroll={(e) => setPage(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
                <div className={s.homePage}>
                <div className={s.grid}>{GRID.map((shortcut) => <AppIcon key={shortcut.label} shortcut={shortcut} onOpen={open} badges={badges} date={date} installProgress={shortcut.app === "rhpilot" ? installSeconds / 45 : undefined} />)}</div>
                </div>
                <div className={s.homePage}>
                <button type="button" className={s.widget} onClick={(event) => open(event, {app: "calendar"})} aria-label="Widget Calendrier">
                  <span className={s.widgetDay}><span>{story.weekdayLabel}</span><strong>{story.dayNumber}</strong><em>6 événements</em></span>
                  <span className={s.widgetEvents}>
                    <span style={{ "--tone": "#e8432e" } as CSSProperties}><b>09:00</b>Visite médicale Hugo ??</span>
                    <span style={{ "--tone": "#e8432e" } as CSSProperties}><b>11:30</b>Point Karim ?? fin d&apos;essai</span>
                    <span style={{ "--tone": "#f59e0b" } as CSSProperties}><b>14:00</b>Préparer l&apos;arrivée de Léa</span>
                  </span>
                </button>
                <p className={s.widgetLabel}>Calendrier</p>
                  <div className={s.grid}>{ATELIER.map((shortcut) => <AppIcon key={shortcut.label} shortcut={shortcut} onOpen={open} badges={badges} date={date} />)}</div>
                </div>
                </div>
                <div className={s.pageDots}>{[0, 1].map((index) => <button key={index} type="button" aria-label={`Page ${index + 1}`} aria-current={page === index ? "page" : undefined} onClick={() => goToPage(index)}><i data-on={page === index || undefined} /></button>)}</div>
                <div className={s.dock}>{DOCK.map((shortcut) => <AppIcon key={shortcut.label} shortcut={shortcut} onOpen={open} badges={badges} date={date} dock />)}</div>
              </section>
            ) : null}

            {screen === "app" && app ? (
              <section ref={(el) => { if (el) el.inert = controls || !!call || batteryAlert; }} className={`${s.appLayer} ${leaving === "app" ? s.appLeaving : ""}`} style={{ transformOrigin: origin }}>
                {app === "clock" && <div className={`${s.app} ${s.clockApp}`}><NavBar back="Accueil" onBack={home}/><h2 className={s.largeTitle}>Horloges</h2><div className={s.clockCity}><span>Paris</span><strong>{time}</strong></div></div>}
                {app === "files" && <div className={s.app}><NavBar back="Accueil" onBack={home}/><h2 className={s.largeTitle}>Fichiers récents</h2>{[
                  ["Tableau des congés", "capture-tableur"], ["Contrat de travail", "photo-contrat"], ["Planning de l’atelier", "photo-planning"],
                ].map(([label, file]) => <button key={file} className={s.utilityRow} onClick={() => openTarget({app: "photos", id: `/telephone/galerie/${file}.jpg`})}><FileText size={23}/>{label}</button>)}</div>}
                {app === "reminders" && <div className={s.app}><NavBar back="Accueil" onBack={home}/><h2 className={s.largeTitle}>Rappels</h2>{story.notes.find(n => n.id === "rh")?.lines.filter(line => !line.heading && !line.done).map(line => <p key={line.text} className={s.reminderRow}>{line.text}</p>)}</div>}
                {app === "contacts" && <ContactsApp selected={openId} onSelect={setOpenId} onOpen={openTarget} onHome={home} />}
                {app === "browser" && <div className={`${s.app} ${s.browserApp}`}><NavBar back="Accueil" onBack={home}/><h2 className={s.largeTitle}>Liste de lecture</h2><button className={s.utilityRow} onClick={() => openTarget({ app: "photos", id: "/telephone/galerie/capture-article.jpg" })}>Article enregistré par Claire <ChevronRight size={16}/></button><div className={s.addressBar}><Lock size={13}/> Safari</div></div>}
                {app === "settings" && <div className={s.app}><NavBar back="Accueil" onBack={home}/><h2 className={s.largeTitle}>Réglages</h2><button className={s.utilityRow} onClick={() => setControls(true)}><SlidersHorizontal size={22}/>Centre de contrôle</button><button className={s.utilityRow} aria-pressed={battery.saver} onClick={() => setBattery(v => ({...v, saver: !v.saver}))}><BatteryCharging size={22}/>Économie d’énergie <span>{battery.saver ? "Activée" : "Désactivée"}</span></button></div>}
                {app === "messages" ? <MessagesApp unread={unread} story={story} extras={extras} order={order} openId={openId} setOpenId={setOpenId} onHome={home} /> : null}
                {app === "mail" ? <MailApp mails={mails} openId={openId} setOpenId={setOpenId} onHome={home} unread={badges.mail} /> : null}
                {app === "notes" ? <NotesApp story={story} openId={openId} setOpenId={setOpenId} onHome={home} /> : null}
                {app === "calendar" ? <CalendarApp story={story} onHome={home} /> : null}
                {app === "phone" ? <PhoneApp recents={recents} voicemails={voicemails} onHome={home} /> : null}
                {app === "photos" ? <PhotosApp story={story} openId={openId} setOpenId={setOpenId} onHome={home} /> : null}
                {app === "rhpilot" ? <PilotApp story={story} selected={openId} onSelect={setOpenId} done={done} onOverview={() => setOpenId(null)}
                  onComplete={(id) => setDone(current => ({ ...current, [id]: true }))} /> : null}
              </section>
            ) : null}

            {banner && !call && !controls && !batteryAlert ? (
              <LiveBanner key={banner.key} banner={banner} date={date} onDismiss={() => setBanner(null)}
                onOpen={() => { setBanner(null); openTarget(banner.target); }} />
            ) : null}

            {controls && <section role="dialog" aria-modal="true" aria-label="Centre de contrôle" className={s.controls}>
              <h2>Centre de contrôle</h2>
              <label className={s.brightness}><Sun size={25}/>Luminosité<input type="range" min="35" max="100" value={brightness} onChange={(e) => setBrightness(Number(e.target.value))}/></label>
              <div className={s.controlTiles}>
                <button aria-pressed={battery.saver} onClick={() => setBattery(v => ({...v, saver: !v.saver}))}><BatteryCharging/>Économie d’énergie</button>
                <button aria-pressed={torch} onClick={() => setTorch(!torch)}><Flashlight/>Lampe torche</button>
              </div>
              <button className={s.dismissControls} onClick={() => setControls(false)}>Fermer</button>
            </section>}
            {call ? (
              <IncomingCall
                call={call}
                onDecline={() => endCall(call, call.phase === "active")}
                onAccept={() => { buzz(0); setCall({ ...call, phase: "active", seconds: 0 }); }}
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

            <div className={s.screenLight} style={{ opacity: (100 - brightness) / 110 }} aria-hidden="true"/>
            <button type="button" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); }}
              onPointerUp={(e) => { if (e.clientY < e.currentTarget.getBoundingClientRect().top - 25) home(); }}
              className={`${s.homeBar} ${dark && !lightStatus && !call && !controls ? s.homeBarDark : ""}`} onClick={home} aria-label={screen === "lock" ? "Déverrouiller" : "Retour à l'accueil"} />
            <div className={s.glare} aria-hidden="true" />
          </div>
        </div>
      </div>
    </main>
  );
}
