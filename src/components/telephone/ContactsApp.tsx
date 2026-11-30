import { useState } from "react";
import { ChevronLeft, Mail, MessageCircle, Search, X } from "lucide-react";
import s from "./ClairePhone.module.css";

type Contact = { name: string; sort: string; subtitle: string; initials: string; message?: string; mail?: string };
const OWNER: Contact = { name: "Claire", sort: "Claire", subtitle: "Gérante · Atelier & Co", initials: "C" };
const CONTACTS: Contact[] = [
  { name: "Karim Benali", sort: "Benali", initials: "KB", subtitle: "Atelier & Co", message: "karim" },
  { name: "Julie Dubois", sort: "Dubois", initials: "JD", subtitle: "Atelier & Co", message: "julie" },
  { name: "Maman", sort: "Maman", initials: "M", subtitle: "Famille", message: "maman" },
  { name: "Léa Martin", sort: "Martin", initials: "LM", subtitle: "Atelier & Co", mail: "lea" },
  { name: "Médecine du travail", sort: "Médecine", initials: "MT", subtitle: "Service de prévention et de santé au travail", mail: "spst" },
  { name: "Sophie Morel", sort: "Morel", initials: "SM", subtitle: "Cabinet Morel · Comptabilité", message: "sophie", mail: "morel" },
  { name: "Mutuelle", sort: "Mutuelle", initials: "MU", subtitle: "Complémentaire santé de l’atelier", mail: "mutuelle" },
  { name: "Hugo Petit", sort: "Petit", initials: "HP", subtitle: "Atelier & Co", message: "hugo" },
  { name: "Thomas", sort: "Thomas", initials: "T", subtitle: "Atelier & Co", message: "thomas" },
];

const fold = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function ContactsApp({ selected, onSelect, onOpen, onHome }: {
  selected: string | null;
  onSelect: (name: string | null) => void;
  onOpen: (target: { app: "messages" | "mail"; id: string }) => void;
  onHome: () => void;
}) {
  const [query, setQuery] = useState("");
  const contact = selected === OWNER.name ? OWNER : CONTACTS.find(item => item.name === selected);
  const filtered = CONTACTS.filter(item => fold(item.name + " " + item.subtitle).includes(fold(query.trim())));
  const letters = Array.from(new Set(filtered.map(item => item.sort[0])));
  if (contact) return (
    <div className={`${s.app} ${s.contactDetail}`}>
      <nav className={s.nav}><button className={s.back} onClick={() => onSelect(null)}><ChevronLeft />Contacts</button></nav>
      <div className={s.contactHero}>
        <span className={s.contactAvatar}>{contact.initials}</span>
        <h2>{contact.name}</h2><p>{contact.subtitle}</p>
      </div>
      <div className={s.contactActions}>
        {contact.message && <button onClick={() => onOpen({ app: "messages", id: contact.message! })}><MessageCircle size={22} />Message</button>}
        {contact.mail && <button onClick={() => onOpen({ app: "mail", id: contact.mail! })}><Mail size={22} />Mail</button>}
      </div>
    </div>
  );
  return (
    <div className={s.app}>
      <nav className={s.nav}><button className={s.back} onClick={onHome}><ChevronLeft />Accueil</button></nav>
      <h2 className={s.largeTitle}>Contacts</h2>
      <div className={s.contactSearch}><Search size={16} /><input type="search" aria-label="Rechercher un contact" placeholder="Rechercher" value={query} onChange={e => setQuery(e.target.value)} />
        {query && <button aria-label="Effacer la recherche" onClick={() => setQuery("")}><X size={15} /></button>}
      </div>
      <div className={s.directory}>
        <div className={s.contactList}>
          {!query && <button className={s.ownerCard} onClick={() => onSelect(OWNER.name)}>
            <span className={s.ownerInitial}>C</span><span><strong>Claire</strong><small>Ma fiche</small></span>
          </button>}
          {letters.map(letter => (
            <section key={letter} id={`contacts-${letter}`}>
              <h3>{letter}</h3>
              {filtered.filter(item => item.sort[0] === letter).map(item => (
                <button key={item.name} onClick={() => onSelect(item.name)}>{item.name}</button>
              ))}
            </section>
          ))}
          {!filtered.length && <p className={s.listFoot}>Aucun contact trouvé</p>}
        </div>
        <nav className={s.contactIndex} aria-label="Index alphabétique">
          {letters.map(letter => <button key={letter} aria-label={`Lettre ${letter}`} onClick={() => document.getElementById(`contacts-${letter}`)?.scrollIntoView({ block: "start" })}>{letter}</button>)}
        </nav>
      </div>
    </div>
  );
}
