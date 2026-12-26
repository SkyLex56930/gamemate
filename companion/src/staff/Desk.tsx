"use client";
import { useState, useRef, useEffect, useCallback } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import "./staff.css";

type Member = {
  user_id: string;
  role: "owner" | "admin" | "moderator";
  display_name: string | null;
  username: string | null;
  is_active: boolean;
  presence_status: string;
};
type Room = {
  id: string;
  name: string;
  description: string | null;
  is_default: boolean;
  members: string[];
};
type Team = { staff: Member[]; channels: Room[] };
type Props = { client: SupabaseClient; userId: string; desktop?: boolean };
type Context = Props & { team: Team; me: Member };
const roles = {
  owner: "Propriétaire",
  admin: "Admin",
  moderator: "Modérateur",
};
const paths = {
  shield: "M12 2 3.5 5.5V12Q4 19 12 22Q20 19 20.5 12V5.5Z M8.3 12l2.4 2.4 5-5",
  inbox: "M4 4h16l2 11v5H2v-5L4 4ZM2 14h6l1 2h6l1-2h6M9 8h6",
  ideas: "M9 18h6m-5 4h4M9 15c0-2-4-3-4-7a7 7 0 0 1 14 0c0 4-4 5-4 7Z",
  tickets: "M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4ZM15 5v2m0 4v2m0 4v2",
  chat: "M3 4H21V17H10L4 21V17H3ZM7 9h10M7 12.5h6",
  agenda:
    "M3 6Q3 4 5 4H19Q21 4 21 6V19Q21 21 19 21H5Q3 21 3 19ZM7 2v5M17 2v5M3 10H21M8 14h2m4 0h2M8 17h2",
  history: "M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l3 2",
  send: "M3 3 22 12 3 21 6 12 3 3ZM6 12h10",
  lock: "M5 10h14v11H5ZM8 10V7a4 4 0 0 1 8 0v3M12 14v3",
  refresh: "M20 10a8 8 0 1 0-1 7M20 4v6h-6",
  back: "M20 12H4M11 5l-7 7 7 7",
  next: "m9 6 6 6-6 6",
};
function I({ n }: { n: keyof typeof paths }) {
  return (
    <svg
      aria-hidden="true"
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.7"
    >
      <path d={paths[n]} />
    </svg>
  );
}
const tabs = [
  ["inbox", "Signalements"],
  ["tickets", "Tickets"],
  ["ideas", "Idées"],
  ["chat", "Salons"],
  ["agenda", "Réunions"],
  ["history", "Journal"],
] as const;
const stamp = (time: string) =>
  new Date(time).toLocaleString("fr-FR", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
const alias = (person?: {
  display_name?: string | null;
  username?: string | null;
}) => person?.display_name || person?.username || "Ancien membre";
const staffName = (team: Team, id: string | null) =>
  alias(team.staff.find((p) => p.user_id === id));
function Avatar({ name }: { name: string }) {
  return (
    <span className="md-avatar">{Array.from(name)[0]?.toUpperCase()}</span>
  );
}
function Empty({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="md-empty">
      <I n="shield" />
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
    </div>
  );
}
async function read<T>(
  query: PromiseLike<{ data: unknown; error: unknown }>,
): Promise<T> {
  const { data, error } = await query;
  if (error) throw error;
  return data as T;
}
// Keys separate actors, rooms and reports. Discard out-of-order network responses.
function useData<T>(key: string, fetcher: () => Promise<T>, period = 25000) {
  const [result, set] = useState<{ key: string; value?: T; fail?: boolean }>({
    key: "",
  });
  const current = useRef(fetcher),
    seq = useRef(0);
  useEffect(() => {
    current.current = fetcher;
  });
  const refresh = useCallback(async () => {
    const n = ++seq.current;
    try {
      const value = await current.current();
      if (n === seq.current) set({ key, value });
    } catch {
      if (n === seq.current) set({ key, fail: true });
    }
  }, [key]);
  useEffect(() => {
    const run = () => {
      if (!document.hidden) void refresh();
    };
    void refresh();
    const t = setInterval(run, period);
    window.addEventListener("focus", run);
    document.addEventListener("visibilitychange", run);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", run);
      document.removeEventListener("visibilitychange", run);
    };
  }, [refresh, period]);
  return {
    value: result.key === key ? result.value : undefined,
    fail: result.key === key && result.fail,
    refresh,
  };
}
function Wait({ fail, retry }: { fail?: boolean; retry: () => void }) {
  return (
    <div role="status" className="md-empty">
      {fail ? (
        <>
          <span>Connexion interrompue. Vérifie ton accès.</span>
          <button onClick={retry}>Réessayer</button>
        </>
      ) : (
        "Chargement…"
      )}
    </div>
  );
}
function useAction(refresh: () => Promise<void>) {
  const [pending, busy] = useState(false),
    [message, tell] = useState(""),
    lock = useRef(false);
  async function run(fn: () => Promise<unknown>, done?: () => void) {
    if (lock.current) return;
    lock.current = true;
    busy(true);
    tell("");
    try {
      await fn();
      done?.();
      await refresh();
    } catch (e) {
      const changed = /report_changed|0 rows|PGRST116/.test(JSON.stringify(e));
      const reason = (e as { message?: string })?.message ?? "";
      tell(
        reason.includes("support_tickets_one_active_per_player")
          ? "Ce joueur a déjà un ticket actif. Attends sa résolution ou sa fermeture avant de rouvrir celui-ci."
          : reason === "ticket_closed"
            ? "Ce ticket est terminé. Rouvre-le avant de répondre."
            : changed
              ? "Ce dossier a changé. Vérifie la dernière version."
              : "Action impossible. Vérifie tes droits et réessaie.",
      );
      await refresh();
    } finally {
      lock.current = false;
      busy(false);
    }
  }
  return {
    pending,
    run,
    alert: message ? (
      <p className="md-error" role="alert">
        {message}
      </p>
    ) : null,
  };
}
export function StaffDesk(props: Props) {
  const { client, userId } = props;
  const [tab, go] = useState<(typeof tabs)[number][0]>(() =>
    props.desktop || typeof window === "undefined" ? "inbox" :
      location.hash === "#suggestions" ? "ideas" :
      location.hash === "#tickets" ? "tickets" : "inbox",
  );
  const {
    value: team,
    fail,
    refresh,
  } = useData<Team | null>(userId, () =>
    read(client.rpc("get_admin_staff_state")),
  );
  const me = team?.staff?.find((m) => m.user_id === userId && m.is_active);
  const allowed = !!me;
  useEffect(() => {
    if (!allowed) return;
    const ping = () => {
      if (!document.hidden)
        void client
          .rpc("set_my_admin_presence", { p_status: "online" })
          .then(() => undefined);
    };
    ping();
    const timer = setInterval(ping, 40000);
    document.addEventListener("visibilitychange", ping);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", ping);
    };
  }, [allowed, client, userId]);
  if (fail || team === undefined)
    return (
      <div className="md-desk">
        <Wait fail={fail} retry={refresh} />
      </div>
    );
  if (!team || !me)
    return (
      <div className="md-desk">
        <Empty
          title="Espace réservé à l’équipe"
          hint="Ton compte ne possède pas de rôle de modération actif. Le propriétaire gère les accès dans Admin."
        />
      </div>
    );
  return <DeskBody {...props} team={team} me={me} tab={tab} go={go} />;
}

type Tool = (typeof tabs)[number][0];
function DeskBody({
  tab,
  go,
  ...context
}: Context & { tab: Tool; go: (tool: Tool) => void }) {
  const { client, userId, team, me } = context,
    online = team.staff.filter(
      (p) => p.user_id === userId || p.presence_status === "online",
    ).length;
  const badge = useData(userId, async () => {
    const { count, error } = await client
      .from("support_tickets")
      .select("id", { count: "exact", head: true })
      .in("status", activeTickets);
    if (error) throw error;
    return count ?? 0;
  });
  useTicketFeed(client, "count-" + userId, badge.refresh);
  function choose(tool: Tool) {
    if (!context.desktop) {
      history.replaceState(
        history.state,
        "",
        location.pathname +
          location.search +
          (tool === "tickets" ? "#tickets" : tool === "ideas" ? "#suggestions" : ""),
      );
    }
    go(tool);
  }
  return (
    <section className="md-desk" aria-label="Modération">
      <header className="md-head">
        <div className="md-emblem">
          <I n="shield" />
        </div>
        <div>
          <small>ÉQUIPE HUSHBACK</small>
          <h1>Modération</h1>
        </div>
        <div className="md-who">
          <span>
            <i />
            {online} en ligne
          </span>
          <strong>
            {alias(me)} · {roles[me.role]}
          </strong>
        </div>
      </header>
      <nav aria-label="Outils de modération">
        {tabs.map(([icon, title]) => (
          <button
            key={icon}
            type="button"
            aria-pressed={icon === tab}
            onClick={() => choose(icon)}
          >
            <span className="md-tool-icon">
              <I n={icon} />
              {icon === "tickets" && !!badge.value && (
                <b
                  className="md-ticket-count"
                  aria-label={badge.value + " en cours"}
                >
                  {badge.value > 99 ? "99+" : badge.value}
                </b>
              )}
            </span>
            {title}
          </button>
        ))}
      </nav>
      {tab === "inbox" ? (
        <Queue {...context} />
      ) : tab === "tickets" ? (
        <Tickets {...context} recount={badge.refresh} />
      ) : tab === "ideas" ? (
        <Ideas {...context} />
      ) : tab === "chat" ? (
        <Chat {...context} />
      ) : tab === "agenda" ? (
        <Agenda {...context} />
      ) : (
        <History {...context} />
      )}
    </section>
  );
}

const states = {
  new: "Nouveau",
  in_progress: "En cours",
  waiting: "En attente",
  resolved: "Résolu",
  dismissed: "Classé sans suite",
};
const levels = {
  critical: "Critique",
  high: "Haute",
  normal: "Normale",
  low: "Basse",
};
const decisions = {
  warning: "Avertissement",
  mute: "Mise en sourdine",
  suspension: "Suspension",
};
const durations = {
  15: "15 min",
  60: "1 heure",
  1440: "24 heures",
  10080: "7 jours",
};
type Case = {
  id: number;
  reporter_id: string;
  target_user_id: string | null;
  reason: string;
  report_type: string;
  details: string | null;
  status: keyof typeof states;
  priority: keyof typeof levels;
  assigned_to: string | null;
  created_at: string;
  updated_at: string;
};
type Profile = {
  id: string;
  username: string | null;
  display_name: string | null;
};
type Note = { id: string; body: string; author_id: string; created_at: string };
function Options({ items }: { items: Record<string, string> }) {
  return (
    <>
      {Object.entries(items).map(([v, t]) => (
        <option key={v} value={v}>
          {t}
        </option>
      ))}
    </>
  );
}
function Queue(ctx: Context) {
  const { client, userId, team } = ctx;
  const [filter, pick] = useState("open"),
    [limit, more] = useState(50),
    [id, show] = useState<number | null>(null);
  const { value, fail, refresh } = useData(
    filter + limit,
    async () => {
      let q = client
        .from("user_reports")
        .select(
          "id,reporter_id,target_user_id,reason,report_type,details,status,priority,assigned_to,created_at,updated_at",
        );
      if (filter === "closed") q = q.in("status", ["resolved", "dismissed"]);
      else {
        q = q.in("status", ["new", "in_progress", "waiting"]);
        if (filter === "mine") q = q.eq("assigned_to", userId);
        if (filter === "urgent") q = q.in("priority", ["critical", "high"]);
      }
      const rows = await read<Case[]>(
        q
          .order("created_at", { ascending: filter !== "closed" })
          .order("id")
          .limit(limit),
      );
      const priority = Object.keys(levels);
      if (filter !== "closed")
        rows.sort(
          (a, b) => priority.indexOf(a.priority) - priority.indexOf(b.priority),
        );
      const ids = [
        ...new Set(
          rows
            .flatMap((r) => [r.target_user_id, r.reporter_id])
            .filter((i): i is string => !!i),
        ),
      ];
      const people: Profile[] = [];
      for (let i = 0; i < ids.length; i += 75)
        people.push(
          ...(await read<Profile[]>(
            client
              .from("profiles")
              .select("id,username,display_name")
              .in("id", ids.slice(i, i + 75)),
          ).catch(() => [])),
        );
      return { rows, people };
    },
    18000,
  );
  useEffect(() => {
    const feed = client
      .channel("hb-queue-" + userId)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "user_reports" },
        () => {
          if (!document.hidden) void refresh();
        },
      )
      .subscribe();
    return () => {
      void client.removeChannel(feed);
    };
  }, [client, userId, refresh]);
  const current =
    id === null ? value?.rows[0] : value?.rows.find((r) => r.id === id);
  const person = (uid: string | null) => {
    const p = value?.people.find((a) => a.id === uid);
    return !uid
      ? "Compte indisponible"
      : p?.username
        ? "@" + p.username
        : p?.display_name || "Joueur " + uid.slice(0, 8);
  };
  return (
    <div
      className={"md-split " + (current && current.id === id ? "md-focus" : "")}
    >
      <aside className="md-panel md-stack">
        <div className="md-line">
          <h2>File de traitement</h2>
          <button aria-label="Actualiser les dossiers" onClick={refresh}>
            <I n="refresh" />
          </button>
        </div>
        <select
          aria-label="Filtrer les dossiers"
          value={filter}
          onChange={(e) => {
            pick(e.target.value);
            show(null);
            more(50);
          }}
        >
          <Options
            items={{
              open: "Tous les dossiers ouverts",
              urgent: "Priorité haute ou critique",
              mine: "Mes dossiers ouverts",
              closed: "Archives",
            }}
          />
        </select>
        {!value ? (
          <Wait fail={fail} retry={refresh} />
        ) : value.rows.length === 0 ? (
          <Empty title="Aucun dossier" hint="La file est à jour." />
        ) : (
          <div className="md-list">
            {value.rows.map((r) => (
              <button
                className="md-row"
                aria-pressed={r === current}
                key={r.id}
                onClick={() => {
                  show(r.id);
                  if (window.innerWidth <= 820)
                    document
                      .querySelector(".md-desk nav")
                      ?.scrollIntoView?.({ block: "start" });
                }}
              >
                <span className="md-line">
                  <b className={"md-tag " + r.priority}>{levels[r.priority]}</b>
                  <time>
                    #{r.id} · {stamp(r.created_at)}
                  </time>
                </span>
                <strong>{r.reason}</strong>
                <span className="md-trim">
                  {states[r.status]} ·{" "}
                  {r.assigned_to
                    ? staffName(team, r.assigned_to)
                    : "Non attribué"}
                </span>
              </button>
            ))}
            {value.rows.length === limit && (
              <button onClick={() => more(limit + 50)}>Charger la suite</button>
            )}
          </div>
        )}
      </aside>
      <article className="md-panel md-stack">
        {current ? (
          <>
            <button className="md-back" onClick={() => show(null)}>
              <I n="back" /> File de traitement
            </button>
            <FileView
              key={current.id}
              ctx={ctx}
              row={current}
              person={person}
              reload={refresh}
            />
          </>
        ) : (
          <Empty
            title="Aucun signalement sélectionné"
            hint="Choisis un dossier pour voir ses informations et les notes internes."
          />
        )}
      </article>
    </div>
  );
}
function FileView({
  ctx,
  row: r,
  person,
  reload,
}: {
  ctx: Context;
  row: Case;
  person: (id: string | null) => string;
  reload: () => Promise<void>;
}) {
  const { client, team, userId } = ctx;
  const notes = useData("n" + r.id, () =>
    read<Note[]>(
      client
        .from("hb_staff_notes")
        .select("id,author_id,created_at,body")
        .eq("report_id", r.id)
        .order("created_at", { ascending: false })
        .limit(100),
    ),
  );
  const [body, edit] = useState("");
  const { run, pending, alert } = useAction(reload);
  const note = useAction(notes.refresh);
  const active = r.status !== "resolved" && r.status !== "dismissed";
  const change = (s: string, p: string, a: string | null) =>
    run(() =>
      read(
        client.rpc("hb_staff_case", {
          p_id: r.id,
          p_status: s,
          p_priority: p,
          p_assignee: a,
          p_expected: r.updated_at,
        }),
      ),
    );
  return (
    <>
      <div className="md-line">
        <small>DOSSIER #{r.id}</small>
        <span className="md-tag">{states[r.status]}</span>
      </div>
      <h2>{r.reason}</h2>
      <div className="md-sub">
        {stamp(r.created_at)} · Signalé par {person(r.reporter_id)}
      </div>
      <div className="md-text">{r.details || "Aucune précision fournie."}</div>
      <div className="md-line">
        <div>
          <span className="md-sub">Compte signalé</span>
          <h3>{person(r.target_user_id)}</h3>
        </div>
        {active && r.assigned_to !== userId && (
          <button
            disabled={pending}
            className="md-primary"
            onClick={() => change("in_progress", r.priority, userId)}
          >
            {r.assigned_to ? "Reprendre" : "Prendre en charge"}
          </button>
        )}
      </div>
      <form
        key={r.updated_at}
        className="md-fields"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          void change(
            String(data.get("status")),
            String(data.get("priority")),
            String(data.get("member")) || null,
          );
        }}
      >
        <label>
          État
          <select name="status" defaultValue={r.status}>
            <Options items={states} />
          </select>
        </label>
        <label>
          Priorité
          <select name="priority" defaultValue={r.priority}>
            <Options items={levels} />
          </select>
        </label>
        <label>
          Responsable
          <select name="member" defaultValue={r.assigned_to || ""}>
            {!team.staff.some((m) => m.user_id === r.assigned_to) && (
              <option value="">Non attribué</option>
            )}
            {team.staff.map((m) => (
              <option key={m.user_id} value={m.user_id}>
                {alias(m)}
              </option>
            ))}
          </select>
        </label>
        <button disabled={pending}>Enregistrer</button>
      </form>
      {alert}
      {active &&
        r.target_user_id &&
        !team.staff.some((m) => m.user_id === r.target_user_id) && (
          <Decision
            key={"d" + r.updated_at}
            ctx={ctx}
            row={r}
            target={person(r.target_user_id)}
            reload={reload}
          />
        )}
      <div className="md-divider" />
      <h3>
        <I n="lock" /> Notes internes
      </h3>
      <form
        className="md-compose"
        onSubmit={(e) => {
          e.preventDefault();
          if (body.trim())
            void note.run(
              () =>
                read(
                  client
                    .from("hb_staff_notes")
                    .insert({ report_id: r.id, body: body.trim() }),
                ),
              () => edit(""),
            );
        }}
      >
        <textarea
          aria-label="Note interne"
          disabled={note.pending}
          value={body}
          placeholder="Laisser une note à l’équipe…"
          rows={2}
          maxLength={2000}
          onChange={(e) => edit(e.target.value)}
        />
        <button
          className="md-primary"
          aria-label="Ajouter la note"
          disabled={note.pending || !body.trim()}
        >
          <I n="send" />
        </button>
      </form>
      {note.alert}
      {!notes.value ? (
        <Wait fail={notes.fail} retry={notes.refresh} />
      ) : (
        notes.value.map((n) => (
          <div key={n.id} className="md-text">
            <strong>{staffName(team, n.author_id)}</strong> ·{" "}
            {stamp(n.created_at)}
            <p>{n.body}</p>
          </div>
        ))
      )}
    </>
  );
}
function Decision({
  ctx,
  row,
  target,
  reload,
}: {
  ctx: Context;
  row: Case;
  target: string;
  reload: () => Promise<void>;
}) {
  const [kind, pick] = useState<keyof typeof decisions>("warning"),
    [duration, setDuration] = useState<keyof typeof durations>(15),
    [reason, edit] = useState(""),
    [confirm, ask] = useState(false);
  const { run, pending, alert } = useAction(reload);
  return (
    <details className="md-decision">
      <summary>Examiner une sanction</summary>
      {confirm ? (
        <div className="md-stack" role="group">
          <strong>
            {decisions[kind]} · {target}{" "}
            {kind !== "warning" && "· " + durations[duration]}
          </strong>
          <p>{reason}</p>
          <p>
            Cette action s’applique immédiatement et clôt le dossier #{row.id}.
          </p>
          <div className="md-line">
            <button disabled={pending} onClick={() => ask(false)}>
              Retour
            </button>
            <button
              className="md-danger"
              disabled={pending}
              onClick={() =>
                void run(
                  () =>
                    read(
                      ctx.client.rpc("hb_staff_decide", {
                        p_id: row.id,
                        p_expected: row.updated_at,
                        p_kind: kind,
                        p_reason: reason.trim(),
                        p_minutes: kind === "warning" ? null : duration,
                      }),
                    ),
                  () => ask(false),
                )
              }
            >
              Confirmer la sanction
            </button>
          </div>
        </div>
      ) : (
        <div className="md-stack">
          <div className="md-fields">
            <label>
              Mesure
              <select
                value={kind}
                onChange={(e) => pick(e.target.value as keyof typeof decisions)}
              >
                <Options items={decisions} />
              </select>
            </label>
            {kind !== "warning" && (
              <label>
                Durée
                <select
                  value={duration}
                  onChange={(e) =>
                    setDuration(
                      Number(e.target.value) as keyof typeof durations,
                    )
                  }
                >
                  <Options items={durations} />
                </select>
              </label>
            )}
          </div>
          <label>
            Motif de la sanction
            <textarea
              maxLength={500}
              value={reason}
              onChange={(e) => edit(e.target.value)}
              placeholder="Précise les faits vérifiés…"
            />
          </label>
          <button disabled={reason.trim().length < 3} onClick={() => ask(true)}>
            Vérifier avant de confirmer
          </button>
        </div>
      )}
      {alert}
    </details>
  );
}
type Msg = { id: number; sender_id: string; body: string; created_at: string };
function Chat(ctx: Context) {
  const { team } = ctx;
  const [room, pick] = useState("");
  const current = team.channels.find((c) => c.id === room) ?? team.channels[0];
  if (!current)
    return (
      <Empty
        title="Aucun salon disponible"
        hint="Un administrateur peut t’inviter depuis Admin."
      />
    );
  return (
    <div className="md-split">
      <aside className="md-panel md-stack">
        <h2>Salons privés</h2>
        <select
          aria-label="Choisir un salon"
          value={current.id}
          onChange={(e) => pick(e.target.value)}
        >
          {team.channels.map((c) => (
            <option key={c.id} value={c.id}>
              # {c.name}
            </option>
          ))}
        </select>
        <details className="md-roster">
          <summary>Équipe du salon</summary>
          {team.staff
            .filter(
              (m) =>
                current.is_default ||
                m.role !== "moderator" ||
                current.members.includes(m.user_id),
            )
            .map((m) => (
              <div key={m.user_id}>
                <Avatar name={alias(m)} />
                <div>
                  <strong>{alias(m)}</strong>
                  <p>
                    {roles[m.role]} ·{" "}
                    {m.user_id === ctx.userId || m.presence_status === "online"
                      ? "En ligne"
                      : m.presence_status === "busy"
                        ? "Occupé"
                        : "Absent"}
                  </p>
                </div>
              </div>
            ))}
        </details>
      </aside>
      <Conversation key={current.id} ctx={ctx} room={current} />
    </div>
  );
}
function Conversation({ ctx, room }: { ctx: Context; room: Room }) {
  const { client, team } = ctx;
  const [body, edit] = useState("");
  const box = useRef<HTMLDivElement>(null),
    follow = useRef(true);
  const { value, fail, refresh } = useData(
    room.id,
    async () =>
      (
        await read<Msg[]>(
          client
            .from("moderation_messages")
            .select("id,body,sender_id,created_at")
            .eq("channel_id", room.id)
            .order("id", { ascending: false })
            .limit(150),
        )
      ).reverse(),
    9000,
  );
  const { run, pending, alert } = useAction(refresh);
  useEffect(() => {
    const feed = client
      .channel("hb-room-" + room.id)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "moderation_messages",
          filter: "channel_id=eq." + room.id,
        },
        () => {
          if (!document.hidden) void refresh();
        },
      )
      .subscribe();
    return () => {
      void client.removeChannel(feed);
    };
  }, [client, room.id, refresh]);
  useEffect(() => {
    if (follow.current && box.current)
      box.current.scrollTop = box.current.scrollHeight;
  }, [value]);
  return (
    <article className="md-panel md-stack">
      <h2>
        <I n="lock" /> {room.name}
      </h2>
      <div className="md-sub">
        {room.description || "Échanges réservés aux membres du salon."}
      </div>
      <div
        className="md-feed"
        ref={box}
        role="log"
        aria-label="Messages du salon"
        onScroll={(e) => {
          const el = e.currentTarget;
          follow.current =
            el.scrollHeight - el.scrollTop - el.clientHeight < 70;
        }}
      >
        {!value ? (
          <Wait retry={refresh} fail={fail} />
        ) : !value.length ? (
          <Empty title="Début de la conversation" />
        ) : (
          value.map((m) => (
            <div className="md-msg" key={m.id}>
              <Avatar name={staffName(team, m.sender_id)} />
              <div>
                <strong>{staffName(team, m.sender_id)}</strong>{" "}
                <time>{stamp(m.created_at)}</time>
                <p>{m.body}</p>
              </div>
            </div>
          ))
        )}
      </div>
      <form
        className="md-compose"
        onSubmit={(e) => {
          e.preventDefault();
          if (body.trim())
            void run(
              () =>
                read(
                  client.rpc("send_moderation_message", {
                    p_channel_id: room.id,
                    p_body: body.trim(),
                  }),
                ),
              () => {
                edit("");
                follow.current = true;
              },
            );
        }}
      >
        <textarea
          rows={2}
          placeholder={"Écrire dans #" + room.name + "…"}
          aria-label="Message à l’équipe"
          maxLength={4000}
          value={body}
          disabled={pending}
          onChange={(e) => edit(e.target.value)}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing &&
              window.matchMedia("(pointer:fine)").matches
            ) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
        />
        <button
          className="md-primary"
          disabled={pending || !body.trim()}
          aria-label="Envoyer le message"
        >
          <I n="send" />
        </button>
      </form>
      {alert}
    </article>
  );
}

type Meeting = {
  id: string;
  title: string;
  starts_at: string;
  minutes: number;
  agenda: string;
  meeting_url: string | null;
  cancelled: boolean;
  summary: string;
  updated_at: string;
};
const choices = { yes: "Présent", maybe: "Peut-être", no: "Absent" };
type Answer = {
  meeting_id: string;
  user_id: string;
  answer: keyof typeof choices;
};
function localDate(d: Date) {
  return new Date(+d - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
function safeLink(s: string | null) {
  if (!s || !/^https:\/\/[a-zA-Z0-9.-]+\/[^\s\\]+$/.test(s)) return null;
  try {
    const u = new URL(s);
    return u.protocol === "https:" &&
      u.hostname.includes(".") &&
      !u.username &&
      !u.password
      ? u
      : null;
  } catch {
    return null;
  }
}
function Agenda(ctx: Context) {
  const { client, me } = ctx,
    admin = me.role !== "moderator";
  const [history, past] = useState(false),
    [editing, edit] = useState<Meeting | "new" | null>(null);
  const { value, fail, refresh } = useData("meetings", async () => {
    const rows = await read<Meeting[]>(
      client
        .from("hb_staff_meetings")
        .select(
          "id,title,starts_at,minutes,agenda,meeting_url,cancelled,summary,updated_at",
        )
        .order("starts_at", { ascending: false })
        .limit(100),
    );
    const replies = rows.length
      ? await read<Answer[]>(
          client
            .from("hb_staff_rsvp")
            .select("meeting_id,user_id,answer")
            .in(
              "meeting_id",
              rows.map((m) => m.id),
            ),
        )
      : [];
    return { rows, replies, now: Date.now() };
  });
  const { run, pending, alert } = useAction(refresh);
  const visible =
    value?.rows.filter(
      (m) =>
        history ===
        (m.cancelled || +new Date(m.starts_at) + m.minutes * 60000 < value.now),
    ) ?? [];
  if (!history) visible.reverse();
  if (editing && admin)
    return (
      <MeetingForm
        key={editing === "new" ? "new" : editing.id}
        ctx={ctx}
        meeting={editing === "new" ? null : editing}
        close={() => edit(null)}
        refresh={refresh}
      />
    );
  return (
    <section className="md-stack">
      <div className="md-line">
        <div className="md-actions">
          <button aria-pressed={!history} onClick={() => past(false)}>
            À venir
          </button>
          <button aria-pressed={history} onClick={() => past(true)}>
            Historique
          </button>
        </div>
        {admin && (
          <button className="md-primary" onClick={() => edit("new")}>
            ＋ Planifier
          </button>
        )}
      </div>
      <p className="md-sub">
        Heures locales · {Intl.DateTimeFormat().resolvedOptions().timeZone} ·
        Agenda privé de l’équipe
      </p>
      {alert}
      {!value ? (
        <Wait retry={refresh} fail={fail} />
      ) : visible.length === 0 ? (
        <div className="md-panel">
          <Empty
            title={history ? "Aucune réunion passée" : "Aucune réunion prévue"}
            hint={
              admin && !history
                ? "Planifie un point d’équipe avec le lien d’appel de ton choix."
                : undefined
            }
          />
        </div>
      ) : (
        visible.map((m) => {
          const replies = value.replies.filter((r) => r.meeting_id === m.id);
          const date = new Date(m.starts_at);
          return (
            <article className="md-panel md-meet" key={m.id}>
              <div className="md-date">
                {date.toLocaleDateString("fr-FR", { month: "short" })}
                <strong>{date.getDate()}</strong>
              </div>
              <div className="md-stack">
                <div className="md-line">
                  <h2>{m.title}</h2>
                  {admin && !m.cancelled && (
                    <button onClick={() => edit(m)}>
                      {history ? "Compte rendu" : "Modifier"}
                    </button>
                  )}
                </div>
                <strong className="md-time">
                  {m.cancelled ? "Annulée · " : ""}
                  {date.toLocaleString("fr-FR", {
                    dateStyle: "full",
                    timeStyle: "short",
                  })}{" "}
                  · {m.minutes} min
                </strong>
                {m.agenda && (
                  <div className="md-text">
                    <strong>Ordre du jour</strong>
                    <p>{m.agenda}</p>
                  </div>
                )}
                {!history && (
                  <>
                    <MeetingLink link={m.meeting_url} desktop={ctx.desktop} />
                    <h3>Ta participation</h3>
                    <div className="md-actions">
                      {Object.entries(choices).map(([answer, label]) => (
                        <button
                          key={answer}
                          aria-pressed={replies.some(
                            (r) =>
                              r.user_id === me.user_id && r.answer === answer,
                          )}
                          disabled={pending}
                          onClick={() =>
                            void run(() =>
                              read(
                                client.from("hb_staff_rsvp").upsert(
                                  {
                                    meeting_id: m.id,
                                    user_id: me.user_id,
                                    answer,
                                  },
                                  { onConflict: "meeting_id,user_id" },
                                ),
                              ),
                            )
                          }
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </>
                )}
                {!!replies.length && (
                  <div className="md-sub">
                    {replies
                      .map(
                        (r) =>
                          staffName(ctx.team, r.user_id) +
                          " · " +
                          choices[r.answer],
                      )
                      .join("   /   ")}
                  </div>
                )}
                {m.summary && (
                  <div className="md-text">
                    <strong>Compte rendu</strong>
                    <p>{m.summary}</p>
                  </div>
                )}
              </div>
            </article>
          );
        })
      )}
    </section>
  );
}
function MeetingLink({
  link,
  desktop,
}: {
  link: string | null;
  desktop?: boolean;
}) {
  const [copied, set] = useState("Copier le lien"),
    url = safeLink(link);
  if (!url) return null;
  return (
    <div className="md-actions">
      {!desktop ? (
        <a
          className="md-primary"
          target="_blank"
          rel="noopener noreferrer"
          href={url.href}
        >
          Rejoindre sur {url.hostname} ↗
        </a>
      ) : (
        <input
          aria-label="Lien de réunion à ouvrir dans ton navigateur"
          value={url.href}
          readOnly
          onFocus={(e) => e.target.select()}
        />
      )}
      <button
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url.href);
            set("Lien copié");
          } catch {
            set("Copie manuelle");
            window.prompt("Copie le lien de réunion", url.href);
          }
        }}
      >
        {copied}
      </button>
    </div>
  );
}
function MeetingForm({
  ctx,
  meeting: m,
  close,
  refresh,
}: {
  ctx: Context;
  meeting: Meeting | null;
  close: () => void;
  refresh: () => Promise<void>;
}) {
  const { run, pending, alert } = useAction(refresh);
  const [defaultStart] = useState(() =>
    localDate(m ? new Date(m.starts_at) : new Date(Date.now() + 3600000)),
  );
  const [confirm, ask] = useState(false),
    [err, tell] = useState("");
  const after = () => close();
  const patch = (data: Record<string, unknown>) =>
    ctx.client
      .from("hb_staff_meetings")
      .update(data)
      .eq("id", m?.id)
      .eq("updated_at", m?.updated_at)
      .select("id")
      .single();
  return (
    <form
      className="md-panel md-stack"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const get = (k: string) => String(f.get(k) || "").trim(),
          link = get("link"),
          d = new Date(get("starts"));
        if (link && !safeLink(link))
          return tell(
            "Utilise un lien HTTPS complet avec le chemin de la réunion.",
          );
        if (!Number.isFinite(+d) || (!m && +d < Date.now()))
          return tell("Choisis un horaire à venir.");
        if (get("title").length < 2) return tell("Ajoute un titre.");
        const data = {
          title: get("title"),
          agenda: get("agenda"),
          starts_at: d.toISOString(),
          minutes: Number(get("minutes")),
          meeting_url: link || null,
        };
        tell("");
        void run(
          () =>
            read(
              m
                ? patch({ ...data, summary: get("summary") })
                : ctx.client.from("hb_staff_meetings").insert(data),
            ),
          after,
        );
      }}
    >
      <h2>{m ? "Modifier la réunion" : "Planifier une réunion"}</h2>
      <label>
        Titre
        <input
          name="title"
          defaultValue={m?.title}
          placeholder="Point de modération"
          required
          minLength={2}
          maxLength={96}
        />
      </label>
      <div className="md-fields">
        <label>
          Date et heure locales
          <input
            name="starts"
            type="datetime-local"
            required
            defaultValue={defaultStart}
          />
        </label>
        <label>
          Durée
          <select name="minutes" defaultValue={m?.minutes || 30}>
            {[15, 30, 45, 60, 90, 120].map((n) => (
              <option key={n} value={n}>
                {n} minutes
              </option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Lien d’appel facultatif
        <input
          name="link"
          defaultValue={m?.meeting_url || ""}
          type="url"
          maxLength={1200}
          placeholder="https://meet.google.com/…"
        />
      </label>
      <label>
        Ordre du jour
        <textarea
          name="agenda"
          rows={4}
          defaultValue={m?.agenda}
          maxLength={2400}
        />
      </label>
      {m && (
        <label>
          Compte rendu
          <textarea
            name="summary"
            rows={5}
            defaultValue={m.summary}
            maxLength={4000}
          />
        </label>
      )}
      {err && (
        <p role="alert" className="md-error">
          {err}
        </p>
      )}
      {alert}
      <div className="md-line">
        <button type="button" disabled={pending} onClick={close}>
          Retour
        </button>
        <button disabled={pending || confirm} className="md-primary">
          {m ? "Enregistrer" : "Créer la réunion"}
        </button>
      </div>
      {m &&
        (confirm ? (
          <div className="md-actions">
            <button type="button" onClick={() => ask(false)}>
              Conserver
            </button>
            <button
              type="button"
              className="md-danger"
              disabled={pending}
              onClick={() =>
                void run(() => read(patch({ cancelled: true })), after)
              }
            >
              Confirmer l’annulation
            </button>
          </div>
        ) : (
          <button type="button" disabled={pending} onClick={() => ask(true)}>
            Annuler cette réunion
          </button>
        ))}
    </form>
  );
}

type EventLog = {
  id: number;
  actor_id: string;
  entity_id: string;
  action: string;
  entity_type: string;
  created_at: string;
};
const entities: Record<string, string> = {
  staff_meeting: "Réunion",
  moderation_sanction: "Sanction",
  user_report: "Signalement",
  moderation_channel: "Salon",
  support_ticket: "Ticket",
  admin_user: "Rôle",
};
const actions: Record<string, string> = {
  create: "Création",
  update: "Modification",
  cancel: "Annulation",
  apply_sanction: "Application",
  revoke_sanction: "Levée",
  delete: "Suppression",
  assign: "Attribution",
  set_role: "Changement de rôle",
};
function History({ client, team }: Context) {
  const { value, fail, refresh } = useData("audit", () =>
    read<EventLog[]>(
      client
        .from("admin_audit_log")
        .select("id,actor_id,entity_id,action,entity_type,created_at")
        .order("created_at", { ascending: false })
        .limit(150),
    ),
  );
  return (
    <article className="md-panel md-stack">
      <div className="md-line">
        <h2>Journal des actions</h2>
        <button aria-label="Actualiser le journal" onClick={refresh}>
          <I n="refresh" />
        </button>
      </div>
      <p className="md-sub">
        Les 150 dernières opérations de l’équipe, de la plus récente à la plus
        ancienne.
      </p>
      {!value ? (
        <Wait fail={fail} retry={refresh} />
      ) : !value.length ? (
        <Empty title="Aucune action enregistrée" />
      ) : (
        value.map((row) => (
          <div key={row.id} className="md-event">
            <Avatar name={staffName(team, row.actor_id)} />
            <div>
              <strong>
                {entities[row.entity_type] ||
                  row.entity_type.replace(/_/g, " ")}{" "}
                · {actions[row.action] || row.action.replace(/_/g, " ")}
              </strong>
              <p>
                {staffName(team, row.actor_id)} · #
                {String(row.entity_id ?? row.id).slice(0, 8)}
              </p>
            </div>
            <time>{stamp(row.created_at)}</time>
          </div>
        ))
      )}
    </article>
  );
}

const activeTickets = ["open", "in_progress", "waiting_user"];
const ideaStates = {
  pending: "À valider",
  open: "Aux votes",
  planned: "Prévue",
  done: "Réalisée",
  declined: "Refusée",
};
type IdeaState = keyof typeof ideaStates;
type StaffIdea = {
  id: string;
  title: string;
  detail: string;
  state: IdeaState;
  version: number;
  votes: number;
  topic: string;
  date: string;
  reason?: string;
};
function Ideas({ client, userId }: Context) {
  const [filter, change] = useState<IdeaState>("pending");
  const [page, turn] = useState(0);
  const [notice, tell] = useState("");
  const { value, fail, refresh } = useData(
    ["ideas", userId, filter, page].join("-"),
    () =>
      read<{ items: StaffIdea[]; total: number }>(
        client.rpc("hb_beta_list_v37", {
          p_scope: "staff",
          p_filter: filter,
          p_search: "",
          p_sort: "recent",
          p_page: page,
        }),
      ),
  );
  return (
    <section className="md-ideas">
      <div className="md-idea-line">
        <div>
          <small>CENTRE DE BÊTA</small>
          <h2>Suggestions {value && "· " + value.total}</h2>
        </div>
        <select
          aria-label="État des suggestions"
          value={filter}
          onChange={(e) => {
            turn(0);
            tell("");
            change(e.target.value as IdeaState);
          }}
        >
          {Object.entries(ideaStates).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        <button onClick={refresh}>Actualiser</button>
      </div>
      <p>
        Vérifie que le titre et le texte ne contiennent ni pseudo ni information
        personnelle. La publication les rend visibles aux joueurs connectés et
        ouvre le vote. Les bugs restent dans les tickets privés.
      </p>
      {notice && <strong role="status">{notice}</strong>}
      {!value ? (
        <Wait fail={fail} retry={refresh} />
      ) : value.items.length === 0 ? (
        <Empty title="Aucune suggestion sur cette page" />
      ) : (
        value.items.map((item) => (
          <IdeaReview
            key={item.id + "-" + item.version}
            item={item}
            client={client}
            refresh={refresh}
            tell={tell}
          />
        ))
      )}
      {(page > 0 || (value && value.total > 12)) && (
        <div className="md-idea-line">
          <button disabled={!page} onClick={() => turn(page - 1)}>
            Précédente
          </button>
          Page {page + 1}
          <button
            disabled={!value || value.total <= (page + 1) * 12}
            onClick={() => turn(page + 1)}
          >
            Suivante
          </button>
        </div>
      )}
    </section>
  );
}
function IdeaReview({
  item,
  client,
  refresh,
  tell,
}: {
  item: StaffIdea;
  client: Context["client"];
  refresh: () => Promise<void>;
  tell: (s: string) => void;
}) {
  const { run, pending, alert } = useAction(refresh);
  const [target, choose] = useState<IdeaState | null>(null);
  const [reason, write] = useState("");
  const published = item.state !== "pending" && item.state !== "declined";
  const actions: Partial<Record<IdeaState, string>> = {
    open: published ? "Rouvrir le vote" : "Publier et ouvrir le vote",
    ...(published
      ? { planned: "Marquer comme prévue", done: "Marquer comme réalisée" }
      : {}),
    declined: published ? "Retirer de la liste" : "Refuser",
  };
  return (
    <article className="md-panel md-idea-card">
      <small>
        {item.topic} · {stamp(item.date)}{" "}
        {published &&
          "· " + item.votes + " vote" + (item.votes === 1 ? "" : "s")}
      </small>
      <h3>{item.title}</h3>
      <p>{item.detail}</p>
      {item.reason && (
        <p>
          <b>Motif privé</b> · {item.reason}
        </p>
      )}
      {alert}
      {!target ? (
        <div className="md-idea-line">
          {Object.entries(actions).map(
            ([state, label]) =>
              state !== item.state && (
                <button
                  className={state === "open" ? "md-primary" : ""}
                  key={state}
                  onClick={() => {
                    tell("");
                    choose(state as IdeaState);
                  }}
                >
                  {label}
                </button>
              ),
          )}
        </div>
      ) : (
        <div className="md-idea-decision">
          {target === "declined" ? (
            <label>
              Motif privé pour l’auteur
              <textarea
                maxLength={300}
                value={reason}
                onChange={(e) => write(e.target.value)}
                placeholder="Explique ta décision en quelques mots."
              />
            </label>
          ) : (
            <strong>
              {target === "open"
                ? "Publier cette idée sans nom d’auteur et ouvrir les votes ?"
                : "Changer le statut et clôturer les votes ? L’idée restera visible."}
            </strong>
          )}
          <div className="md-idea-line">
            <button
              className="md-primary"
              disabled={
                pending || (target === "declined" && reason.trim().length < 3)
              }
              onClick={() =>
                run(
                  () =>
                    read(
                      client.rpc("hb_beta_decide_v37", {
                        p_id: item.id,
                        p_version: item.version,
                        p_state: target,
                        p_reason: target === "declined" ? reason.trim() : "",
                      }),
                    ),
                  () => {
                    tell("Décision enregistrée · " + ideaStates[target]);
                    choose(null);
                  },
                )
              }
            >
              Confirmer
            </button>
            <button disabled={pending} onClick={() => choose(null)}>
              Annuler
            </button>
          </div>
        </div>
      )}
    </article>
  );
}

const ticketStates = {
  open: "Ouvert",
  in_progress: "En cours",
  waiting_user: "En attente du joueur",
  resolved: "Résolu",
  closed: "Fermé",
};
const ticketLevels = {
  low: "Basse",
  normal: "Normale",
  high: "Haute",
  urgent: "Urgente",
};
const categories = {
  account: "Compte",
  payment: "Paiement",
  technical: "Technique",
  moderation: "Modération",
  shop: "Boutique",
  other: "Autre",
};
type Ticket = {
  id: number;
  user_id: string;
  subject: string;
  category: keyof typeof categories;
  status: keyof typeof ticketStates;
  priority: keyof typeof ticketLevels;
  assigned_to: string | null;
  created_at: string;
  updated_at: string;
};
type TicketMessage = {
  id: number;
  sender_id: string;
  sender_kind: "staff" | "user";
  body: string;
  created_at: string;
};
type Reload = () => Promise<void>;

// Only mounted behind the staff check. Re-read through RLS, never render a change payload directly.
function useTicketFeed(
  client: SupabaseClient,
  key: string,
  reload: Reload,
  ticketId?: number,
) {
  useEffect(() => {
    const target =
      ticketId === undefined
        ? { table: "support_tickets" }
        : {
            table: "support_ticket_messages",
            filter: "ticket_id=eq." + ticketId,
          };
    const channel = client
      .channel("hb-support-" + key)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          ...target,
        },
        () => {
          if (!document.hidden) void reload();
        },
      )
      .subscribe();
    return () => {
      void client.removeChannel(channel);
    };
  }, [client, key, ticketId, reload]);
}

function Tickets(ctx: Context & { recount: Reload }) {
  const { client, userId, recount } = ctx;
  const [filter, pick] = useState("active"),
    [page, setPage] = useState(0),
    [selected, select] = useState<number | null>(null);
  const size = 40;
  const { value, fail, refresh } = useData(
    [userId, filter, page].join(":"),
    async () => {
      let query = client
        .from("support_tickets")
        .select(
          "id,user_id,subject,category,status,priority,assigned_to,created_at,updated_at",
        )
        .in(
          "status",
          filter === "archive" ? ["resolved", "closed"] : activeTickets,
        );
      if (filter === "mine") query = query.eq("assigned_to", userId);
      if (filter === "unassigned") query = query.is("assigned_to", null);
      if (filter === "waiting") query = query.eq("status", "waiting_user");
      const result = await read<Ticket[]>(
        query
          .order("updated_at", { ascending: false })
          .order("id", { ascending: false })
          .range(page * size, (page + 1) * size),
      );
      const rows = result.slice(0, size);
      const ids = [...new Set(rows.map((t) => t.user_id))];
      const people = ids.length
        ? await read<Profile[]>(
            client
              .from("profiles")
              .select("id,display_name,username")
              .in("id", ids),
          ).catch(() => [])
        : [];
      return { rows, people, hasNext: result.length > size };
    },
    15000,
  );
  useTicketFeed(client, "list-" + userId, refresh);
  const reload = useCallback(async () => {
    await Promise.all([refresh(), recount()]);
  }, [refresh, recount]);
  const current = value?.rows.find((t) => t.id === selected);
  const player = (row: Ticket) => {
    const profile = value?.people.find((p) => p.id === row.user_id);
    return profile?.username
      ? "@" + profile.username
      : profile?.display_name || "Joueur";
  };
  function changePage(n: number) {
    select(null);
    setPage(n);
  }
  return (
    <div className={"md-split md-tickets" + (current ? " md-focus" : "")}>
      <aside className="md-panel md-stack">
        <div className="md-line">
          <h2>Tickets du support</h2>
          <button aria-label="Actualiser les tickets" onClick={reload}>
            <I n="refresh" />
          </button>
        </div>
        <select
          aria-label="Filtrer les tickets"
          value={filter}
          onChange={(e) => {
            pick(e.target.value);
            changePage(0);
          }}
        >
          <Options
            items={{
              active: "Tous les tickets actifs",
              unassigned: "Non attribués",
              mine: "Mes tickets actifs",
              waiting: "En attente du joueur",
              archive: "Résolus et fermés",
            }}
          />
        </select>
        {!value ? (
          <Wait retry={reload} fail={fail} />
        ) : !value.rows.length ? (
          <Empty title="Aucun ticket" hint="Aucune demande dans cette liste." />
        ) : (
          <div className="md-list">
            {value.rows.map((t) => (
              <button
                key={t.id}
                className="md-row"
                aria-pressed={t.id === selected}
                onClick={() => {
                  select(t.id);
                  if (window.innerWidth <= 820)
                    document
                      .querySelector(".md-desk nav")
                      ?.scrollIntoView?.({ block: "start" });
                }}
              >
                <span className="md-line">
                  <b
                    className={
                      "md-tag " +
                      (t.priority === "urgent" ? "critical" : t.priority)
                    }
                  >
                    #{t.id} · {categories[t.category]}
                  </b>
                  <time dateTime={t.updated_at}>{stamp(t.updated_at)}</time>
                </span>
                <strong>{t.subject}</strong>
                <span className="md-trim">
                  {player(t)} · {ticketStates[t.status]}
                </span>
                <span className="md-trim">
                  {ticketLevels[t.priority]} ·{" "}
                  {t.assigned_to
                    ? staffName(ctx.team, t.assigned_to)
                    : "Non attribué"}
                </span>
              </button>
            ))}
          </div>
        )}
        {(page > 0 || value?.hasNext) && (
          <div className="md-line">
            <button disabled={!page} onClick={() => changePage(page - 1)}>
              Précédente
            </button>
            <span>{page + 1}</span>
            <button
              disabled={!value?.hasNext}
              onClick={() => changePage(page + 1)}
            >
              Suivante
            </button>
          </div>
        )}
      </aside>
      <article className="md-panel md-stack">
        {current ? (
          <>
            <button className="md-back" onClick={() => select(null)}>
              <I n="back" /> Tous les tickets
            </button>
            <TicketThread
              key={current.id}
              row={current}
              player={player(current)}
              ctx={ctx}
              reload={reload}
            />
          </>
        ) : (
          <Empty
            title="Sélectionne un ticket"
            hint="Ouvre une demande pour lire les messages et répondre au joueur."
          />
        )}
      </article>
    </div>
  );
}

function TicketThread({
  ctx,
  row,
  player,
  reload,
}: {
  ctx: Context;
  row: Ticket;
  player: string;
  reload: Reload;
}) {
  const { client, team, userId } = ctx,
    { id } = row;
  const active = activeTickets.includes(row.status);
  const [body, edit] = useState("");
  const box = useRef<HTMLDivElement>(null),
    follow = useRef(true);
  const [before, setBefore] = useState<number[]>([]);
  const [archive, confirmArchive] = useState<{
    status: "resolved" | "closed";
    priority: string;
    member: string;
    version: string;
  } | null>(null);
  const cursor = before[before.length - 1];
  const { value, fail, refresh } = useData(
    [id, cursor].join(":"),
    async () => {
      let q = client
        .from("support_ticket_messages")
        .select("id,sender_kind,sender_id,body,created_at")
        .eq("ticket_id", id);
      if (cursor) q = q.lt("id", cursor);
      const batch = await read<TicketMessage[]>(
        q.order("id", { ascending: false }).limit(81),
      );
      return {
        messages: batch.slice(0, 80).reverse(),
        older: batch.length > 80,
      };
    },
    12000,
  );
  useTicketFeed(client, "thread-" + userId + "-" + id, refresh, id);
  const { run, pending, alert } = useAction(async () => {
    await Promise.all([refresh(), reload()]);
  });
  useEffect(() => {
    if (box.current && follow.current)
      box.current.scrollTop = box.current.scrollHeight;
  }, [value]);
  const change = (patch: {
    p_assigned_to?: string;
    p_status?: string;
    p_priority?: string;
  }) => {
    void run(() =>
      read(
        client.rpc("admin_update_support_ticket", {
          p_ticket_id: id,
          ...patch,
        }),
      ),
    );
  };
  return (
    <>
      <div className="md-line">
        <small>
          TICKET #{id} · {categories[row.category]}
        </small>
        <span className="md-tag">{ticketStates[row.status]}</span>
      </div>
      <div>
        <h2>{row.subject}</h2>
        <p className="md-sub">
          {player} · Ouvert le {stamp(row.created_at)}
        </p>
      </div>
      <div className="md-line">
        <span className="md-sub">
          {row.assigned_to
            ? "Suivi par " + staffName(team, row.assigned_to)
            : "Non attribué"}{" "}
          · Priorité {ticketLevels[row.priority].toLowerCase()}
        </span>
        {active && row.assigned_to !== userId && (
          <button
            disabled={pending}
            onClick={() =>
              change({
                p_assigned_to: userId,
                ...(row.status === "open" ? { p_status: "in_progress" } : {}),
              })
            }
          >
            {row.assigned_to ? "Reprendre" : "Prendre en charge"}
          </button>
        )}
        {!active && (
          <button
            disabled={pending}
            onClick={() => change({ p_status: "open" })}
          >
            Rouvrir le ticket
          </button>
        )}
      </div>
      <div className="md-divider" />
      <div className="md-line">
        <h3>Échanges avec le joueur</h3>
        <button aria-label="Actualiser les messages" onClick={refresh}>
          <I n="refresh" />
        </button>
      </div>
      {(value?.older || cursor) && (
        <div className="md-actions">
          {value?.older && (
            <button
              onClick={() => {
                follow.current = true;
                setBefore([...before, value.messages[0].id]);
              }}
            >
              Plus anciens
            </button>
          )}
          {cursor && (
            <button
              onClick={() => {
                follow.current = true;
                setBefore(before.slice(0, -1));
              }}
            >
              Plus récents
            </button>
          )}
          {cursor && (
            <button
              onClick={() => {
                follow.current = true;
                setBefore([]);
              }}
            >
              Derniers messages
            </button>
          )}
        </div>
      )}
      <div
        className="md-feed md-ticket-feed"
        role="log"
        aria-label="Messages du ticket"
        ref={box}
        onScroll={(e) => {
          const el = e.currentTarget;
          follow.current =
            el.scrollHeight - el.scrollTop - el.clientHeight < 60;
        }}
      >
        {!value ? (
          <Wait fail={fail} retry={refresh} />
        ) : !value.messages.length ? (
          <Empty title="Aucun message" />
        ) : (
          value.messages.map((m) => {
            const staff = m.sender_kind === "staff";
            const who = staff ? staffName(team, m.sender_id) : player;
            return (
              <div
                key={m.id}
                className={"md-msg" + (staff ? " md-from-staff" : "")}
              >
                <Avatar name={who} />
                <div>
                  <strong>{who}</strong>
                  {staff && <span className="md-tag">Équipe</span>}
                  <time dateTime={m.created_at}>{stamp(m.created_at)}</time>
                  <p>{m.body}</p>
                </div>
              </div>
            );
          })
        )}
      </div>
      {alert}
      {active && row.user_id === userId && (
        <p className="md-sub">
          Pour répondre à ta propre demande, ouvre le support côté joueur.
        </p>
      )}
      {active && row.user_id !== userId && !cursor && (
        <form
          className="md-stack md-ticket-reply"
          onSubmit={(e) => {
            e.preventDefault();
            const text = body.trim();
            if (!text || pending || !value) return;
            void run(
              () =>
                read(
                  client.rpc("send_support_ticket_message", {
                    p_ticket_id: id,
                    p_body: text,
                  }),
                ),
              () => {
                follow.current = true;
                edit("");
              },
            );
          }}
        >
          <label>
            Réponse visible par {player}
            <textarea
              disabled={pending}
              maxLength={5000}
              value={body}
              rows={3}
              onChange={(e) => edit(e.target.value)}
              placeholder="Écris ta réponse au joueur…"
            />
          </label>
          <div className="md-line">
            <span className="md-sub">{body.length} / 5 000</span>
            <button
              className="md-primary"
              disabled={pending || !value || !body.trim()}
            >
              <I n="send" />
              Envoyer la réponse
            </button>
          </div>
        </form>
      )}
      {active && (
        <details className="md-ticket-tools">
          <summary>État, priorité et attribution</summary>
          <form
            className="md-fields"
            key={[row.status, row.priority, row.assigned_to].join("-")}
            onChange={() => confirmArchive(null)}
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              const status = String(
                  data.get("status"),
                ) as keyof typeof ticketStates,
                priority = String(data.get("priority")),
                member = String(data.get("member") || "");
              if (
                status === row.status &&
                priority === row.priority &&
                (!member || member === row.assigned_to)
              )
                return;
              if (status === "closed" || status === "resolved") {
                confirmArchive({
                  status,
                  priority,
                  member,
                  version: row.updated_at,
                });
                return;
              }
              confirmArchive(null);
              change({
                ...(status !== row.status ? { p_status: status } : {}),
                ...(priority !== row.priority ? { p_priority: priority } : {}),
                ...(member && member !== row.assigned_to
                  ? { p_assigned_to: member }
                  : {}),
              });
            }}
          >
            <label>
              État
              <select name="status" defaultValue={row.status}>
                <Options items={ticketStates} />
              </select>
            </label>
            <label>
              Priorité
              <select name="priority" defaultValue={row.priority}>
                <Options items={ticketLevels} />
              </select>
            </label>
            <label>
              Responsable
              <select name="member" defaultValue={row.assigned_to || ""}>
                {!team.staff.some((m) => m.user_id === row.assigned_to) && (
                  <option value="">
                    {row.assigned_to ? "Ancien membre" : "Non attribué"}
                  </option>
                )}
                {team.staff.map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {alias(m)}
                  </option>
                ))}
              </select>
            </label>
            <button disabled={pending}>Enregistrer</button>
          </form>
          {archive && (
            <div className="md-text md-stack" role="alert">
              {archive.version !== row.updated_at ? (
                <p>
                  Le ticket a changé. Vérifie les derniers messages avant de
                  l’archiver.
                </p>
              ) : (
                <>
                  <p>
                    Archiver le ticket #{id} comme «{" "}
                    {ticketStates[archive.status]} » ? Le fil passera en lecture
                    seule et le joueur pourra créer un nouveau ticket.
                    {body.trim() ? " Ta réponse non envoyée sera perdue." : ""}
                  </p>
                  <div className="md-actions">
                    <button
                      disabled={pending}
                      onClick={() => confirmArchive(null)}
                    >
                      Annuler
                    </button>
                    <button
                      className="md-danger"
                      disabled={pending}
                      onClick={() => {
                        const { status, priority, member } = archive;
                        change({
                          p_status: status,
                          ...(priority !== row.priority
                            ? { p_priority: priority }
                            : {}),
                          ...(member && member !== row.assigned_to
                            ? { p_assigned_to: member }
                            : {}),
                        });
                        confirmArchive(null);
                      }}
                    >
                      Confirmer l’archivage
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </details>
      )}
    </>
  );
}
