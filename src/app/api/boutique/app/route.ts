import { createClient } from "@supabase/supabase-js";
import { change, failure, json, playerProfile } from "@/lib/billing/server";
import { Trouble } from "@/lib/billing/engine";

export const runtime = "nodejs";
const origins = new Set([
  "http://tauri.localhost",
  "https://tauri.localhost",
  "tauri://localhost",
]);

function cors(req: Request, response: Response) {
  const origin = req.headers.get("origin");
  response.headers.set("Vary", "Origin");
  if (origin && origins.has(origin)) {
    response.headers.set("Access-Control-Allow-Origin", origin);
    response.headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    response.headers.set(
      "Access-Control-Allow-Headers",
      "Authorization, Content-Type",
    );
  }
  return response;
}
export function OPTIONS(req: Request) {
  return cors(
    req,
    new Response(null, {
      status: origins.has(req.headers.get("origin") || "") ? 204 : 403,
    }),
  );
}
export function GET() {
  return json({ mode: "test", authentication: "bearer" });
}

// Native requests never inherit a web session. Resolve the player from the
// validated token even when no Origin is supplied by the mobile OS.
export async function POST(req: Request) {
  try {
    const origin = req.headers.get("origin");
    if (origin !== null && !origins.has(origin))
      throw new Trouble(403, "Origine refusée.");
    const token = /^Bearer ([^\s,]+)$/i.exec(
      req.headers.get("authorization") || "",
    )?.[1];
    if (!token) throw new Trouble(401, "Connecte-toi pour tester la boutique.");
    if (Number(req.headers.get("content-length")) > 2048)
      throw new Trouble(413, "Demande trop longue.");
    if (req.headers.get("content-type")?.split(";")[0] !== "application/json")
      throw new Trouble(415, "Format invalide.");
    const body = await req.json().catch(() => null);
    if (
      !body ||
      typeof body.action !== "string" ||
      Object.keys(body).some(
        (k) => !["action", "target", "slot", "cents"].includes(k),
      )
    )
      throw new Trouble(400, "Demande invalide.");
    const db = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
        global: { headers: { Authorization: "Bearer " + token } },
      },
    );
    const {
      data: { user },
      error,
    } = await db.auth.getUser(token);
    if (error || !user || user.is_anonymous)
      throw new Trouble(401, "Session expirée. Reconnecte-toi.");
    const result = await change(user.id, body);
    if ("url" in result) return cors(req, json(result));
    const { name, avatar } = await playerProfile(db, user.id);
    return cors(req, json({ name, avatar, ...result }));
  } catch (e) {
    return cors(req, failure(e));
  }
}
