import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import {frameClass} from "../lib/rewards";
import type { Cosmetic } from "../pages/ProfilePage";
import type { Section } from "../App";
import type { SearchTarget } from "./SearchDialog";
import { version } from "../../package.json";
import { Icon, type IconName } from "./Icon";
import { presenceLabel, type OwnPresenceStatus } from "../lib/presence";
import UpdateCenter from "./UpdateCenter";
import "./CompanionHeader.css";

const titles: Record<Section, string> = {
  welcome:"Guide de bienvenue", beta:"Centre de bêta", season:"Saison 1", home: "Accueil", play: "Jouer maintenant", mates: "Trouver des joueurs",
  squads: "Squads", friends: "Amis", messages: "Messages", profile: "Mon profil",
  moderation: "Modération", shop: "Boutique", support: "Support", settings: "Paramètres",
};
const statuses: OwnPresenceStatus[] = ["online", "away", "dnd", "invisible"];
const links: { icon: IconName; label: string; to: SearchTarget }[] = [
  { icon: "palette", label: "Mes objets", to: { section: "profile", profileTab: "library" } },
  { icon: "shield", label: "Confidentialité", to: { section: "profile", profileTab: "privacy" } },
  { icon: "headphones", label: "Réglages audio", to: { section: "settings", setting: "audio" } },
];

type WindowActions = {
  drag: () => void;
  minimize: () => void;
  maximize: () => void;
  close: () => void;
};

export function WindowBar({ drag, minimize, maximize, close }: WindowActions) {
  return (
    <header className="hb-chrome" onMouseDown={event => {
      if (event.button === 0) drag();
    }} onDoubleClick={maximize}>
      <div className="hb-chrome-name">
        <img src="/hushback/ghost.svg" alt="" draggable={false} />
        <strong>HUSHBACK</strong>
        <span>Companion</span>
        <small>v{version}</small>
      </div>
      <div className="hb-chrome-buttons"
        onMouseDown={event => event.stopPropagation()} onDoubleClick={event => event.stopPropagation()}>
        <button type="button" onClick={minimize} aria-label="Réduire" title="Réduire"><Icon name="minus" size={15}/></button>
        <button type="button" onClick={maximize} aria-label="Agrandir ou restaurer" title="Agrandir ou restaurer"><Icon name="maximize" size={12}/></button>
        <button type="button" onClick={close} aria-label="Fermer" title="Fermer"><Icon name="close" size={15}/></button>
      </div>
    </header>
  );
}

type HeaderProps = {
  section: Section;
  publicProfile: boolean;
  navOpen: boolean;
  onNavigation: () => void;
  onSearch: () => void;
  onJump: (target: SearchTarget) => void;
  onLogin: () => void;
  loading: boolean;
  signedIn: boolean;
  name: string;
  photo?: string | null;
  light?: boolean;
  frame?: Cosmetic["style"];
  status: OwnPresenceStatus;
  customStatus: string;
  onStatus: (status: OwnPresenceStatus) => Promise<void>;
};

function Portrait({ name, photo, frame, status }: Pick<HeaderProps, "name" | "photo" | "frame" | "status">) {
  const [unavailable, setUnavailable] = useState("");
  const ornament = frame?.class ?? "";
  const known = !!frameClass(ornament);
  const classes = ["hb-user-face", (known || frame?.accent) && "hb-user-equipped", known && ornament];
  return (
    <span className={classes.filter(Boolean).join(" ")}
      style={frame?.accent ? { borderColor: frame.accent } : undefined} aria-hidden="true">
      {photo && unavailable !== photo
        ? <img src={photo} alt="" onError={() => setUnavailable(photo)} />
        : <span>{Array.from(name.trim())[0]?.toUpperCase() || "H"}</span>}
      <i className="hb-user-dot" data-presence={status}/>
    </span>
  );
}

function UserActions({ name, photo, frame, light, status, customStatus, onStatus, onJump }: Pick<HeaderProps,
  "name" | "photo" | "frame" | "status" | "light" | "customStatus" | "onStatus" | "onJump">) {
  const trigger = useRef<HTMLButtonElement>(null);
  const popover = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<OwnPresenceStatus | null>(null);
  const [failed, setFailed] = useState(false);
  const portrait = <Portrait name={name} photo={photo} frame={frame} status={status}/>;
  const label = presenceLabel(status);

  function hide() {
    const panel = popover.current;
    if (panel?.matches(":popover-open")) panel.hidePopover();
  }
  function jump(target: SearchTarget) {
    hide();
    onJump(target);
  }

  useEffect(() => {
    if (!open) return;
    const closeOnShortcut = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") hide();
    };
    const closeOnBlur = (e: FocusEvent) => {
      if (e.target instanceof Node && !popover.current?.contains(e.target) && !trigger.current?.contains(e.target)) hide();
    };
    window.addEventListener("keydown", closeOnShortcut);
    document.addEventListener("focusin", closeOnBlur);
    return () => {
      window.removeEventListener("keydown", closeOnShortcut);
      document.removeEventListener("focusin", closeOnBlur);
    };
  }, [open]);

  function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const items = Array.from(event.currentTarget.querySelectorAll("button"));
    const index = items.findIndex(item => item === document.activeElement);
    const step = event.key === "ArrowUp" ? -1 : 1;
    const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1
      : (index + step + items.length) % items.length;
    event.preventDefault();
    items[next]?.focus();
  }

  async function choose(next: OwnPresenceStatus) {
    if (pending) return;
    setFailed(false);
    if (next === status) { hide(); return; }
    setPending(next);
    try {
      await onStatus(next);
      hide();
    } catch {
      setFailed(true);
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="hb-user">
      <button type="button" className="hb-user-profile" title={"Mon profil · " + label}
        aria-label={"Mon profil, " + name + ", " + label} onClick={() => jump({ section: "profile" })}>
        {portrait}
        <span className="hb-user-name">
          <strong className={light?"lv-light":""}>{name}</strong>
          <small>{label}</small>
        </span>
      </button>
      <button type="button" className="hb-user-toggle" ref={trigger} popoverTarget="hb-user-panel"
        aria-label="Statut et raccourcis" aria-haspopup="dialog" aria-expanded={open}
        title="Statut et raccourcis"><Icon name="chevron-down" size={17}/></button>
      <div className="hb-user-panel" popover="auto" ref={popover} id="hb-user-panel" role="dialog" onKeyDown={moveFocus}
        aria-label="Statut et raccourcis" onToggle={event => {
          const visible = event.currentTarget.matches(":popover-open");
          setOpen(visible);
          if (visible) {
            setFailed(false);
            event.currentTarget.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
          }
        }}>
        <button className="hb-user-cover" type="button" onClick={() => jump({ section: "profile" })}>
          {portrait}
          <span><strong className={light?"lv-light":""}>{name}</strong><small>{customStatus || "Voir mon profil"}</small></span>
          <Icon name="arrow-right" size={17}/>
        </button>
        <div className="hb-user-status" role="group" aria-label="Mon statut" aria-busy={!!pending}>
          <div className="hb-user-caption">Mon statut</div>
          {statuses.map(value => (
            <button type="button" key={value} aria-pressed={status === value}
              aria-disabled={!!pending} onClick={() => void choose(value)}>
              <i className="hb-user-dot" aria-hidden="true" data-presence={value}/>
              {presenceLabel(value)}
              {pending === value ? <span role="status">Envoi…</span> : status === value && <Icon name="check" size={17}/>}
            </button>
          ))}
          {failed && <p role="alert">Statut non enregistré. Réessaie.</p>}
        </div>
        <div className="hb-user-links">
          {links.map(({ icon, label: title, to }) => (
            <button type="button" key={title} onClick={() => jump(to)}>
              <Icon name={icon} size={17}/>{title}<Icon name="chevron-right" size={15}/>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function CompanionHeader(p: HeaderProps) {
  const heading = p.publicProfile ? "Profil" : titles[p.section];
  return (
    <header className="hb-toolbar">
      <div className="hb-toolbar-inner">
        <div className="hb-page-name">
          <button type="button" className="hb-nav-toggle" aria-label="Ouvrir le menu"
            aria-expanded={p.navOpen} onClick={p.onNavigation}><Icon name="menu" /></button>
          <strong title={heading}>{heading}</strong>
        </div>
        <button type="button" className="hb-lookup" onClick={p.onSearch} aria-label="Ouvrir la recherche"
          aria-keyshortcuts="Control+k" title="Rechercher un joueur, un jeu ou une page (Ctrl + K)">
          <Icon name="search" size={19}/>
          <span>Rechercher<span> un joueur, un jeu…</span></span>
          <span className="hb-hotkey" aria-hidden="true"><kbd>Ctrl</kbd><kbd>K</kbd></span>
        </button>
        <div className="hb-toolbar-actions">
          <UpdateCenter/>
          <button type="button" className="hb-preferences" title="Paramètres" aria-label="Paramètres"
            aria-current={p.section === "settings" && !p.publicProfile ? "page" : undefined}
            onClick={() => p.onJump({ section: "settings" })}>
            <Icon name="settings" size={20}/>
          </button>
          {p.loading ? <span className="hb-user-loading" role="status">Chargement…</span> : p.signedIn
            ? <UserActions light={p.light} name={p.name} photo={p.photo} frame={p.frame} status={p.status} customStatus={p.customStatus}
                onStatus={p.onStatus} onJump={p.onJump} />
            : <button type="button" className="hb-user-login" aria-label="Se connecter" onClick={p.onLogin}>
                <Icon name="log-in" size={18}/><span>Se connecter</span>
              </button>}
        </div>
      </div>
    </header>
  );
}
