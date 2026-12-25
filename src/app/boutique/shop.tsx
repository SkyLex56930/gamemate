"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { collection, type Slot, type Snapshot } from "@/lib/billing/catalog";
import { I } from "../member/shared";

function Light({ kind }: { kind: "scene" | "frame" }) {
  return (
    <span aria-hidden className="hb-energy">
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
    <span className={"hb-jewel tone" + n}>
      <span
        className="hb-portrait"
        style={
          avatar
            ? {
                backgroundImage: "url(" + JSON.stringify(avatar) + ")",
                backgroundSize: "cover",
              }
            : undefined
        }
      />
      {n > 0 && <span className="hb-trim" />}
      {animate && n === 4 && <Light kind="frame" />}
    </span>
  );
}
type Action = "refresh" | "equip" | "cancel";
export default function Shop() {
  const [view, setView] = useState<Snapshot | null>(null);
  const [busy, setBusy] = useState(true),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const [choice, choose] = useState(4),
    [slot, place] = useState<Slot>("duo");
  const [motion, play] = useState(false);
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
        const r = await fetch("/api/boutique", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, target, slot }),
          cache: "no-store",
        });
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || "Vérification impossible.");
        if (!data || typeof data !== "object" || "url" in data)
          throw new Error("Inventaire indisponible.");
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
    [],
  );
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    function preference() {
      play(!media.matches);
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
    return () => {
      media.removeEventListener("change", preference);
      document.removeEventListener("visibilitychange", verify);
      window.removeEventListener("pageshow", back);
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
  const isWorn =
    !view?.guest && frame === view?.frame && banner === view?.banner;
  const change = (n: number) => {
    choose(n);
    compare(false);
    setMessage("");
  };
  return (
    <main className="hb-shop">
      <header>
        <Link href="/" aria-label="HUSHBACK" className="hb-brand" />
        <div>
          <i /> Aperçu libre
        </div>
      </header>
      <section className="hb-stage">
        <div className={"hb-panorama tone" + banner}>
          {motion && banner === 4 && <Light kind="scene" />}
        </div>
        {(frame === 4 || banner === 4) && (
          <button className="hb-toggle" onClick={() => play(!motion)}>
            {motion ? "Ⅱ  Pause" : "▷  Animer"}
          </button>
        )}
        {choice > 0 && (
          <button
            type="button"
            aria-pressed={classic}
            className="hb-compare"
            onClick={() => compare(!classic)}
          >
            {classic ? "Revoir " + selected.name : "Voir le style classique"}
          </button>
        )}
        <div className="hb-about">
          <Frame n={frame} avatar={view?.avatar} animate={motion} />
          <div>
            <h2>{view?.name || "Mon profil"}</h2>
            <p>
              {classic ? "Comparaison" : isWorn ? "Style enregistré" : "Aperçu"}{" "}
              · {collection[frame].name}
              {frame !== banner ? " / " + collection[banner].name : ""}
            </p>
          </div>
          <div className="hb-count">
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
      <div className="hb-split">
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
      <div className="hb-shelves">
        {collection.slice(1).map((p, i) => {
          const n = i + 1;
          return (
            <button
              className={"hb-offer tone" + n}
              aria-pressed={choice === n && !classic}
              onClick={() => change(n)}
              key={p.name}
            >
              <span className="hb-mini">
                <Frame n={n} />
                {choice === n && !classic && (
                  <b>
                    <I n="check" />
                  </b>
                )}
              </span>
              <span className="hb-text">
                <strong>{p.name}</strong>
                <b>
                  {owns(n)
                    ? "Débloqué"
                    : choice === n && !classic
                      ? "En aperçu"
                      : "Essayer"}
                </b>
              </span>
              <span className="hb-note">{p.detail}</span>
            </button>
          );
        })}
      </div>
      <section className="hb-buy">
        <div>
          <h3>{classic ? "Style classique" : selected.name}</h3>
          <p>
            {classic
              ? "Compare avec ton avatar sans cadre ni bannière."
              : owns(choice) && !!view && !view.guest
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
        ) : view?.guest ? (
          <a className="cta" href="/login?retour=boutique">
            Se connecter <I n="next" />
          </a>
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
      <div className="hb-alert" role="status">
        {busy ? "Vérification…" : error || message}
      </div>
      {view?.pending && !view.pending.processing && (
        <div className="hb-box">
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
        {view && !view.guest && (
          <button disabled={busy} onClick={() => request("refresh")}>
            Actualiser
          </button>
        )}
        <Link href="/">Retour à l’accueil</Link>
        <button onClick={() => change(0)}>Réinitialiser l’aperçu</button>
        <span>Aperçus privés</span>
      </footer>
    </main>
  );
}
