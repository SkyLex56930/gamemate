import { useCallback, useEffect, useRef, useState } from "react";
import { collection, type Slot, type Snapshot } from "../lib/shopCatalog";
import { Icon } from "../components/Icon";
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
  const [classic, compare] = useState(false);
  const gate = useRef(false);
  const request = useCallback(
    async (action: Action, target?: number, slot?: Slot) => {
      if (gate.current) return;
      gate.current = true;
      setBusy(true);
      setError("");
      setMessage("");
      try {
        if (!userId) return;
        const data = await shopRequest(userId, action, target, slot);
        setView(data);
        if (action === "equip")
          setMessage("Style enregistré dans la boutique.");
        if (action === "cancel") setMessage("Ancien essai fermé.");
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
  const selected = collection[choice];
  const frame = classic ? 0 : slot === "banner" ? view?.frame || 0 : choice;
  const banner = classic ? 0 : slot === "frame" ? view?.banner || 0 : choice;
  const isWorn = !!userId && frame === view?.frame && banner === view?.banner;
  const change = (n: number) => {
    choose(n);
    compare(false);
    setMessage("");
  };
  return (
    <div className="hb-store-shop">
      {userId && (
        <button type="button" className="hc-back" onClick={onBack}>
          <Icon name="arrow-left" size={16} />
          Mes objets
        </button>
      )}
      <header>
        <span aria-label="HUSHBACK" className="hb-store-brand" />
        <div>
          <i /> Aperçu libre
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
        {choice > 0 && (
          <button
            type="button"
            aria-pressed={classic}
            className="hb-store-compare"
            onClick={() => compare(!classic)}
          >
            {classic ? "Revoir " + selected.name : "Voir le style classique"}
          </button>
        )}
        <div className="hb-store-about">
          <Frame n={frame} avatar={view?.avatar} animate={motion} />
          <div>
            <h2>{view?.name || "Mon profil"}</h2>
            <p>
              {classic ? "Comparaison" : isWorn ? "Style enregistré" : "Aperçu"}{" "}
              · {collection[frame].name}
              {frame !== banner ? " / " + collection[banner].name : ""}
            </p>
          </div>
          <div className="hb-store-count">
            {tier || view?.plus ? (
              <>
                <b>{tier * 2 + (view?.plus ? 2 : 0)}</b> objets débloqués
              </>
            ) : (
              "4 collections"
            )}
          </div>
        </div>
      </section>
      <div className="hb-store-split">
        <h1>Collections</h1>
        <div role="group" aria-label="Personnalisation">
          {(["duo", "frame", "banner"] as const).map((s, i) => (
            <button
              key={s}
              onClick={() => {
                place(s);
                compare(false);
              }}
              aria-pressed={slot === s}
            >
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
              aria-pressed={choice === n && !classic}
              onClick={() => change(n)}
              key={p.name}
            >
              <span className="hb-store-mini">
                <Frame n={n} />
                {choice === n && !classic && (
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
                    : choice === n && !classic
                      ? "En aperçu"
                      : "Essayer"}
                </b>
              </span>
              <span className="hb-store-note">{p.detail}</span>
            </button>
          );
        })}
      </div>
      <section className="hb-store-buy">
        <div>
          <h3>{classic ? "Style classique" : selected.name}</h3>
          <p>
            {classic
              ? "Compare avec ton avatar sans cadre ni bannière."
              : owns(choice) && !!userId
                ? isWorn
                  ? "Ce style est enregistré dans ta boutique."
                  : "Tu peux garder ce style dans la boutique. Ton profil public reste inchangé."
                : "Essaie le cadre, la bannière ou le duo sur ton avatar. Ton profil public reste inchangé."}
          </p>
        </div>
        {classic ? (
          <button className="cta" onClick={() => compare(false)}>
            Revoir {selected.name}
          </button>
        ) : !userId ? (
          <button className="cta" onClick={onLogin}>
            Se connecter <Icon name="chevron-right" />
          </button>
        ) : owns(choice) && view ? (
          <button
            className="cta"
            disabled={busy || isWorn}
            onClick={() => request("equip", choice, slot)}
          >
            {isWorn ? "Enregistré" : "Garder ce style"}
          </button>
        ) : null}
      </section>
      <div className="hb-store-alert" role="status">
        {busy ? "Vérification…" : error || message}
      </div>
      {view?.pending && !view.pending.processing && (
        <div className="hb-store-box">
          <p>
            Un ancien essai est en attente. Tu peux le fermer sans perdre tes
            objets.
          </p>
          <button disabled={busy} onClick={() => request("cancel")}>
            Fermer l’essai
          </button>
        </div>
      )}
      <footer>
        {!!userId && (
          <button disabled={busy} onClick={() => request("refresh")}>
            Actualiser
          </button>
        )}
        <button onClick={onBack}>{userId ? "Mes objets" : "Mon profil"}</button>
        <button onClick={() => change(0)}>Réinitialiser l’aperçu</button>
        <span>Aperçus privés</span>
      </footer>
    </div>
  );
}
