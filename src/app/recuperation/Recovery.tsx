"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { createClient } from "@supabase/supabase-js";

const field = "w-full rounded-xl border px-4 py-3";
const action =
  "w-full rounded-xl px-4 py-3 font-bold text-white disabled:opacity-60";
const expired =
  "Ce lien est invalide, a expiré ou a déjà été utilisé. Demande un nouveau lien.";
type Screen = "checking" | "request" | "sent" | "change" | "changed";

// Do not sign the visitor into another account or modify an existing HUSHBACK session.
function recoveryClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      auth: {
        storageKey: "hb-password-recovery",
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        flowType: "implicit",
      },
    },
  ).auth;
}

async function start() {
  const values = new URLSearchParams(location.hash.slice(1));
  const query = new URLSearchParams(location.search);
  const auth = recoveryClient();
  if (location.hash || location.search)
    history.replaceState(history.state, "", location.pathname);
  const invalid = { auth, email: "", error: expired };
  if (
    values.has("error") ||
    values.has("error_code") ||
    query.has("error") ||
    query.has("code")
  )
    return invalid;
  const access_token = values.get("access_token");
  const refresh_token = values.get("refresh_token");
  if (!access_token && !refresh_token && !values.has("type"))
    return { auth, email: "", error: "" };
  if (values.get("type") !== "recovery" || !access_token || !refresh_token)
    return invalid;
  const { data, error } = await auth.setSession({
    access_token,
    refresh_token,
  });
  if (
    error ||
    !data.user?.email ||
    !data.session ||
    data.session.access_token !== access_token
  )
    return invalid;
  return { auth, email: data.user.email, error: "" };
}

export default function Recovery() {
  const initial = useRef<ReturnType<typeof start> | null>(null);
  const [screen, setScreen] = useState<Screen>("checking");
  const [identity, setIdentity] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  useEffect(() => {
    let alive = true;
    // A strict mode remount must reuse the verification after the fragment has been removed.
    initial.current ??= start();
    initial.current
      .then(({ email, error }) => {
        if (!alive) return;
        setIdentity(email);
        setMessage(error);
        setScreen(email ? "change" : "request");
      })
      .catch(() => {
        if (!alive) return;
        initial.current = null;
        setMessage(
          "Vérification impossible. Vérifie ta connexion et demande un nouveau lien.",
        );
        setScreen("request");
      });
    return () => {
      alive = false;
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || (screen !== "request" && screen !== "change")) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    lock.current = true;
    setBusy(true);
    setMessage("");
    try {
      if (screen === "request") {
        const email = String(fields.get("email") || "").trim();
        if (!email) return setMessage("Indique ton adresse e-mail.");
        const { error } = await recoveryClient().resetPasswordForEmail(email, {
          redirectTo: window.location.origin + "/recuperation",
        });
        if (
          error &&
          (error.status === 429 || error.code === "over_email_send_rate_limit")
        ) {
          return setMessage(
            "Trop de demandes. Patiente quelques minutes avant de réessayer.",
          );
        }
        if (
          error &&
          (error.status === 0 ||
            !error.status ||
            error.status >= 500 ||
            error.code === "captcha_failed")
        ) {
          return setMessage(
            "Envoi indisponible pour le moment. Réessaie dans quelques minutes.",
          );
        }
        setScreen("sent");
        return;
      }

      const password = String(fields.get("password") || "");
      if (password.length < 8 || password !== fields.get("confirm"))
        return setMessage(
          "Saisis deux fois le même mot de passe, avec au moins 8 caractères.",
        );
      const ready = await initial.current;
      if (!ready || !ready.email || ready.email !== identity)
        throw new Error("Missing session");
      const { auth } = ready;
      const { data } = await auth.getSession();
      if (!data.session || data.session.user.email !== identity) {
        setMessage(expired);
        setScreen("request");
        return;
      }
      const { error } = await auth.updateUser({ password });
      if (error) {
        if (
          error.status === 401 ||
          error.status === 403 ||
          error.code === "session_not_found" ||
          error.code === "reauthentication_needed"
        ) {
          setScreen("request");
          setMessage(expired);
        } else if (
          error.status === 422 ||
          error.code === "weak_password" ||
          error.code === "same_password"
        ) {
          setMessage(
            "Choisis un mot de passe plus robuste et différent du précédent.",
          );
        } else {
          setMessage(
            "Modification impossible. Vérifie ta connexion ou demande un nouveau lien.",
          );
        }
        return;
      }
      form.reset();
      initial.current = null;
      setScreen("changed");
      void auth.signOut({ scope: "local" }).catch(() => {});
    } catch {
      setMessage(
        "Le service est indisponible. Vérifie ta connexion et réessaie.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <>
      <h1>
        {
          {
            checking: "Vérification…",
            request: "Mot de passe oublié ?",
            sent: "Consulte tes e-mails",
            change: "Nouveau mot de passe",
            changed: "Mot de passe modifié",
          }[screen]
        }
      </h1>
      <div aria-live="polite" className="mt-4 leading-relaxed text-slate-400">
        {screen === "checking" && "Vérification du lien de récupération…"}
        {screen === "request" &&
          "Indique l’adresse de ton compte HUSHBACK pour recevoir un lien de réinitialisation."}
        {screen === "sent" &&
          "Si un compte correspond à cette adresse, tu recevras un lien par e-mail. Vérifie également tes indésirables."}
        {screen === "change" && (
          <>
            Choisis un mot de passe d’au moins 8 caractères pour{" "}
            <strong className="break-all text-white">{identity}</strong>.
          </>
        )}
        {screen === "changed" &&
          "Tu peux maintenant te connecter avec ton nouveau mot de passe."}
      </div>
      {(screen === "request" || screen === "change") && (
        <form key={screen} onSubmit={submit} className="mt-6 space-y-5">
          {screen === "request" ? (
            <label className="block">
              <span className="mb-2 block text-sm">Adresse e-mail</span>
              <input
                className={field}
                name="email"
                type="email"
                required
                autoComplete="email"
                maxLength={254}
              />
            </label>
          ) : (
            <>
              <input
                type="hidden"
                autoComplete="username"
                value={identity}
                readOnly
              />
              <label className="block">
                <span className="mb-2 block text-sm">Nouveau mot de passe</span>
                <input
                  className={field}
                  name="password"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                />
              </label>
              <label className="block">
                <span className="mb-2 block text-sm">
                  Confirmer le mot de passe
                </span>
                <input
                  className={field}
                  name="confirm"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                />
              </label>
            </>
          )}
          <button className={action} type="submit" disabled={busy}>
            {busy
              ? "Un instant…"
              : screen === "request"
                ? "Envoyer le lien"
                : "Enregistrer mon mot de passe"}
          </button>
        </form>
      )}
      {message && (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-rose-400/30 bg-rose-500/10 p-4 text-sm text-rose-200"
        >
          {message}
        </p>
      )}
      <div className="mt-6 flex flex-wrap justify-between gap-3 text-sm font-semibold">
        <a href="/login">Se connecter</a>
        {screen === "changed" && (
          <a href="/login?retour=moderation">Accès modération</a>
        )}
        {(screen === "sent" || (screen === "change" && message)) && (
          <a href="/recuperation">Demander un autre lien</a>
        )}
      </div>
    </>
  );
}
