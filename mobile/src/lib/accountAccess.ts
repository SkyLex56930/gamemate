import type { SupabaseClient } from "@supabase/supabase-js";

export type AccessMode = "login" | "signup" | "verify";
export type Fields = { username: string; email: string; password: string; confirmation: string };
export const blank: Fields = { username: "", email: "", password: "", confirmation: "" };
export type AccessResult =
  | { kind: "connected" }
  | { kind: "verify"; sent: boolean }
  | { kind: "error"; message: string; field?: keyof Fields };
type Service = Pick<SupabaseClient["auth"], "signUp" | "signInWithPassword" | "resend">;

export function validate(mode: AccessMode, values: Fields): Extract<AccessResult, { kind: "error" }> | null {
  const name = values.username.trim();
  if (mode === "signup" && (name.length < 3 || name.length > 30)) {
    return { kind: "error", field: "username", message: "Choisis un pseudo de 3 à 30 caractères." };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
    return { kind: "error", field: "email", message: "Vérifie ton adresse e-mail." };
  }
  if (mode === "verify") return null;
  if (!values.password) return { kind: "error", field: "password", message: "Saisis ton mot de passe." };
  if (mode === "signup" && values.password.length < 8) {
    return { kind: "error", field: "password", message: "Choisis un mot de passe de 8 caractères minimum." };
  }
  if (mode === "signup" && values.password !== values.confirmation) {
    return { kind: "error", field: "confirmation", message: "Les mots de passe ne correspondent pas." };
  }
  return null;
}

function failure(error: { code?: string; status?: number }, mode: AccessMode): AccessResult {
  const code = error.code;
  if (code === "email_not_confirmed" && mode === "login") return { kind: "verify", sent: false };
  if (error.status === 429 || code === "over_email_send_rate_limit" || code === "over_request_rate_limit") {
    return { kind: "error", message: "Trop de tentatives. Attends un peu avant de réessayer." };
  }
  if (code === "weak_password") return { kind: "error", field: "password", message: "Choisis un mot de passe plus difficile à deviner." };
  if (code === "signup_disabled" || code === "email_provider_disabled") {
    return { kind: "error", message: "L’accès par e-mail est indisponible pour le moment." };
  }
  if (code === "email_address_invalid") return { kind: "error", field: "email", message: "Vérifie ton adresse e-mail." };
  if (error.status === 0 || (error.status ?? 0) >= 500) {
    return { kind: "error", message: "Service momentanément inaccessible. Réessaie dans un instant." };
  }
  if (mode === "login") return { kind: "error", message: "Connexion impossible. Vérifie ton adresse et ton mot de passe." };
  if (mode === "verify") return { kind: "error", message: "Envoi impossible. Vérifie tes e-mails avant de réessayer." };
  return { kind: "error", message: "Inscription impossible. Vérifie tes informations ou connecte-toi si tu as déjà un compte." };
}

export async function requestAccess(auth: Service, mode: AccessMode, values: Fields): Promise<AccessResult> {
  const invalid = validate(mode, values);
  if (invalid) return invalid;
  const email = values.email.trim().toLowerCase();
  const username = values.username.trim();
  const password = values.password;
  try {
    if (mode === "verify") {
      const { error } = await auth.resend({ type: "signup", email });
      return error ? failure(error, mode) : { kind: "verify", sent: true };
    }
    const { data, error } = mode === "signup"
      ? await auth.signUp({ email, password, options: { data: { username, display_name: username } } })
      : await auth.signInWithPassword({ email, password });
    if (error) return failure(error, mode);
    if (data.session) return { kind: "connected" };
    if (mode === "signup") return { kind: "verify", sent: true };
    return { kind: "error", message: "Session indisponible. Réessaie de te connecter." };
  } catch {
    return { kind: "error", message: "Impossible de joindre HUSHBACK. Vérifie ta connexion Internet." };
  }
}
