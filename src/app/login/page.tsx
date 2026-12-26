"use client";

import "../access.css";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const supabase = createClient();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setLoading(true);
    setMessage("");

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        setMessage(`Erreur : ${error.message}`);
        setLoading(false);
        return;
      }

      const retour = new URLSearchParams(location.search).get("retour");
      window.location.replace(
        retour === "suggestions" ? "/moderation#suggestions" :
        retour === "tickets" ? "/moderation#tickets" :
        retour === "moderation" ? "/moderation" :
        retour === "boutique" ? "/boutique" : "/"
      );
    } catch {
      setLoading(false);
      setMessage("Connexion au service impossible. Réessaie dans un instant.");
    }
  }

  return (
    <main className="access">
      <div className="access-inner">
        <div className="access-card">
          <div className="mb-8">
            <Link className="access-logo" href="/" aria-label="Hushback · Accueil" />
            <h1>Bon retour</h1>

            <p className="mt-2 text-slate-400">Connecte-toi pour retrouver tes mates.</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="mb-2 block text-sm font-medium" htmlFor="email">
                Adresse e-mail
              </label>

              <input
                type="email"
                id="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                placeholder="toi@exemple.com"
                className="w-full rounded-xl border border-white/10 bg-slate-950 px-4 py-3 outline-none transition focus:border-violet-500"
              />
            </div>

            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm font-medium">
                <label htmlFor="password">Mot de passe</label>
                <a className="hover:underline" href="/recuperation">Mot de passe oublié ?</a>
              </div>

              <input
                type="password"
                id="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                placeholder="Ton mot de passe"
                className="w-full rounded-xl border border-white/10 bg-slate-950 px-4 py-3 outline-none transition focus:border-violet-500"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-violet-600 px-4 py-3 font-semibold transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? "Connexion..." : "Se connecter"}
            </button>
          </form>

          {message && (
            <div
              role="status"
              className="mt-5 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-200"
            >
              {message}
            </div>
          )}

          <div className="mt-8 border-t border-white/10 pt-6 text-center">
            <p className="text-sm text-slate-400">
              Pas encore de compte ?{" "}
              <Link
                href="/signup"
                className="font-semibold text-violet-400 transition hover:text-violet-300"
              >
                Créer un compte
              </Link>
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
