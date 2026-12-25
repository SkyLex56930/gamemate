import { createClient } from "@/lib/supabase/server";
import {
  empty,
  reconcile,
  run,
  Trouble,
  type Ledger,
  type Input,
} from "./engine";
import { type Fact } from "./signals";

export function json(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
export function failure(e: unknown) {
  return e instanceof Trouble
    ? json({ error: e.message }, e.status)
    : json(
        {
          error:
            "Boutique temporairement indisponible. Réessaie dans un instant.",
        },
        503,
      );
}
export async function store(
  cmd: "load" | "save" | "signal" | "ready",
  player: string | null = null,
  revision = 0,
  payload: Ledger | Fact | null = null,
) {
  const origin = process.env.NEXT_PUBLIC_SUPABASE_URL,
    apikey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    token = process.env.HB_SANDBOX_STORE_TOKEN;
  if (
    !origin ||
    !apikey ||
    !token ||
    !process.env.HB_STRIPE_TEST_SIGNING_SECRET
  )
    throw new Error("Missing test configuration");
  const result = await fetch(origin + "/rest/v1/rpc/hb_shop_test_v27", {
    method: "POST",
    headers: {
      apikey,
      "Content-Type": "application/json",
      "x-hb-store": token,
    },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
    body: JSON.stringify({ cmd, player, revision, payload }),
  });
  if (!result.ok) throw new Error("Test inventory unavailable");
  return result.json();
}
// Keep installed clients and old bookmarks working during the domain change.
// Never infer a trusted origin from a request header alone.
function isStorefront(origin: string) {
  if (origin === "https://gamemate-three.vercel.app") return true;
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  if (!site) return false;
  const url = new URL(site);
  return (
    url.protocol === "https:" &&
    (origin === url.origin || origin === "https://www." + url.host)
  );
}

export async function identity(req: Request) {
  const origin = req.headers.get("origin");
  if (
    !origin ||
    !isStorefront(origin) ||
    new URL(origin).host !== req.headers.get("host") ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    throw new Trouble(403, "Origine refusée.");
  const db = await createClient();
  const {
    data: { user },
    error,
  } = await db.auth.getUser();
  if (!user || error) return null;
  return playerProfile(db, user.id);
}
export async function playerProfile(
  db: import("@supabase/supabase-js").SupabaseClient,
  uid: string,
) {
  const { data: p } = await db
    .from("profiles")
    .select("display_name,username,avatar_url")
    .eq("id", uid)
    .maybeSingle();
  const avatar =
    typeof p?.avatar_url === "string" &&
    p.avatar_url.startsWith(
      process.env.NEXT_PUBLIC_SUPABASE_URL +
        "/storage/v1/object/public/profile-media/",
    )
      ? p.avatar_url
      : null;
  return {
    uid,
    name: p?.display_name || p?.username || "Mon profil",
    avatar,
  };
}
// Shared by the website and existing installations of the native apps.
// Only the isolated ledger tests use the full sandbox transaction engine.
export async function previewChange(uid: string, body: Input) {
  if (!["refresh", "equip", "cancel"].includes(body.action))
    throw new Trouble(
      403,
      "Les collections sont en aperçu. Les achats sont fermés.",
    );
  const result = await change(uid, body);
  if ("url" in result) throw new Trouble(403, "Action indisponible.");
  return result;
}
export async function change(uid: string, body: Input, access = store) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const row = (await access("load", uid)) as {
      rev: number;
      ledger?: Ledger;
      facts: Fact[];
    };
    const ledger = row.ledger || empty(),
      before = JSON.stringify(ledger);
    reconcile(ledger, row.facts);
    const result = run(ledger, body);
    if (
      before === JSON.stringify(ledger) ||
      (await access("save", uid, row.rev, ledger)) === true
    )
      return result;
  }
  throw new Trouble(
    409,
    "Profil en cours de modification. Réessaie dans un instant.",
  );
}
