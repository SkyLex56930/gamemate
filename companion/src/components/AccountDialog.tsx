import { useEffect, useRef } from "react";
import type { Fields } from "../lib/accountAccess";
import { useAccountAccess } from "../lib/useAccountAccess";
import { Icon } from "./Icon";
import "./AccountDialog.css";

const labels = { username: "Pseudo", email: "Adresse e-mail", password: "Mot de passe", confirmation: "Confirme ton mot de passe" };

export default function AccountDialog({ initialMode, onClose }: {
  initialMode: "login" | "signup";
  onClose: () => void;
}) {
  const account = useAccountAccess(initialMode);
  const { mode, busy, error, visible, fields, seconds, invalid } = account;
  const dialog = useRef<HTMLDialogElement>(null);
  const signup = mode === "signup";
  const verify = mode === "verify";
  const order: (keyof Fields)[] = signup ? ["username", "email", "password", "confirmation"] : ["email", "password"];

  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);
  useEffect(() => {
    dialog.current?.querySelector<HTMLElement>(mode === "verify" ? "h2" : "input")?.focus();
  }, [mode]);

  return (
    <dialog ref={dialog} className="hb-access" aria-labelledby="access-title"
      onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}
      onClick={event => { if (!busy && event.target === event.currentTarget) onClose(); }}>
      <div className="hb-access-inner">
        <aside aria-hidden="true">
          <img src="/hushback/logo.svg" alt="" />
          <strong>Ta squad.<br /><em>Partout.</em></strong>
        </aside>
        <form noValidate onSubmit={async event => {
          event.preventDefault();
          const field = await account.submit();
          if (field) requestAnimationFrame(() => dialog.current?.querySelector<HTMLInputElement>(`[name="${field}"]`)?.focus());
        }}>
          <button type="button" className="hb-access-close" disabled={busy} onClick={onClose} aria-label="Fermer"><Icon name="close" size={18} /></button>
          <h2 id="access-title" tabIndex={-1}>{verify ? "Vérifie tes e-mails" : signup ? "Crée ton compte." : "Bon retour."}</h2>
          {signup && !verify && <p>Après la connexion, tu pourras choisir tes jeux et ton style de jeu.</p>}
          {verify ? <>
            <p>Ouvre le lien de confirmation envoyé à <b>{fields.email}</b>, puis reconnecte-toi ici.</p>
            <p>Regarde aussi dans les courriers indésirables. Si ton compte est déjà actif, connecte-toi directement.</p>
            {account.resent && !error && <p role="status">Demande de renvoi effectuée.</p>}
            {error && <p className="hb-access-error" role="alert">{error}</p>}
            <button type="button" className="hb-access-submit" disabled={busy} onClick={() => account.select("login")}>Retour à la connexion</button>
            <button type="submit" className="hb-access-link" disabled={busy || seconds > 0}>
              {busy ? "Envoi…" : seconds > 0 ? `Renvoyer le lien dans ${seconds} s` : "Renvoyer le lien"}
            </button>
            <button type="button" className="hb-access-link" disabled={busy} onClick={() => account.select("signup")}>Modifier l’adresse e-mail</button>
          </> : <>
            <p>Un seul compte pour le site, le PC et le mobile.</p>
            <div className="hb-access-switch">
              {(["login", "signup"] as const).map(item => (
                <button key={item} type="button" disabled={busy} aria-pressed={mode === item} onClick={() => account.select(item)}>
                  {item === "login" ? "Connexion" : "Inscription"}
                </button>
              ))}
            </div>
            {order.map(field => {
              const secret = field === "password" || field === "confirmation";
              return (
                <div key={field} className="hb-access-field">
                  <label htmlFor={`hb-${field}`}>{labels[field]}</label>
                  <input id={`hb-${field}`} name={field} value={fields[field]} readOnly={busy} required
                    type={field === "email" ? "email" : secret && !visible ? "password" : "text"}
                    maxLength={field === "username" ? 30 : undefined}
                    placeholder={field === "email" ? "toi@exemple.com" : field === "password" && signup ? "8 caractères minimum" : undefined}
                    autoComplete={secret ? (signup ? "new-password" : "current-password") : field}
                    aria-invalid={invalid === field}
                    aria-describedby={invalid === field ? "hb-access-error" : undefined}
                    onChange={event => account.change(field, event.target.value)} />
                  {field === "password" && <button type="button" className="hb-access-eye" disabled={busy}
                    aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"} onClick={() => account.setVisible(!visible)}>
                    <Icon name={visible ? "eye-off" : "eye"} size={18} />
                  </button>}
                </div>
              );
            })}
            {error && <p id="hb-access-error" className="hb-access-error" role="alert">{error}</p>}
            <button className="hb-access-submit" type="submit" disabled={busy}>
              {busy ? "Un instant…" : signup ? "Créer mon compte" : "Se connecter"} <Icon name="arrow-right" size={17} />
            </button>
          </>}
        </form>
      </div>
    </dialog>
  );
}
