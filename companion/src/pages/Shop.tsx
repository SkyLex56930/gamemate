import { useCallback, useEffect, useRef, useState } from "react";
import {
  collection,
  money,
  type Slot,
  type Snapshot,
} from "../lib/shopCatalog";
import { Icon } from "../components/Icon";
import { openUrl } from "@tauri-apps/plugin-opener";
import { shopRequest, type Action } from "../lib/testShop";
import "./Shop.css";

function Light({ kind }: { kind: "scene" | "frame" }) {
  return (
    <span aria-hidden className="hb-store-energy">
      <video
        muted
        playsInline
        autoPlay
        loop
        preload="metadata"
        className={kind}
        src="/collections/eclipse.mp4"
      />
    </span>
  );
}
function Frame({
  n,
  avatar,
  animate = false,
}: {
  n: number;
  avatar?: string | null;
  animate?: boolean;
}) {
  return (
    <span className={"hb-store-jewel hb-tone" + n}>
      <span
        className="hb-store-portrait"
        style={
          avatar
            ? {
                backgroundImage: "url(" + JSON.stringify(avatar) + ")",
                backgroundSize: "cover",
              }
            : undefined
        }
      />
      {n > 0 && <span className="hb-store-trim" />}
      {animate && n === 4 && <Light kind="frame" />}
    </span>
  );
}
export default function Shop({
  motionAllowed = true,
  userId,
  onBack,
  onLogin,
}: {
  userId?: string;
  motionAllowed?: boolean;
  onBack: () => void;
  onLogin: () => void;
}) {
  const [view, setView] = useState<Snapshot | null>(null);
  const [busy, setBusy] = useState(true),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const [choice, choose] = useState(4),
    [slot, place] = useState<Slot>("duo");
  const [playing, play] = useState(true);
  const [systemMotion, setSystemMotion] = useState(false);
  const motion = playing && motionAllowed && systemMotion;
  const lastPending = useRef<number | null>(null);
  const gate = useRef(false),
    confirm = useRef<HTMLDialogElement>(null);
  const request = useCallback(
    async (action: Action, target?: number, cents?: number, slot?: Slot) => {
      if (gate.current) return;
      gate.current = true;
      setBusy(true);
      setError("");
      setMessage("");
      try {
        if (!userId) return;
        let data = await shopRequest(userId, action, target, cents, slot);
        if ("url" in data) {
          if (action === "checkout") lastPending.current = target ?? null;
          try {
            await openUrl(data.url);
          } catch {
            throw new Error(
              "Ouverture de Stripe impossible. Actualise la boutique pour reprendre la tentative.",
            );
          }
          setMessage(
            "Reviens ici après le test Stripe pour vérifier tes objets.",
          );
          data = await shopRequest(userId, "refresh");
          if ("url" in data) throw new Error("Inventaire indisponible.");
        }
        const s: Snapshot = data;
        setView(s);
        if (
          action === "refresh" &&
          !s.pending &&
          lastPending.current !== null
        ) {
          const n = lastPending.current;
          if (n === 4 ? s.plus : s.tier >= n) {
            choose(n);
            setMessage(
              collection[n].name +
                " est disponible dans ta collection de test.",
            );
          }
        }
        lastPending.current = s.pending?.target ?? null;
        if (action === "equip")
          setMessage("Style équipé sur ton profil de test.");
        if (action === "cancel")
          setMessage(
            s.pending
              ? "La confirmation est toujours en cours."
              : "Tentative annulée. Ferme aussi l’onglet Stripe si tu l’as gardé ouvert.",
          );
      } catch (e) {
        setError(
          e instanceof Error
            ? e.message
            : "Boutique momentanément indisponible.",
        );
      } finally {
        gate.current = false;
        setBusy(false);
      }
    },
    [userId],
  );
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    function preference() {
      setSystemMotion(!media.matches);
    }
    function verify() {
      if (!document.hidden) void request("refresh");
    }
    preference();
    verify();
    const back = (e: PageTransitionEvent) => {
      if (e.persisted) verify();
    };
    media.addEventListener("change", preference);
    document.addEventListener("visibilitychange", verify);
    window.addEventListener("pageshow", back);
    window.addEventListener("focus", verify);
    return () => {
      media.removeEventListener("change", preference);
      document.removeEventListener("visibilitychange", verify);
      window.removeEventListener("pageshow", back);
      window.removeEventListener("focus", verify);
    };
  }, [request]);
  useEffect(() => {
    if (!view?.pending && !view?.plus) return;
    const ms = view.pending
      ? 8000
      : Math.min(180000, Math.max(1000, view.ends * 1000 - Date.now() + 500));
    const id = window.setTimeout(() => {
      if (!document.hidden) void request("refresh");
    }, ms);
    return () => window.clearTimeout(id);
  }, [view, request]);
  const tier = view?.tier || 0;
  const owns = (n: number) => (n === 4 ? !!view?.plus : n <= tier);
  const selected = collection[choice],
    cost = (n: number) =>
      collection[n].cents - (n === 4 ? 0 : collection[tier].cents);
  const due = cost(choice),
    recurring = choice === 4,
    owned = owns(choice);
  const frame = slot === "banner" ? view?.frame || 0 : choice;
  const banner = slot === "frame" ? view?.banner || 0 : choice;
  const isWorn = !!userId && frame === view?.frame && banner === view?.banner;
  const locked =
    !!view?.pending ||
    (!recurring && view?.review) ||
    (recurring && view?.portal && !view.plus);
  const change = (n: number) => {
    choose(n);
    setMessage("");
  };
  const date = view?.ends
    ? new Date(view.ends * 1000).toLocaleDateString("fr-FR", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "";
  return (
    <div className="hb-store-shop">
      {userId&&<button type="button" className="hc-back" onClick={onBack}><Icon name="arrow-left" size={16}/>Mes objets</button>}
      <header>
        <span aria-label="HUSHBACK" className="hb-store-brand" />
        <div>
          <i /> Stripe Test · Aucun débit réel
        </div>
      </header>
      <section className="hb-store-stage">
        <div className={"hb-store-panorama hb-tone" + banner}>
          {motion && banner === 4 && <Light kind="scene" />}
        </div>
        {motionAllowed && systemMotion && (frame === 4 || banner === 4) && (
          <button className="hb-store-toggle" onClick={() => play(!motion)}>
            {motion ? "Ⅱ  Pause" : "▷  Animer"}
          </button>
        )}
        <div className="hb-store-about">
          <Frame n={frame} avatar={view?.avatar} animate={motion} />
          <div>
            <h2>{view?.name || "Mon profil"}</h2>
            <p>
              {isWorn ? "Style équipé" : "Aperçu"} · {collection[frame].name}
              {frame !== banner ? " / " + collection[banner].name : ""}
            </p>
          </div>
          <div className="hb-store-count">
            {!userId ? (
              "Aperçu libre"
            ) : (
              <>
                <b>{tier * 2 + (view?.plus ? 2 : 0)}</b> objets de test
                débloqués
              </>
            )}
          </div>
        </div>
      </section>
      <div className="hb-store-split">
        <h1>Collections</h1>
        <div role="group" aria-label="Personnalisation">
          {(["duo", "frame", "banner"] as const).map((s, i) => (
            <button key={s} onClick={() => place(s)} aria-pressed={slot === s}>
              {["Duo", "Cadre", "Bannière"][i]}
            </button>
          ))}
        </div>
      </div>
      <div className="hb-store-shelves">
        {collection.slice(1).map((p, i) => {
          const n = i + 1;
          return (
            <button
              className={"hb-store-offer hb-tone" + n}
              aria-pressed={choice === n}
              onClick={() => change(n)}
              key={p.name}
            >
              <span className="hb-store-mini">
                <Frame n={n} />
                {choice === n && (
                  <b>
                    <Icon name="check" />
                  </b>
                )}
              </span>
              <span className="hb-store-text">
                <strong>{p.name}</strong>
                <b>
                  {owns(n)
                    ? "Débloqué"
                    : money(cost(n)) + (n === 4 ? "/mois" : "")}
                </b>
              </span>
              <span className="hb-store-note">{p.detail}</span>
            </button>
          );
        })}
      </div>
      <section className="hb-store-buy">
        <div>
          <h3>
            {recurring ? "HUSHBACK+ · " : ""}
            {selected.name}
          </h3>
          <p>
            {owned
              ? isWorn
                ? "Ce style est équipé sur ton profil de test."
                : "Tu peux équiper ce style dans la boutique de test."
              : recurring
                ? "Cadre et bannière animés pendant la période payée. Renouvellement mensuel."
                : tier > 0
                  ? "Prix du palier " +
                    money(selected.cents) +
                    " − " +
                    money(collection[tier].cents) +
                    " déjà payés. Paiement unique."
                  : "Paiement unique pour le cadre, la bannière et tous les paliers précédents."}
          </p>
        </div>
        {!userId ? (
          <button className="cta" onClick={onLogin}>
            Se connecter pour tester <Icon name="chevron-right" />
          </button>
        ) : owned ? (
          <button
            className="cta"
            disabled={busy || !view || isWorn}
            onClick={() => request("equip", choice, undefined, slot)}
          >
            {isWorn ? "Équipé" : "Équiper"}
          </button>
        ) : (
          <button
            className="cta"
            disabled={busy || !view || locked}
            onClick={() => confirm.current?.showModal()}
          >
            {recurring ? "Tester l’abonnement" : "Tester pour " + money(due)}{" "}
            <Icon name="chevron-right" />
          </button>
        )}
      </section>
      <div className="hb-store-alert" role="status">
        {busy ? "Vérification…" : error || message}
      </div>
      {view?.pending && (
        <div className="hb-store-box">
          <p>
            {collection[view.pending.target].name} ·{" "}
            {view.pending.processing
              ? "Paiement en cours de traitement. Les objets resteront verrouillés jusqu’à confirmation."
              : "Tentative de test ouverte. La confirmation peut prendre quelques secondes."}
          </p>
          {!view.pending.processing && (
            <div>
              <button
                disabled={busy}
                onClick={() =>
                  view?.pending &&
                  request(
                    "checkout",
                    view.pending.target,
                    cost(view.pending.target),
                  )
                }
              >
                Reprendre
              </button>{" "}
              <button disabled={busy} onClick={() => request("cancel")}>
                Annuler la tentative
              </button>
            </div>
          )}
        </div>
      )}
      {view?.review && (
        <p role="alert">
          Un palier antérieur a été remboursé. Les nouveaux soutiens sont
          suspendus pour vérification.
        </p>
      )}
      {view?.portal && (
        <div className="hb-store-box">
          <p>
            {view.plus
              ? (view.renewal
                  ? "Renouvellement prévu le "
                  : "Éclipse reste accessible jusqu’au ") + date
              : "Accès HUSHBACK+ suspendu. Vérifie ton abonnement sur Stripe."}
          </p>
          <button disabled={busy} onClick={() => request("portal")}>
            Gérer mon abonnement
          </button>
        </div>
      )}
      <footer>
        {!!userId && (
          <button disabled={busy} onClick={() => request("refresh")}>
            Actualiser mes droits
          </button>
        )}
        <button onClick={onBack}>{userId?"Mes objets":"Mon profil"}</button>
        <button disabled={!view || busy} onClick={() => change(0)}>
          Style gratuit
        </button>
        <span>Inventaire de test séparé du profil public</span>
      </footer>
      <dialog ref={confirm}>
        <form method="dialog">
          <button className="close" aria-label="Fermer">
            <Icon name="close" />
          </button>
        </form>
        <div className={"hb-store-mini hb-tone" + choice}>
          <Frame n={choice} />
        </div>
        <article>
          <small>STRIPE TEST</small>
          <h2>{recurring ? "HUSHBACK+ · Éclipse" : selected.name}</h2>
          <p>
            {recurring
              ? "L’abonnement se renouvelle tous les mois. Résilie dans le portail Stripe pour arrêter le renouvellement et conserver Éclipse jusqu’à la fin de la période payée."
              : "Tu débloques à vie les cadres et bannières des collections suivantes."}
          </p>
          {!recurring && (
            <ul>
              {collection.slice(1, choice + 1).map((p, i) => (
                <li key={p.name}>
                  {p.name}
                  {i < tier ? " · déjà inclus" : ""}
                </li>
              ))}
            </ul>
          )}
          <h3>
            {money(due)} {recurring ? "par mois" : "en une fois"}
          </h3>
          <p>
            Utilise la carte fictive <strong>4242 4242 4242 4242</strong>, une
            date future et trois chiffres fictifs. Aucun débit réel. N’entre
            jamais tes coordonnées bancaires. Après le test, reviens dans le
            Companion.
          </p>
          <button
            className="cta"
            disabled={busy || !view || locked || owned}
            onClick={() => {
              confirm.current?.close();
              void request("checkout", choice, due);
            }}
          >
            Continuer sur Stripe <Icon name="chevron-right" />
          </button>
        </article>
      </dialog>
    </div>
  );
}
