import { supabase } from "./supabase";
import type { Slot, Snapshot } from "./shopCatalog";

export type Action = "refresh" | "equip" | "cancel";
const endpoint = "https://gamemate-three.vercel.app/api/boutique/app";

export async function shopRequest(
  userId: string,
  action: Action,
  target?: number,
  slot?: Slot,
): Promise<Snapshot> {
  if (!["refresh", "equip", "cancel"].includes(action))
    throw new Error("Action indisponible en aperçu.");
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
      body: JSON.stringify({ action, target, slot }),
      signal: ctrl.signal,
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data)
      throw new Error(
        data?.error || "Vérification impossible. Réessaie dans un instant.",
      );
    if (
      typeof data !== "object" ||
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
