import { ready } from "@/lib/billing/links";
import { store, json, failure } from "@/lib/billing/server";
import { verify } from "@/lib/billing/signals";
export const runtime = "nodejs";
export async function GET() {
  try {
    return json({
      mode: "test",
      ready: ready() && (await store("ready")) === true,
    });
  } catch {
    return json({ mode: "test", ready: false }, 503);
  }
}
export async function POST(req: Request) {
  try {
    const sig = req.headers.get("stripe-signature");
    if (!sig || Number(req.headers.get("content-length")) > 1048576)
      return json({ received: false }, 400);
    const raw = await req.text();
    if (raw.length > 1048576) return json({ received: false }, 413);
    const signal = verify(raw, sig);
    if (signal && (await store("signal", null, 0, signal)) !== true)
      throw new Error("Storage failed");
    return json({ received: true });
  } catch (e) {
    return failure(e);
  }
}
