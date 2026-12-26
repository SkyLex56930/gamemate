import { createRoot } from "react-dom/client";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { emitTo, listen } from "@tauri-apps/api/event";
import { Icon, type IconName } from "../components/Icon";
import { commands, updates, prefsKey, type Model, type Action } from "./protocol";
import { Experience, Invitations, SocialPanel, Vocal } from "./panels";
import "./overlay.css";

const root = createRoot(document.getElementById("root")!);
const target = { kind: "WebviewWindow", label: "game-overlay" } as const;
const tools = {
  voice: ["Vocal", "headphones"],
  social: ["Amis", "users"],
  messages: ["Messages", "message-circle"],
  xp: ["Défis", "trophy"],
  invitation: ["Invitations", "bell"],
  settings: ["Réglages", "settings"],
} as const;
type Tool = keyof typeof tools;
type Pane = "voice" | "xp" | "social" | "invitation";
type Point = { x: number; y: number };
type Prefs = {
  scale: number;
  opacity: number;
  fast: boolean;
  voice: boolean;
  xp: boolean;
  positions: Partial<Record<Pane, Point>>;
};
const defaults: Prefs = { scale: 100, opacity: 94, fast: false, voice: true, xp: false, positions: {} };
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
function readPrefs(user: string): Prefs {
  try {
    const p = JSON.parse(localStorage.getItem(prefsKey(user)) || "null");
    if (p && Number.isFinite(p.scale) && Number.isFinite(p.opacity) && p.positions) {
      return {
        scale: clamp(p.scale, 80, 120),
        opacity: clamp(p.opacity, 60, 100),
        fast: !!p.fast,
        voice: !!p.voice,
        xp: !!p.xp,
        positions: p.positions,
      };
    }
  } catch {
    /* Local defaults also work without storage. */
  }
  return defaults;
}
function Pin() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="17"
      height="17"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
      fill="none"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="m15 3 6 6-2 2-1.6-.4-4.1 4.1-.1 3.7-1.5 1.4-7.5-7.5 1.4-1.5 3.7-.1 4.1-4.1L13 5Z M8 16l-5 5" />
    </svg>
  );
}
function Overlay({ model: m }: { model: Model }) {
  const [prefs, save] = useState(() => readPrefs(m.user));
  const [screen, size] = useState({ w: innerWidth, h: innerHeight });
  const [hidden, hide] = useState<Partial<Record<Pane, boolean>>>({});
  const [front, raise] = useState<Pane>("voice");
  const [messages, threads] = useState(false);
  const [selected, select] = useState("");
  const [note, notify] = useState("");
  const [done, sent] = useState<{ id: string } | null>(null);
  const [hint, showHint] = useState(true);
  const dialog = useRef<HTMLDialogElement>(null);
  const deck = useRef<HTMLElement>(null);
  const drag = useRef<{ id: Pane; dx: number; dy: number } | null>(null);
  const compact = m.mode === "pin",
    small = screen.w <= 690;
  const zoom = Math.min(
    (screen.w - 26) / (small ? 346 : 706),
    (clamp(Math.min(screen.w / 1260, screen.h / 817), 0.76, 1.14) * prefs.scale) / 100,
  );
  const base = clamp(screen.w / 1280, 0.82, 1.15);
  const top = compact ? 16 : small ? 118 : Math.round(screen.h * 0.027 + 58 * base + 19);
  const margin = small ? 10 : clamp(screen.w * 0.024, 20, 55);
  const room = Math.max(100, screen.h - top - (compact ? 12 : 19));
  const send = (a: Action) => {
    void emitTo("main", commands, { ...a, token: m.token, mode: m.mode });
  };
  function resume() {
    send({ type: "resume", voice: prefs.voice && !hidden.voice, xp: prefs.xp && !hidden.xp });
  }
  const actions = useRef({ resume });
  actions.current = { resume };
  function setSelected(id: string) {
    select(id);
    send({ type: "chat", id });
  }
  const show = (id: Pane) =>
    compact
      ? id === "voice"
        ? !!m.voice
        : id === "xp" && !!m.progress
      : !hidden[id] &&
        (!small || front === id) &&
        (id !== "invitation" || !!m.social?.invitations.length || front === id);
  function choose(id: Tool) {
    if (id === "settings") {
      dialog.current?.showModal();
      return;
    }
    if (id === "invitation") send({ type: "refresh" });
    const pane = id === "messages" ? "social" : id;
    if (pane === "social") {
      if (m.pending) return;
      setSelected("");
      threads(id === "messages");
    }
    raise(pane);
    hide((h) => ({ ...h, [pane]: false }));
  }
  useEffect(() => {
    try {
      localStorage.setItem(prefsKey(m.user), JSON.stringify(prefs));
    } catch {
      /* only in memory */
    }
  }, [prefs, m.user]);
  useEffect(() => {
    const resize = () => size({ w: innerWidth, h: innerHeight });
    window.addEventListener("resize", resize);
    const respond = listen<{ token: string; ok: boolean; type: string; id: string }>(
      "hb-overlay-result",
      (e) => {
        const r = e.payload;
        if (r.token !== m.token) return;
        if (r.ok && r.type === "send") sent({ id: r.id });
        notify(
          !r.ok
            ? "Action impossible. Vérifie ta connexion et tes droits."
            : r.type === "send"
              ? "Message envoyé"
              : r.type === "respond"
                ? "Réponse enregistrée"
                : "Invitation envoyée",
        );
      },
      { target },
    );
    const back = listen<string>(
      "hb-overlay-resume",
      (e) => {
        if (e.payload === m.token) actions.current.resume();
      },
      { target },
    );
    return () => {
      window.removeEventListener("resize", resize);
      void respond.then((f) => f());
      void back.then((f) => f());
    };
  }, [m.token]);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => notify(""), 3200);
    return () => clearTimeout(t);
  }, [note]);
  useEffect(() => {
    if (compact) return;
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.isComposing || dialog.current?.open) return;
      if (e.key === "Escape") {
        e.preventDefault();
        resume();
        return;
      }
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.target instanceof Element && e.target.closest("input,textarea,select,[contenteditable]")) return;
      const k = e.key.toLowerCase();
      if (k !== "m" && k !== "s") return;
      e.preventDefault();
      if (!m.voice) {
        notify("Aucun vocal en cours.");
        return;
      }
      send({ type: "voice", id: m.voice.sessionId, action: k === "m" ? "toggle-mute" : "toggle-deafen" });
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  // Place each column in the free height below the dock. Coordinates are fractions
  // of the usable screen so saved layouts survive monitor and DPI changes.
  useLayoutEffect(() => {
    const move = () => {
      for (const column of [
        ["voice", "xp"],
        ["social", "invitation"],
      ] as Pane[][]) {
        const panels = column
          .map((id) => document.getElementById(id))
          .filter((el): el is HTMLElement => !!el);
        const auto = panels.filter((el) => !prefs.positions[el.id as Pane]);
        const gap = 14 * zoom;
        panels.forEach((el) => {
          el.style.maxHeight = room / zoom + "px";
        });
        if (auto.length === 2) {
          const [a, b] = auto;
          const height = room / zoom - 14;
          if (a.offsetHeight + b.offsetHeight > height) {
            const second = clamp(
              b.offsetHeight,
              height * 0.28,
              Math.max(height * 0.44, height - a.offsetHeight),
            );
            a.style.maxHeight = height - second + "px";
            b.style.maxHeight = second + "px";
          }
        }
        let y = top;
        for (const el of panels) {
          const p = prefs.positions[el.id as Pane];
          const w = el.offsetWidth * zoom,
            h = el.offsetHeight * zoom;
          const x = small ? (screen.w - w) / 2 : column[0] === "voice" ? margin : screen.w - margin - w;
          el.style.left = clamp(p ? Number(p.x) * screen.w : x, 8, screen.w - w - 8) + "px";
          el.style.top = clamp(p ? Number(p.y) * screen.h : y, top, screen.h - h - 8) + "px";
          if (!p) y += h + gap;
        }
      }
    };
    move();
    const observer = new ResizeObserver(move);
    deck.current?.querySelectorAll(".window").forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  });
  useLayoutEffect(() => {
    send({ type: "painted" });
  }, [m.mode, m.token]);
  function move(id: Pane, x: number, y: number) {
    save((p) => ({
      ...p,
      positions: { ...p.positions, [id]: { x: clamp(x / screen.w, 0, 1), y: clamp(y / screen.h, 0, 1) } },
    }));
  }
  function panel(id: Pane, label: string, icon: IconName, children: ReactNode, extra?: ReactNode) {
    if (!show(id)) return null;
    return (
      <section
        id={id}
        key={id}
        aria-label={label}
        className="window glass"
        style={{ zIndex: front === id ? 4 : 1 }}
        onPointerDown={() => raise(id)}
      >
        {!compact && (
          <div
            className="heading"
            tabIndex={0}
            role="group"
            aria-label={label + " · déplacer avec les flèches"}
            onKeyDown={(e) => {
              if (e.target !== e.currentTarget || !e.key.startsWith("Arrow")) return;
              e.preventDefault();
              const rect = e.currentTarget.parentElement!.getBoundingClientRect();
              move(
                id,
                rect.x + (e.key === "ArrowLeft" ? -12 : e.key === "ArrowRight" ? 12 : 0),
                rect.y + (e.key === "ArrowUp" ? -12 : e.key === "ArrowDown" ? 12 : 0),
              );
            }}
            onPointerDown={(e) => {
              if ((e.target as Element).closest("button") || e.button !== 0) return;
              const rect = e.currentTarget.parentElement!.getBoundingClientRect();
              drag.current = { id, dx: e.clientX - rect.x, dy: e.clientY - rect.y };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (d?.id === id && e.currentTarget.hasPointerCapture(e.pointerId))
                move(id, e.clientX - d.dx, e.clientY - d.dy);
            }}
            onLostPointerCapture={() => {
              drag.current = null;
            }}
          >
            <svg className="grip" width="13" height="18" viewBox="0 0 13 18" fill="currentColor">
              {[3, 9, 15].map((y) => (
                <g key={y}>
                  <circle cx="3" cy={y} r="1.4" />
                  <circle cx="9" cy={y} r="1.4" />
                </g>
              ))}
            </svg>
            <Icon name={icon} />
            <h2>{label}</h2>
            {extra}
            <div className="tools">
              {(id === "voice" || id === "xp") && (
                <button
                  className={"circle " + (prefs[id] ? "enabled" : "")}
                  title={prefs[id] ? "Désépingler" : "Épingler en jeu"}
                  aria-label={"Épingler " + label}
                  aria-pressed={prefs[id]}
                  onClick={() => save({ ...prefs, [id]: !prefs[id] })}
                >
                  <Pin />
                </button>
              )}
              <button
                className="circle"
                aria-label={"Masquer " + label}
                onClick={() => {
                  hide({ ...hidden, [id]: true });
                  if (id === "social") setSelected("");
                }}
              >
                <Icon name="close" size={16} />
              </button>
            </div>
          </div>
        )}
        {children}
      </section>
    );
  }
  const styles = {
    "--base": base,
    "--z": zoom,
    "--opa": prefs.opacity / 100,
    "--maxh": room / zoom + "px",
  } as CSSProperties;
  return (
    <div style={styles} className={(compact ? "play " : "") + (prefs.fast ? "fast" : "")}>
      {!compact && (
        <>
          <div className="shade" />
          <header id="top">
            <div className="brand">
              <img src="/hushback/logo.svg" alt="HUSHBACK" />
              <span>EN JEU</span>
            </div>
            <nav className="dock" aria-label="Outils de jeu">
              {(Object.keys(tools) as Tool[]).map((id) => {
                const [name, icon] = tools[id];
                const active =
                  id === "settings"
                    ? false
                    : id === "messages" || id === "social"
                      ? show("social") && messages === (id === "messages")
                      : show(id);
                const plain = id === "invitation" || id === "settings";
                return (
                  <button
                    aria-label={name}
                    title={name}
                    key={id}
                    className={(plain ? "plain " : "") + (active ? "current" : "")}
                    onClick={() => choose(id)}
                  >
                    <Icon name={icon} size={19} />
                    {!plain && <span className="lbl">{name}</span>}
                    {id === "invitation" && !!m.social?.invitations.length && <i className="dot-notify" />}
                  </button>
                );
              })}
            </nav>
            <button className="resume" aria-label="Reprendre le jeu" onClick={resume}>
              <span>Reprendre</span>
              <span className="keyhint">
                <kbd>Maj</kbd>
                <kbd>F2</kbd>
              </span>
            </button>
          </header>
        </>
      )}
      <main id="deck" ref={deck}>
        {panel("voice", "Salon vocal", "headphones", <Vocal voice={m.voice} compact={compact} emit={send} />)}
        {panel("xp", "Progression", "trophy", <Experience stats={m.progress} compact={compact} />)}
        {panel(
          "social",
          messages || selected ? "Messages" : "Amis",
          messages || selected ? "message-circle" : "users",
          <SocialPanel
            model={m}
            emit={send}
            selected={selected}
            setSelected={setSelected}
            messages={messages}
            done={done}
          />,
          !messages && !selected && m.social ? (
            <span className="online">{m.social.friends.filter((f) => f.online).length} en ligne</span>
          ) : null,
        )}
        {panel("invitation", "Invitations de squad", "bell", <Invitations model={m} emit={send} />)}
      </main>
      {!compact && (
        <>
          {hint && (
            <footer id="tip">
              <Icon name="layout-grid" size={16} />
              Glisse les panneaux <Pin /> Épingle-les en jeu{" "}
              <button className="plain" aria-label="Masquer l’aide" onClick={() => showHint(false)}>
                <Icon name="close" size={14} />
              </button>
            </footer>
          )}
          {note && (
            <div id="toast" className="visible" role="status">
              {note}
            </div>
          )}
          <dialog ref={dialog} aria-label="Réglages de l’overlay">
            <div className="heading">
              <Icon name="settings" />
              <h2>Réglages de l’overlay</h2>
              <button aria-label="Fermer" className="circle" onClick={() => dialog.current?.close()}>
                <Icon name="close" />
              </button>
            </div>
            <div className="d-body">
              {(["opacity", "scale"] as const).map((key) => (
                <label key={key} className="setting">
                  <span>
                    {key === "scale" ? "Taille" : "Opacité"}
                    <output>{prefs[key]} %</output>
                  </span>
                  <input
                    type="range"
                    min={key === "scale" ? 80 : 60}
                    max={key === "scale" ? 120 : 100}
                    value={prefs[key]}
                    onChange={(e) => save({ ...prefs, [key]: Number(e.target.value) })}
                  />
                </label>
              ))}
              <div className="setting">
                <span>
                  Mode performance<small>Sans flou ni animations</small>
                </span>
                <button
                  aria-label="Mode performance"
                  role="switch"
                  className="toggle"
                  aria-checked={prefs.fast}
                  onClick={() => save({ ...prefs, fast: !prefs.fast })}
                >
                  <b />
                </button>
              </div>
              <p className="help">
                Maj + F2 ouvre l’overlay. Échap reprend la partie. Les touches M et S contrôlent le micro et
                le son hors saisie. Seuls le vocal et la progression peuvent rester épinglés.
              </p>
              <div className="modal-bottom">
                <button
                  className="btn"
                  onClick={() => {
                    save(defaults);
                    hide({});
                    showHint(true);
                  }}
                >
                  Réinitialiser
                </button>
                <button className="btn primary" onClick={() => dialog.current?.close()}>
                  Terminé
                </button>
              </div>
            </div>
          </dialog>
        </>
      )}
    </div>
  );
}
void listen<Model | null>(
  updates,
  ({ payload }) => {
    root.render(payload ? <Overlay key={payload.token} model={payload} /> : null);
  },
  { target },
).then(() => emitTo("main", commands, { type: "ready" }));
