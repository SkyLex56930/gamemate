"use client";

import "../access.css";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function SignupPage() {
  const [username, setUsername] = useState("");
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
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: window.location.origin + "/",
          data: {
            username,
            display_name: username,
          },
        },
      });

      if (error) {
        setMessage(`Erreur : ${error.message}`);
      } else if (data.session) {
        window.location.replace("/");
        return;
      } else {
        setMessage("Compte créé ! Vérifie maintenant ton adresse email pour activer ton compte.");
      }

      setLoading(false);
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
            <h1>Créer ton compte</h1>

            <p className="mt-2 text-slate-400">Après la connexion, choisis tes jeux, tes plateformes et ton style de jeu. Tu peux aussi le faire plus tard.</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="mb-2 block text-sm font-medium" htmlFor="username">
                Pseudo
              </label>

              <input
                type="text"
                id="username"
                autoComplete="username"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                required
                minLength={3}
                maxLength={30}
                placeholder="SkyLex"
                className="w-full rounded-xl border border-white/10 bg-slate-950 px-4 py-3 outline-none transition focus:border-violet-500"
              />
            </div>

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
              <label className="mb-2 block text-sm font-medium" htmlFor="password">
                Mot de passe
              </label>

              <input
                type="password"
                id="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                minLength={8}
                placeholder="8 caractères minimum"
                className="w-full rounded-xl border border-white/10 bg-slate-950 px-4 py-3 outline-none transition focus:border-violet-500"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-violet-600 px-4 py-3 font-semibold transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? "Création du compte..." : "Créer mon compte"}
            </button>
          </form>

          {message && (
            <div
              role="status"
              className="mt-5 rounded-xl border border-white/10 bg-white/5 p-4 text-sm"
            >
              {message}
            </div>
          )}

          <div className="mt-8 border-t border-white/10 pt-6 text-center">
            <p className="text-sm text-slate-400">
              Tu as déjà un compte ?{" "}
              <Link
                href="/login"
                className="font-semibold text-violet-400 transition hover:text-violet-300"
              >
                Se connecter
              </Link>
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
