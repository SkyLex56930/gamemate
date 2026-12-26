import { useCallback, useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import { ToolHeader, SearchBox, normalize } from "./PlayerTools";
import { Icon, type IconName } from "../components/Icon";
import "./SupportPage.css";

type Ticket = {
  id: number;
  user_id: string;
  category: string;
  subject: string;
  status: "open" | "in_progress" | "waiting_user" | "resolved" | "closed";
  created_at: string;
  updated_at: string;
};

type TicketMessage = {
  id: number;
  ticket_id: number;
  sender_id: string;
  sender_kind: "user" | "staff";
  body: string;
  created_at: string;
};

type Report = {
  id: number;
  reporter_id: string;
  report_type: string;
  reason: string;
  details: string | null;
  status: "new" | "in_progress" | "waiting" | "resolved" | "dismissed";
  created_at: string;
  updated_at: string;
};

const CATEGORY_LABELS: Record<string, string> = {
  account: "Compte",
  payment: "Paiement",
  technical: "Technique",
  moderation: "Modération",
  shop: "Boutique",
  other: "Autre",
};

const TICKET_STATUS_LABELS: Record<string, string> = {
  open: "Ouvert",
  in_progress: "En cours",
  waiting_user: "À toi de répondre",
  resolved: "Résolu",
  closed: "Fermé",
};

const REPORT_STATUS_LABELS: Record<string, string> = {
  new: "Nouveau",
  in_progress: "En cours",
  waiting: "En attente",
  resolved: "Résolu",
  dismissed: "Classé sans suite",
};

const icons: Record<string, IconName> = {
  technical: "monitor",
  payment: "lock",
  account: "user",
  moderation: "shield",
  shop: "sparkles",
  other: "message-circle",
};
const reportTypes: Record<string, string> = {
  behavior: "Comportement",
  chat: "Chat",
  profile: "Profil",
  voice: "Vocal",
  community: "Communauté",
  other: "Autre",
};
const stamp = (time: string) =>
  new Date(time).toLocaleString("fr-FR", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
const day = (time: string) =>
  new Date(time).toLocaleDateString("fr-FR", { dateStyle: "long" });
const isOpen = (t: Ticket) =>
  t.status === "open" ||
  t.status === "in_progress" ||
  t.status === "waiting_user";
const isActive = (r: Report) =>
  r.status !== "resolved" && r.status !== "dismissed";
type Props = {
  initialTicket?: number | null;
  session: Session | null;
  onLogin: () => void;
  onSettings: () => void;
};
function Status({
  status,
  report = false,
}: {
  status: string;
  report?: boolean;
}) {
  return (
    <span className={"aid-status " + status}>
      {(report ? REPORT_STATUS_LABELS : TICKET_STATUS_LABELS)[status] || status}
    </span>
  );
}
function Failure({ retry }: { retry: () => void }) {
  return (
    <div role="alert" className="hx-flash">
      <Icon name="alert-circle" size={18} />
      Impossible de charger les données.
      <button type="button" onClick={retry}>
        Réessayer
      </button>
    </div>
  );
}
function Empty({
  title,
  hint,
  reset,
}: {
  title: string;
  hint?: string;
  reset?: () => void;
}) {
  return (
    <div className="aid-empty">
      <span className="hx-icon">
        <Icon name={reset ? "search" : "message-circle"} />
      </span>
      <h2>{title}</h2>
      {hint && <p>{hint}</p>}
      {reset && (
        <button type="button" className="hx-btn" onClick={reset}>
          Effacer les filtres
        </button>
      )}
    </div>
  );
}
function Help({ onSettings }: { onSettings: () => void }) {
  return (
    <section className="hx-pane aid-faq">
      <h2>Questions fréquentes</h2>
      <details>
        <summary>
          Mon micro ne fonctionne pas en vocal
          <Icon name="chevron-down" size={16} />
        </summary>
        <p>
          Dans Paramètres → Audio et alertes, vérifie le périphérique d’entrée
          et sélectionne « Tester le microphone ». Si la jauge reste vide,
          vérifie l’accès au micro dans Windows.
        </p>
        <button className="hx-btn" type="button" onClick={onSettings}>
          Ouvrir les paramètres <Icon name="arrow-right" size={15} />
        </button>
      </details>
      <details>
        <summary>
          Où retrouver mes cadres et mes bannières ?
          <Icon name="chevron-down" size={16} />
        </summary>
        <p>
          Va dans Mon profil → Mes objets. Sélectionne un cadre ou une bannière
          pour l’essayer, puis équipe-le. Les styles en aperçu dans la boutique
          ne modifient pas ton profil public.
        </p>
      </details>
      <details>
        <summary>
          Comment signaler un joueur ?<Icon name="chevron-down" size={16} />
        </summary>
        <p>
          Ouvre son profil, clique sur « Signaler » et décris les faits. Tu
          pourras suivre la demande dans « Mes signalements ».
        </p>
      </details>
    </section>
  );
}

export default function SupportPage({ initialTicket, session, onLogin, onSettings }: Props) {
  return (
    <div className="hx aid">
      <ToolHeader support />
      {session ? (
        <Inbox
          initialTicket={initialTicket}
          key={session.user.id}
          userId={session.user.id}
          onSettings={onSettings}
        />
      ) : (
        <div className="aid-start">
          <section className="hx-pane aid-empty">
            <span className="hx-icon">
              <Icon name="lock" />
            </span>
            <h2>Un problème à résoudre ?</h2>
            <p>
              Connecte-toi pour écrire à l’équipe et retrouver tes tickets et
              signalements.
            </p>
            <button className="hx-cta" type="button" onClick={onLogin}>
              <Icon name="log-in" size={17} />
              Se connecter
            </button>
          </section>
          <Help onSettings={onSettings} />
        </div>
      )}
    </div>
  );
}
function Inbox({
  initialTicket,
  userId,
  onSettings,
}: {
  initialTicket?: number | null;
  userId: string;
  onSettings: () => void;
}) {
  const [reportsTab, selectReports] = useState(false);
  const [tickets, setTickets] = useState<Ticket[] | null>(null),
    [reports, setReports] = useState<Report[] | null>(null);
  const [ticketError, failTickets] = useState(false),
    [reportError, failReports] = useState(false);
  const [filter, pick] = useState("all"),
    [query, search] = useState(""),
    [selected, show] = useState<number | null>(initialTicket ?? null);
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [notice, tell] = useState("");
  const form = useRef<HTMLDialogElement>(null),
    seq = useRef(0),
    repSeq = useRef(0);
  const workspace = useRef<HTMLDivElement>(null);
  function openTicket(id: number | null) {
    show(id);
    tell("");
    window.requestAnimationFrame(() => {
      const box = workspace.current;
      if (box && box.clientWidth <= 795)
        box.scrollIntoView?.({ block: "start" });
    });
  }
  const load = useCallback(async () => {
    const n = ++seq.current;
    try {
      const { error, data } = await supabase
        .from("support_tickets")
        .select("id,user_id,category,subject,status,created_at,updated_at")
        .eq("user_id", userId)
        .order("updated_at", { ascending: false });
      if (error) throw error;
      if (n === seq.current) {
        setTickets((data ?? []) as Ticket[]);
        failTickets(false);
      }
    } catch {
      if (n === seq.current) failTickets(true);
    }
  }, [userId]);
  const loadReports = useCallback(async () => {
    const n = ++repSeq.current;
    try {
      const { error, data } = await supabase
        .from("user_reports")
        .select(
          "id,reporter_id,report_type,reason,details,status,created_at,updated_at",
        )
        .eq("reporter_id", userId)
        .order("updated_at", { ascending: false });
      if (error) throw error;
      if (n === repSeq.current) {
        setReports((data ?? []) as Report[]);
        failReports(false);
      }
    } catch {
      if (n === repSeq.current) failReports(true);
    }
  }, [userId]);
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) {
        void load();
        void loadReports();
      }
    };
    refresh();
    const feed = supabase
      .channel("my-help-" + userId)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "support_tickets",
          filter: "user_id=eq." + userId,
        },
        () => void load(),
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "user_reports",
          filter: "reporter_id=eq." + userId,
        },
        () => void loadReports(),
      )
      .subscribe();
    const interval = window.setInterval(refresh, 45000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
      void supabase.removeChannel(feed);
    };
  }, [userId, load, loadReports]);
  const reset = () => {
    pick("all");
    search("");
    show(null);
  };
  function openTab(b: boolean) {
    selectReports(b);
    reset();
    tell("");
  }
  const term = normalize(query);
  const visible = (tickets || []).filter(
    (t) =>
      (filter === "all" ||
        (filter === "waiting"
          ? t.status === "waiting_user"
          : filter === "active"
            ? isOpen(t)
            : !isOpen(t))) &&
      normalize(
        [
          t.id,
          t.subject,
          CATEGORY_LABELS[t.category],
          TICKET_STATUS_LABELS[t.status],
        ].join(" "),
      ).includes(term),
  );
  const filtered = (reports || []).filter(
    (r) =>
      (filter === "all" ||
        (filter === "active" ? isActive(r) : !isActive(r))) &&
      normalize(
        [
          r.id,
          r.reason,
          r.details,
          reportTypes[r.report_type],
          REPORT_STATUS_LABELS[r.status],
        ].join(" "),
      ).includes(term),
  );
  const chosen = visible.find((t) => t.id === selected) ?? visible[0];
  // The limit applies across all categories, including tickets hidden by a filter.
  const activeTicket = tickets?.find(isOpen);
  const ticketCount = tickets?.filter(isOpen).length ?? 0,
    reportCount = reports?.filter(isActive).length ?? 0;
  const pending =
    tickets?.filter((t) => t.status === "waiting_user").length ?? 0;
  const shown = reportsTab ? filtered.length : visible.length;
  const create = () => {
    if (activeTicket) {
      openTab(false);
      openTicket(activeTicket.id);
      return;
    }
    if (!tickets || ticketError) {
      void load();
      return;
    }
    tell("");
    form.current?.showModal();
  };
  const retry = reportsTab ? loadReports : load;
  const data = reportsTab ? reports : tickets;
  const fail = reportsTab ? reportError : ticketError;
  return (
    <>
      <div className="aid-tools">
        <nav aria-label="Suivi de mes demandes">
          <button
            type="button"
            aria-pressed={!reportsTab}
            onClick={() => openTab(false)}
          >
            <Icon name="message-circle" size={18} />
            Mes tickets
            {!!ticketCount && (
              <b aria-label={ticketCount + " en cours"}>{ticketCount}</b>
            )}
          </button>
          <button
            type="button"
            aria-pressed={reportsTab}
            onClick={() => openTab(true)}
          >
            <Icon name="shield" size={18} />
            Mes signalements
            {!!reportCount && (
              <b aria-label={reportCount + " en cours"}>{reportCount}</b>
            )}
          </button>
        </nav>
        <button
          type="button"
          className="hx-cta"
          disabled={tickets === null && !ticketError}
          onClick={create}
        >
          <Icon
            name={
              activeTicket ? "message-circle" : ticketError ? "refresh" : "plus"
            }
            size={18}
          />
          {activeTicket
            ? "Voir le ticket #" + activeTicket.id
            : ticketError
              ? "Vérifier mes tickets"
              : "Nouveau ticket"}
        </button>
      </div>
      {activeTicket && !reportsTab && (
        <div className="aid-limit" role="status">
          <Icon name="lock" size={16} />
          <span>
            Tu as déjà un ticket en cours. Tu pourras en créer un autre dès que
            le support aura résolu ou fermé celui-ci.
          </span>
        </div>
      )}
      {notice && (
        <div className="hx-flash" role="status">
          <Icon name="check" size={17} />
          {notice}
          <button
            type="button"
            onClick={() => tell("")}
            aria-label="Fermer la confirmation"
          >
            <Icon name="close" size={17} />
          </button>
        </div>
      )}
      {fail && <Failure retry={retry} />}
      {!data ? (
        !fail && (
          <div className="hx-pane aid-empty" role="status">
            Chargement…
          </div>
        )
      ) : !data.length ? (
        reportsTab ? (
          <section className="hx-pane">
            <Empty
              title="Aucun signalement"
              hint="Pour signaler un joueur, ouvre son profil et sélectionne « Signaler ». Tu retrouveras le suivi ici."
            />
          </section>
        ) : (
          <div className="aid-start">
            <section className="hx-pane aid-empty">
              <span className="hx-icon">
                <Icon name="headphones" />
              </span>
              <h2>Comment peut-on t’aider ?</h2>
              <p>
                Tu n’as pas encore de ticket. Envoie ta première demande pour
                échanger avec l’équipe HUSHBACK.
              </p>
              <button className="hx-btn" type="button" onClick={create}>
                Contacter le support
                <Icon name="arrow-right" size={16} />
              </button>
            </section>
            <Help onSettings={onSettings} />
          </div>
        )
      ) : (
        <>
          <div className="aid-filters">
            <SearchBox
              label={
                reportsTab
                  ? "Chercher un signalement"
                  : "Chercher par sujet ou numéro"
              }
              value={query}
              onChange={(v) => {
                show(null);
                search(v);
              }}
            />
            <select
              value={filter}
              aria-label="Filtrer par état"
              onChange={(e) => {
                pick(e.target.value);
                show(null);
              }}
            >
              <option value="all">
                {reportsTab ? "Tous les signalements" : "Tous les tickets"} (
                {data.length})
              </option>
              <option value="active">
                En cours ({reportsTab ? reportCount : ticketCount})
              </option>
              {!reportsTab && (
                <option value="waiting">À toi de répondre ({pending})</option>
              )}
              <option value="done">
                Terminés (
                {data.length - (reportsTab ? reportCount : ticketCount)})
              </option>
            </select>
            <button
              type="button"
              className="hx-btn"
              aria-label="Actualiser la liste"
              title="Actualiser la liste"
              onClick={() => void retry()}
            >
              <Icon name="refresh" size={17} />
            </button>
          </div>
          {!shown ? (
            <section className="hx-pane">
              <Empty title="Aucun résultat" reset={reset} />
            </section>
          ) : reportsTab ? (
            <section className="hx-pane aid-reports">
              <h2>Suivi des signalements</h2>
              <p>
                Pour signaler un joueur, clique sur « Signaler » depuis son
                profil public.
              </p>
              {filtered.map((r) => (
                <details key={r.id}>
                  <summary>
                    <span className="hx-icon">
                      <Icon name="shield" />
                    </span>
                    <span>
                      <strong>{r.reason}</strong>
                      <small>
                        #{r.id} · {reportTypes[r.report_type] || r.report_type}{" "}
                        · {day(r.created_at)}
                      </small>
                    </span>
                    <Status status={r.status} report />
                    <Icon name="chevron-down" size={16} />
                  </summary>
                  <p>{r.details || "Aucune précision fournie."}</p>
                  <small>Dernière mise à jour le {stamp(r.updated_at)}</small>
                </details>
              ))}
            </section>
          ) : (
            <div
              ref={workspace}
              className={
                "aid-split " +
                (chosen && selected === chosen.id ? "aid-detail" : "")
              }
            >
              <aside className="hx-pane aid-list">
                <div className="hx-flex">
                  <h2>Demandes</h2>
                  <small>
                    {shown} sur {data.length}
                  </small>
                </div>
                <div>
                  {visible.map((t) => (
                    <button
                      type="button"
                      key={t.id}
                      aria-pressed={chosen?.id === t.id}
                      onClick={() => openTicket(t.id)}
                    >
                      <span className="hx-flex">
                        <span className="aid-meta">
                          <Icon
                            name={icons[t.category] || "message-circle"}
                            size={15}
                          />
                          #{t.id} · {CATEGORY_LABELS[t.category] || t.category}
                        </span>
                        <time>
                          {new Date(t.updated_at).toLocaleDateString("fr-FR", {
                            day: "numeric",
                            month: "short",
                          })}
                        </time>
                      </span>
                      <strong>{t.subject}</strong>
                      <span className="hx-flex">
                        <Status status={t.status} />
                        {isOpen(t) && drafts[t.id]?.trim() && (
                          <em>Brouillon</em>
                        )}
                      </span>
                    </button>
                  ))}
                </div>
              </aside>
              {chosen && (
                <Thread
                  key={chosen.id}
                  ticket={chosen}
                  draft={drafts[chosen.id] || ""}
                  change={(s) => setDrafts((d) => ({ ...d, [chosen.id]: s }))}
                  back={() => openTicket(null)}
                  activeId={activeTicket?.id}
                  reload={load}
                />
              )}
            </div>
          )}
        </>
      )}
      <NewTicket
        modal={form}
        activeId={activeTicket?.id}
        reload={load}
        onSuccess={(id) => {
          openTab(false);
          show(id);
          tell("Ticket #" + id + " envoyé au support.");
          void load();
        }}
      />
    </>
  );
}
function Thread({
  ticket: t,
  activeId,
  draft,
  change,
  back,
  reload,
}: {
  ticket: Ticket;
  activeId?: number;
  draft: string;
  change: (s: string) => void;
  back: () => void;
  reload: () => Promise<void>;
}) {
  const [messages, display] = useState<TicketMessage[] | null>(null);
  const [problem, fail] = useState(false),
    [warning, warn] = useState(""),
    [sending, wait] = useState(false);
  const box = useRef<HTMLDivElement>(null),
    follow = useRef(true),
    seq = useRef(0),
    lock = useRef(false);
  const load = useCallback(async () => {
    const n = ++seq.current;
    try {
      const { data, error } = await supabase
        .from("support_ticket_messages")
        .select("id,ticket_id,sender_id,sender_kind,body,created_at")
        .eq("ticket_id", t.id)
        .order("created_at", { ascending: true });
      if (error) throw error;
      if (n === seq.current) {
        display((data ?? []) as TicketMessage[]);
        fail(false);
      }
    } catch {
      if (n === seq.current) fail(true);
    }
  }, [t.id]);
  useEffect(() => {
    const update = () => {
      if (!document.hidden) void load();
    };
    void load();
    const live = supabase
      .channel("my-ticket-" + t.id)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "support_ticket_messages",
          filter: "ticket_id=eq." + t.id,
        },
        () => {
          void load();
          void reload();
        },
      )
      .subscribe();
    const timer = window.setInterval(update, 30000);
    window.addEventListener("focus", update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", update);
      void supabase.removeChannel(live);
    };
  }, [t.id, load, reload]);
  useEffect(() => {
    if (follow.current && box.current)
      box.current.scrollTop = box.current.scrollHeight;
  }, [messages]);
  async function send() {
    if (lock.current || !draft.trim() || !isOpen(t)) return;
    lock.current = true;
    wait(true);
    warn("");
    try {
      const { error } = await supabase.rpc("send_support_ticket_message", {
        p_ticket_id: t.id,
        p_body: draft.trim(),
      });
      if (error) throw error;
      change("");
      follow.current = true;
      await Promise.all([load(), reload()]);
    } catch (e) {
      warn(
        (e as { message?: string })?.message === "ticket_closed"
          ? "Le support vient de terminer ce ticket. Ton message n’a pas été envoyé."
          : "Envoi impossible. Vérifie ta connexion et l’état du ticket. Ton texte a été conservé.",
      );
      await reload();
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  return (
    <section className="hx-pane aid-thread">
      <header>
        <button type="button" className="hx-btn aid-back" onClick={back}>
          <Icon name="arrow-left" size={17} />
          Mes tickets
        </button>
        <div className="hx-flex">
          <span className="aid-meta">
            <Icon name={icons[t.category] || "message-circle"} size={16} />
            Ticket #{t.id} · {CATEGORY_LABELS[t.category] || t.category}
          </span>
          <Status status={t.status} />
        </div>
        <h2>{t.subject}</h2>
      </header>
      {problem && <Failure retry={load} />}
      <div
        className="aid-log"
        role="log"
        tabIndex={0}
        aria-label="Messages du ticket"
        ref={box}
        onScroll={(e) => {
          const el = e.currentTarget;
          follow.current =
            el.scrollHeight - el.scrollTop - el.clientHeight < 70;
        }}
      >
        {!messages && !problem && <p>Chargement…</p>}
        {messages?.length === 0 && <p>Aucun message sur ce ticket.</p>}
        {messages?.map((m, i) => {
          const mine = m.sender_kind === "user";
          return (
            <div key={m.id}>
              {(!i ||
                day(messages[i - 1].created_at) !== day(m.created_at)) && (
                <div className="aid-day">{day(m.created_at)}</div>
              )}
              <article className={mine ? "aid-mine" : "aid-staff"}>
                {!mine && <img src="/hushback/ghost.svg" alt="" />}
                <div>
                  <header>
                    <strong>{mine ? "Toi" : "Support HUSHBACK"}</strong>
                    <time>
                      {new Date(m.created_at).toLocaleTimeString("fr-FR", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </time>
                  </header>
                  <p>{m.body}</p>
                </div>
              </article>
            </div>
          );
        })}
      </div>
      {!isOpen(t) ? (
        <div className="aid-closed" role="status">
          <Icon name="lock" size={16} />
          <div>
            <strong>
              Ticket {t.status === "resolved" ? "résolu" : "fermé"} · Lecture
              seule
            </strong>
            <p>
              {activeId
                ? "Pour écrire au support, ouvre ton ticket en cours #" +
                  activeId +
                  "."
                : "Tu peux consulter cet échange ou créer un nouveau ticket."}
            </p>
            {draft.trim() && (
              <details>
                <summary>Voir mon brouillon non envoyé</summary>
                <p>{draft}</p>
              </details>
            )}
          </div>
        </div>
      ) : (
        <form
          className="aid-composer"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          {warning && <p role="alert">{warning}</p>}
          <label>
            <textarea
              rows={2}
              placeholder="Répondre au support…"
              aria-label="Ta réponse"
              maxLength={5000}
              value={draft}
              disabled={sending}
              onChange={(e) => change(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing &&
                  localStorage.getItem("gamemate-enter-to-send") !== "false"
                ) {
                  e.preventDefault();
                  void send();
                }
              }}
            />
          </label>
          <div className="hx-flex">
            <small>
              {draft.length > 4500
                ? draft.length + " / 5 000"
                : localStorage.getItem("gamemate-enter-to-send") !== "false"
                  ? "Maj + Entrée pour aller à la ligne"
                  : "Entrée pour aller à la ligne"}
            </small>
            <button
              type="submit"
              className="hx-cta"
              disabled={sending || !draft.trim()}
            >
              {sending ? "Envoi…" : "Envoyer"}
              <Icon name="send" size={16} />
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

function NewTicket({
  modal,
  activeId,
  reload,
  onSuccess,
}: {
  modal: import("react").RefObject<HTMLDialogElement | null>;
  activeId?: number;
  reload: () => Promise<void>;
  onSuccess: (id: number) => void;
}) {
  const [category, pick] = useState("technical"),
    [subject, title] = useState(""),
    [body, write] = useState(""),
    [busy, setBusy] = useState(false),
    [error, tell] = useState("");
  const valid = Array.from(subject.trim()).length >= 3 && !!body.trim();
  const lock = useRef(false);
  async function send() {
    if (lock.current || !valid || activeId) return;
    lock.current = true;
    setBusy(true);
    tell("");
    try {
      const { data, error } = await supabase.rpc("create_support_ticket", {
        p_category: category,
        p_subject: subject.trim(),
        p_body: body.trim(),
      });
      if (error || !data) throw error;
      title("");
      write("");
      pick("technical");
      modal.current?.close();
      onSuccess(Number(data));
    } catch (e) {
      if ((e as { code?: string })?.code === "23505") {
        tell(
          "Un ticket est déjà en cours. Ta nouvelle demande n’a pas été envoyée.",
        );
        await reload();
      } else {
        tell(
          "Le ticket n’a pas pu être envoyé. Tes informations sont conservées. Réessaie dans un instant.",
        );
      }
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const close = () => modal.current?.close();
  return (
    <dialog
      ref={modal}
      aria-labelledby="aid-new"
      onCancel={(e) => {
        if (busy) e.preventDefault();
      }}
      onClose={() => tell("")}
    >
      <form
        className="aid-create"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <div className="hx-flex">
          <h2 id="aid-new">Nouveau ticket</h2>
          <button
            aria-label="Fermer"
            type="button"
            disabled={busy}
            onClick={close}
          >
            <Icon name="close" size={20} />
          </button>
        </div>
        <fieldset disabled={busy}>
          <legend>Quel est le sujet de ta demande ?</legend>
          <div>
            {Object.entries(CATEGORY_LABELS).map(([v, label]) => (
              <button
                key={v}
                type="button"
                onClick={() => pick(v)}
                aria-pressed={category === v}
              >
                <Icon name={icons[v]} size={18} />
                {label}
              </button>
            ))}
          </div>
        </fieldset>
        <label>
          <span>
            Objet<small>{subject.length} / 160</small>
          </span>
          <input
            required
            disabled={busy}
            placeholder="Résume ta demande en quelques mots"
            maxLength={160}
            value={subject}
            onChange={(e) => title(e.target.value)}
          />
          {subject && Array.from(subject.trim()).length < 3 && (
            <small>Trois caractères minimum.</small>
          )}
        </label>
        <label>
          <span>
            Message<small>{body.length} / 5 000</small>
          </span>
          <textarea
            rows={5}
            disabled={busy}
            maxLength={5000}
            required
            placeholder={
              category === "technical"
                ? "Que s’est-il passé ? Indique ton appareil et les étapes pour reproduire le problème."
                : "Décris la situation et indique ce que tu as déjà essayé."
            }
            value={body}
            onChange={(e) => write(e.target.value)}
          />
        </label>
        <p>
          <Icon name="lock" size={15} />
          Garde tes mots de passe et tes coordonnées bancaires privés.
        </p>
        {(activeId || error) && (
          <div className="hx-flash" role="alert">
            {activeId
              ? "Le ticket #" +
                activeId +
                " est déjà en cours. Attends sa résolution ou sa fermeture avant d’en créer un autre."
              : error}
          </div>
        )}
        <div className="hx-dialog-actions">
          <button
            type="button"
            className="hx-btn"
            disabled={busy}
            onClick={close}
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={!valid || busy || !!activeId}
            className="hx-cta"
          >
            <Icon name="send" size={16} />
            {busy ? "Envoi…" : "Envoyer au support"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
