import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { type Account, verify, Problem } from "./data";
import { type Page, Route, Banner, I } from "./shared";
export const titles = {
  email: "Modifier mon e-mail",
  pass: "Mot de passe",
  sessions: "Mes sessions",
  signout: "Se déconnecter partout",
};
export function Security({
  page,
  account,
  go,
  leave,
  run,
}: {
  page: Page;
  account: Account;
  go: (p: Page) => void;
  leave: () => void;
  run: (task: () => Promise<string>) => void;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const db = createClient();
  function submit(e: FormEvent) {
    e.preventDefault();
    run(async () => {
      await verify(account.id);
      if (page === "email") {
        const value = email.trim().toLowerCase();
        if (!value || value === account.email.toLowerCase())
          throw new Problem("Renseigne une nouvelle adresse e-mail.");
        const { error } = await db.auth.updateUser(
          { email: value },
          { emailRedirectTo: window.location.origin + "/" },
        );
        if (error)
          throw new Problem(
            "Modification impossible. Vérifie ton adresse ou réessaie plus tard.",
          );
        setEmail("");
        return "Vérifie tes boîtes mail pour confirmer le changement.";
      }
      if (password.length < 8 || password !== confirm)
        throw new Problem("Vérifie les deux mots de passe et leur longueur.");
      const { error } = await db.auth.updateUser({ password });
      if (error)
        throw new Problem(
          "Mot de passe refusé. Essaie un mot de passe différent ou reconnecte-toi.",
        );
      setPassword("");
      setConfirm("");
      return "Mot de passe modifié.";
    });
  }
  function logout(scope: "local" | "global") {
    run(async () => {
      await verify(account.id);
      const { error } = await db.auth.signOut({ scope });
      if (error)
        throw new Problem("Déconnexion impossible. Réessaie dans un instant.");
      leave();
      return "";
    });
  }
  if (page === "settings")
    return (
      <>
        <Banner user={account.profile} />
        <div className="mb-links">
          <Route
            icon="mail"
            title="Adresse e-mail"
            sub={
              account.email.replace(/^(.).*@/, "$1•••@") ||
              "Modifier mon adresse"
            }
            onClick={() => go("email")}
          />
          <Route
            icon="settings"
            title="Mot de passe"
            sub="Modifier mon mot de passe"
            onClick={() => go("pass")}
          />
          <Route
            icon="clock"
            title="Mes sessions"
            sub="Déconnecter un ou tous mes appareils"
            onClick={() => go("sessions")}
          />
        </div>
        <button className="mb-plain danger" onClick={() => logout("local")}>
          <I n="exit" />
          Se déconnecter du site
        </button>
      </>
    );
  if (page === "sessions")
    return (
      <div className="mb-copy">
        <p>
          Tu peux fermer ta session dans ce navigateur ou déconnecter tous tes
          appareils.
        </p>
        <button className="mb-plain" onClick={() => logout("local")}>
          Déconnecter ce navigateur
        </button>
        <button className="mb-plain danger" onClick={() => go("signout")}>
          Déconnecter tous les appareils
        </button>
      </div>
    );
  if (page === "signout")
    return (
      <div className="mb-copy">
        <p>
          Tu devras te reconnecter sur le site et dans les applications
          HUSHBACK. Certaines sessions peuvent rester actives jusqu’à leur
          prochaine vérification.
        </p>
        <button className="mb-plain danger" onClick={() => logout("global")}>
          Confirmer la déconnexion partout
        </button>
        <button className="mb-plain" onClick={() => go("sessions")}>
          Annuler
        </button>
      </div>
    );
  return (
    <form className="mb-copy" onSubmit={submit}>
      {page === "email" ? (
        <>
          <p>
            Adresse actuelle
            <br />
            {account.email}
          </p>
          <div className="mb-fields">
            <label className="wide">
              Nouvelle adresse e-mail
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>
          </div>
        </>
      ) : (
        <>
          <p>Choisis un mot de passe d’au moins 8 caractères.</p>
          <div className="mb-fields">
            <label className="wide">
              Nouveau mot de passe
              <input
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={8}
                required
              />
            </label>
            <label className="wide">
              Confirmer le mot de passe
              <input
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                minLength={8}
                required
              />
            </label>
          </div>
        </>
      )}
      <button type="submit" className="mb-save">
        {page === "email"
          ? "Demander le changement"
          : "Modifier mon mot de passe"}
      </button>
    </form>
  );
}
