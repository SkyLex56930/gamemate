import { supabase } from "./supabase";
import type { Slot, Snapshot } from "./shopCatalog";

export type Action = "refresh" | "checkout" | "equip" | "cancel" | "portal";
const endpoint = "https://gamemate-three.vercel.app/api/boutique/app";

// The OS browser only receives the Stripe Sandbox URL, never the player's session.
export function checkedLink(action: Action, url: unknown) {
  if (
    typeof url === "string" &&
    ((action === "checkout" &&
      /^https:\/\/buy\.stripe\.com\/test_[a-zA-Z0-9_-]+\?client_reference_id=[a-f0-9-]{36}&locale=fr$/.test(
        url,
      )) ||
      (action === "portal" &&
        /^https:\/\/billing\.stripe\.com\/p\/login\/test_[a-zA-Z0-9_-]+$/.test(
          url,
        )))
  )
    return url;
  throw new Error("Lien Stripe Test invalide.");
}

export async function shopRequest(
  userId: string,
  action: Action,
  target?: number,
  cents?: number,
  slot?: Slot,
): Promise<Snapshot | { url: string }> {
  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();
  if (error || !session || session.user.id !== userId)
    throw new Error("Session expirée. Reconnecte-toi.");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 18000);
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      credentials: "omit",
      redirect: "error",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + session.access_token,
      },
      body: JSON.stringify({ action, target, cents, slot }),
      signal: ctrl.signal,
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data)
      throw new Error(
        data?.error || "Vérification impossible. Réessaie dans un instant.",
      );
    if (action === "checkout" || action === "portal")
      return { url: checkedLink(action, data.url) };
    if (
      "url" in data ||
      data.guest ||
      !Number.isInteger(data.tier) ||
      data.tier < 0 ||
      data.tier > 3
    )
      throw new Error("Inventaire indisponible.");
    return data;
  } finally {
    clearTimeout(timer);
  }
}
