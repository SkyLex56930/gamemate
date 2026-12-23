import { change, identity, json, failure } from "@/lib/billing/server";
import { empty, snapshot, Trouble } from "@/lib/billing/engine";
export const runtime = "nodejs";
export async function POST(req: Request) {
  try {
    if (Number(req.headers.get("content-length")) > 2048)
      throw new Trouble(413, "Demande trop longue.");
    const body = await req.json().catch(() => null);
    if (!body || typeof body.action !== "string")
      throw new Trouble(400, "Demande invalide.");
    const who = await identity(req);
    if (!who) {
      if (body.action !== "refresh")
        throw new Trouble(401, "Connecte-toi pour tester la boutique.");
      return json({
        ...snapshot(empty()),
        guest: true,
        name: "Ton profil",
        avatar: null,
      });
    }
    const result = await change(who.uid, body);
    return json(
      "url" in result
        ? result
        : { name: who.name, avatar: who.avatar, ...result },
    );
  } catch (e) {
    return failure(e);
  }
}
