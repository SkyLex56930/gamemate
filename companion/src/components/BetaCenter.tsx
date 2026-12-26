import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { version } from "../../package.json";
import { supabase } from "../lib/supabase";
import { Icon } from "./Icon";
import "./BetaCenter.css";

const states = {
  pending: "En validation",
  open: "Aux votes",
  planned: "Prévue",
  done: "Réalisée",
  declined: "Refusée",
  withdrawn: "Retirée",
};
type Idea = {
  id: string;
  title: string;
  topic: string;
  detail: string;
  date: string;
  version: number;
  state: keyof typeof states;
  votes: number;
  mine: boolean;
  voted: boolean;
  reason?: string;
};
type Board = { total: number; items: Idea[] };
type Props = { user: string; support: (id: number) => void };
type FormKind = "idea" | "bug";
const topics = ["Companion", "Squads", "Messages", "Vocal", "Profil", "Autre"];
const dateFormat = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" });

export default function BetaCenter({ user, support }: Props) {
  const [scope, setScope] = useState<"board" | "mine">("board");
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState("votes");
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [data, setData] = useState<Board | null>(null);
  const [fail, setFail] = useState(false);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [withdraw, setWithdraw] = useState<Idea | null>(null);
  const [form, setForm] = useState<FormKind | null>(null);
  const seq = useRef(0),
    lock = useRef(false);
  useEffect(() => {
    const timer = setTimeout(() => {
      setTerm(search.trim());
      setPage(0);
    }, 260);
    return () => clearTimeout(timer);
  }, [search]);
  const load = useCallback(async () => {
    const n = ++seq.current;
    try {
      const { data: result, error } = await supabase.rpc("hb_beta_list_v37", {
        p_scope: scope,
        p_sort: scope === "mine" ? "recent" : sort,
        p_filter: filter,
        p_search: term,
        p_page: page,
      });
      if (error || !result) throw error;
      if (n === seq.current) {
        setData(result);
        setFail(false);
      }
    } catch {
      if (n === seq.current) {
        setData(null);
        setFail(true);
      }
    }
  }, [scope, filter, sort, term, page]);
  useEffect(() => {
    setData(null);
    setFail(false);
    setWithdraw(null);
    const refresh = () => {
      if (!document.hidden) void load();
    };
    void load();
    const timer = setInterval(refresh, 45000);
    window.addEventListener("focus", refresh);
    return () => {
      ++seq.current;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [load]);
  function switchTab(mine: boolean) {
    setNotice("");
    setWithdraw(null);
    setPage(0);
    setSearch("");
    setTerm("");
    setFilter("all");
    setScope(mine ? "mine" : "board");
  }
  async function act(idea: Idea, remove = false) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setNotice("");
    try {
      const { error } = remove
        ? await supabase.rpc("hb_beta_decide_v37", {
            p_id: idea.id,
            p_state: "withdrawn",
            p_reason: "",
            p_version: idea.version,
          })
        : await supabase.rpc("hb_beta_vote_v37", { p_id: idea.id, p_support: !idea.voted });
      if (error) throw error;
      if (remove) setNotice("Idée retirée. Elle reste dans ton historique privé.");
    } catch {
      setNotice("Impossible de confirmer cette action. Vérifie le statut de l’idée et réessaie.");
    } finally {
      setWithdraw(null);
      await load();
      setBusy(false);
      lock.current = false;
    }
  }
  const mine = scope === "mine";
  const filtered = term !== "" || filter !== "all";
  return (
    <section className="bt-center">
      <header className="bt-hero">
        <div className="bt-kicker">
          <Icon name="flask" size={16} /> HUSHBACK · BÊTA WINDOWS
        </div>
        <h1>À toi de jouer</h1>
        <p>Propose une idée, vote ou signale un bug en privé.</p>
        <div className="bt-row">
          <button className="bt-main" onClick={() => setForm("idea")}>
            <Icon name="plus" size={18} />
            Proposer une idée
          </button>
          <button onClick={() => setForm("bug")}>
            <Icon name="life-buoy" size={17} />
            Signaler un bug
          </button>
        </div>
      </header>
      <div className="bt-tools">
        <div className="bt-tabs">
          <button aria-pressed={!mine} onClick={() => switchTab(false)}>
            <Icon name="users" size={17} />
            Communauté
          </button>
          <button aria-pressed={mine} onClick={() => switchTab(true)}>
            <Icon name="lock" size={15} />
            Mes idées
          </button>
        </div>
        <label className="bt-search">
          <Icon name="search" size={16} />
          <input
            aria-label="Rechercher une idée"
            type="search"
            placeholder="Rechercher une idée…"
            value={search}
            maxLength={80}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <button aria-label="Actualiser les idées" title="Actualiser" onClick={() => void load()}>
          <Icon name="refresh" size={16} />
        </button>
      </div>
      <div className="bt-filters">
        <h2>
          {mine ? "Mes propositions" : "Idées des joueurs"} {data && <span>{data.total}</span>}
        </h2>
        <select
          aria-label="Statut des idées"
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value);
            setPage(0);
          }}
        >
          <option value="all">Tous les statuts</option>
          {Object.entries(states).map(
            ([v, label]) =>
              (mine || ["open", "planned", "done"].includes(v)) && (
                <option key={v} value={v}>
                  {label}
                </option>
              ),
          )}
        </select>
        {!mine && (
          <select
            aria-label="Trier les idées"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(0);
            }}
          >
            <option value="votes">Plus de votes</option>
            <option value="recent">Plus récentes</option>
          </select>
        )}
      </div>
      {notice && (
        <p className="bt-notice" role="status">
          {notice}
        </p>
      )}
      {fail ? (
        <div className="bt-empty" role="alert">
          Impossible de charger les idées.<button onClick={() => void load()}>Réessayer</button>
        </div>
      ) : !data ? (
        <p role="status">Chargement des idées…</p>
      ) : !data.items.length ? (
        <div className="bt-empty">
          <span>
            <Icon name={filtered ? "search" : "sparkles"} size={28} />
          </span>
          <h2>
            {page || filtered
              ? "Aucune idée trouvée"
              : mine
                ? "Tu n’as pas encore proposé d’idée"
                : "Quelle serait ta première amélioration ?"}
          </h2>
          <p>
            {page || filtered
              ? "Essaie un autre mot ou change les filtres."
              : "Une fois validée, ton idée apparaît ici sans ton pseudo. Les joueurs peuvent alors voter."}
          </p>
          {page || filtered ? (
            <button onClick={() => switchTab(mine)}>Réinitialiser</button>
          ) : (
            <button onClick={() => setForm("idea")}>
              <Icon name="plus" size={16} />
              Écrire une idée
            </button>
          )}
        </div>
      ) : (
        <div className="bt-list">
          {data.items.map((item) => {
            const canVote = !item.mine && item.state === "open";
            const count = item.votes === 1 ? "1 vote" : item.votes + " votes";
            return (
              <article className="bt-card" key={item.id}>
                {canVote ? (
                  <button
                    className="bt-vote"
                    aria-label={
                      (item.voted ? "Retirer mon vote pour " : "Voter pour ") + item.title + " · " + count
                    }
                    disabled={busy}
                    aria-pressed={item.voted}
                    onClick={() => void act(item)}
                  >
                    <Icon name={item.voted ? "check" : "chevron-up"} size={19} />
                    <strong>{item.votes}</strong>
                    {item.voted ? "Voté" : "Voter"}
                  </button>
                ) : (
                  <div className="bt-tally">
                    <Icon
                      name={item.state === "pending" ? "clock" : item.state === "done" ? "check" : "lock"}
                      size={18}
                    />
                    {item.state === "pending" ? "En attente" : count}
                  </div>
                )}
                <div>
                  <div className="bt-meta">
                    <b data-state={item.state}>{states[item.state]}</b>
                    <span>{item.topic}</span>
                    <time dateTime={item.date}>{dateFormat.format(new Date(item.date))}</time>
                    {!mine && item.mine && <span>Ton idée</span>}
                  </div>
                  <h3>{item.title}</h3>
                  <p>{item.detail}</p>
                  {mine && item.reason && (
                    <p className="bt-note">
                      <b>Réponse privée de l’équipe</b>
                      <br />
                      {item.reason}
                    </p>
                  )}
                  {mine &&
                    ["pending", "open", "planned"].includes(item.state) &&
                    (withdraw?.id === item.id ? (
                      <div className="bt-row">
                        <span>Retirer définitivement cette idée ?</span>
                        <button disabled={busy} onClick={() => void act(withdraw, true)}>
                          Confirmer le retrait
                        </button>
                        <button disabled={busy} onClick={() => setWithdraw(null)}>
                          Annuler
                        </button>
                      </div>
                    ) : (
                      <button className="bt-link" onClick={() => setWithdraw(item)}>
                        Retirer mon idée
                      </button>
                    ))}
                </div>
              </article>
            );
          })}
        </div>
      )}
      {data && (page > 0 || data.total > 12) && (
        <div className="bt-row">
          <button disabled={page === 0} onClick={() => setPage(page - 1)}>
            Précédente
          </button>
          Page {page + 1}
          <button disabled={data.total <= (page + 1) * 12} onClick={() => setPage(page + 1)}>
            Suivante
          </button>
        </div>
      )}
      <footer>
        <Icon name="shield" size={16} />
        {mine
          ? "Seuls toi et l’équipe voyez tes idées en attente ou refusées."
          : "La modération valide chaque idée avant publication. Ton vote reste privé."}
      </footer>
      {form && (
        <Compose
          kind={form}
          user={user}
          support={support}
          close={() => setForm(null)}
          posted={() => {
            setForm(null);
            switchTab(true);
            setNotice("Idée envoyée à la modération. Tu peux suivre son statut ici.");
            void load();
          }}
        />
      )}
    </section>
  );
}

function Compose({
  kind,
  user,
  support,
  close,
  posted,
}: Props & { kind: FormKind; close: () => void; posted: () => void }) {
  const bug = kind === "bug";
  const dialog = useRef<HTMLDialogElement>(null);
  const [topic, pick] = useState(topics[0]);
  const [title, name] = useState("");
  const [detail, describe] = useState("");
  const [steps, explain] = useState("");
  const [expected, expect] = useState("");
  const [error, warn] = useState("");
  const [busy, wait] = useState(false);
  const [ticket, select] = useState<{ id: number; subject: string } | null>(null);
  const [status, setStatus] = useState<"checking" | "ready" | "failed">(bug ? "checking" : "ready");
  const lock = useRef(false);
  const lookup = useCallback(async () => {
    setStatus("checking");
    try {
      const { data, error } = await supabase
        .from("support_tickets")
        .select("id,subject")
        .eq("user_id", user)
        .in("status", ["open", "in_progress", "waiting_user"])
        .limit(1);
      if (error) throw error;
      select(data?.[0] ?? null);
      setStatus("ready");
    } catch {
      setStatus("failed");
    }
  }, [user]);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    if (bug) void lookup();
    return () => el.close();
  }, [bug, lookup]);
  const valid = title.trim().length >= 5 && detail.trim().length >= 15 && (!bug || steps.trim().length >= 3);
  async function send(e: FormEvent) {
    e.preventDefault();
    if (lock.current || status !== "ready" || !valid) return;
    lock.current = true;
    wait(true);
    warn("");
    try {
      if (!bug) {
        const { error } = await supabase.rpc("hb_beta_submit_v37", {
          p_title: title.trim(),
          p_topic: topic,
          p_detail: detail.trim(),
        });
        if (error) throw error;
        posted();
      } else {
        const subject = "[Bêta] " + title.trim();
        const body = [
          "HUSHBACK Windows " + version + " · " + topic,
          "Étapes\n" + steps.trim(),
          "Problème observé\n" + detail.trim(),
          expected.trim() && "Résultat attendu\n" + expected.trim(),
        ]
          .filter(Boolean)
          .join("\n\n");
        const { error, data } = ticket
          ? await supabase.rpc("send_support_ticket_message", {
              p_ticket_id: ticket.id,
              p_body: subject + "\n\n" + body,
            })
          : await supabase.rpc("create_support_ticket", {
              p_category: "technical",
              p_subject: subject,
              p_body: body,
            });
        if (error) throw error;
        support(ticket?.id ?? Number(data));
      }
    } catch (e) {
      const x = e as { message?: string; code?: string };
      if (bug) {
        warn(
          x?.code === "23505" || x?.message === "ticket_closed"
            ? "Le ticket actif a changé. Vérifie la destination avant de confirmer."
            : "Envoi non confirmé. Vérifie ton ticket avant de réessayer.",
        );
        await lookup();
      } else {
        const messages: Record<string, string> = {
          not_allowed: "Tu ne peux pas proposer d’idée avec ce compte pour le moment.",
          idea_limit: "Tu as déjà envoyé trois idées en 24 h. Réessaie plus tard.",
          duplicate_idea: "Tu as déjà proposé cette idée. Retrouve-la dans Mes idées.",
          invalid_text: "Vérifie la longueur du titre et de la description.",
        };
        warn(messages[x?.message ?? ""] ?? "Envoi non confirmé. Vérifie tes idées avant de réessayer.");
      }
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  return (
    <dialog
      className="bt-form"
      aria-labelledby="bt-heading"
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <form onSubmit={send}>
        <div className="bt-row">
          <span className="bt-kicker">
            <Icon name={bug ? "lock" : "flask"} size={15} />
            {bug ? "SUPPORT PRIVÉ" : "CENTRE DE BÊTA"}
          </span>
          <button type="button" aria-label="Fermer" disabled={busy} onClick={close}>
            <Icon name="close" size={17} />
          </button>
        </div>
        <h2 id="bt-heading">{bug ? "Signaler un bug" : "Proposer une idée"}</h2>
        <p>
          {bug
            ? "Seuls toi et le support verrez ce signalement. La version " +
              version +
              " de Companion sera jointe, sans journaux ni captures."
            : "Après validation, les joueurs verront ton texte sans ton pseudo. Évite les noms et coordonnées. Trois idées maximum par période de 24 h."}
        </p>
        <fieldset disabled={busy}>
          <label>
            Rubrique
            <select value={topic} onChange={(e) => pick(e.target.value)}>
              {topics.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label>
            Titre · 5 à 90 caractères
            <input
              required
              maxLength={90}
              value={title}
              onChange={(e) => name(e.target.value)}
              placeholder={bug ? "Ex. Le micro reste coupé" : "Résume ton idée en une phrase"}
            />
          </label>
          {bug && (
            <label>
              Étapes pour reproduire le bug
              <textarea
                required
                maxLength={1200}
                value={steps}
                onChange={(e) => explain(e.target.value)}
                placeholder="Qu’as-tu fait juste avant ?"
              />
            </label>
          )}
          <label>
            {bug ? "Problème observé" : "Description"} · {detail.length}/1 200
            <textarea
              required
              maxLength={1200}
              rows={bug ? 3 : 5}
              value={detail}
              onChange={(e) => describe(e.target.value)}
              placeholder={
                bug
                  ? "Que se passe-t-il ? Au moins 15 caractères."
                  : "En quoi cela améliorerait-il tes parties ? Au moins 15 caractères."
              }
            />
          </label>
          {bug && (
            <label>
              Résultat attendu · facultatif
              <input maxLength={350} value={expected} onChange={(e) => expect(e.target.value)} />
            </label>
          )}
        </fieldset>
        {bug &&
          (status === "checking" ? (
            <p role="status">Vérification de tes tickets…</p>
          ) : status === "failed" ? (
            <button type="button" onClick={() => void lookup()}>
              Réessayer de vérifier mes tickets
            </button>
          ) : ticket ? (
            <p className="bt-note">
              Un ticket est déjà actif. Ton message sera ajouté au ticket{" "}
              <b>
                #{ticket.id} · {ticket.subject}
              </b>
              .
            </p>
          ) : (
            <p>Un ticket technique privé sera créé dans le support.</p>
          ))}
        {error && (
          <p className="bt-error" role="alert">
            {error}
          </p>
        )}
        <div className="bt-row">
          <button type="button" disabled={busy} onClick={close}>
            Annuler
          </button>
          <button className="bt-main" disabled={busy || !valid || status !== "ready"}>
            <Icon name="send" size={16} />
            {busy
              ? "Envoi…"
              : !bug
                ? "Envoyer à la modération"
                : ticket
                  ? "Ajouter au ticket #" + ticket.id
                  : "Créer mon ticket"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
