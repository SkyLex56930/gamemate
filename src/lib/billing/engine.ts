import { randomUUID } from "node:crypto";
import { collection, type Slot, type Snapshot } from "./catalog";
import { links, getLink } from "./links";
import type { Fact } from "./signals";

export class Trouble extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
function reject(message: string): never {
  throw new Trouble(409, message);
}
export type Offer = keyof typeof links;
const offers: Record<string, Offer> = {
  "0-1": "brasier",
  "0-2": "foudre",
  "0-3": "dragon",
  "0-4": "plus",
  "1-2": "brasier_foudre",
  "1-3": "brasier_dragon",
  "2-3": "foudre_dragon",
};
type Purchase = {
  id: string;
  from: number;
  target: number;
  cents: number;
  offer: Offer;
  expires: number;
  status:
    | "open"
    | "processing"
    | "paid"
    | "reversed"
    | "ended"
    | "overdue"
    | "failed";
  session?: string;
  subscription?: string;
  until?: number;
  cancel?: boolean;
};
export type Ledger = {
  orders: Purchase[];
  frame: number;
  banner: number;
  priorFrame: number;
  priorBanner: number;
};
export const empty = (): Ledger => ({
  orders: [],
  frame: 0,
  banner: 0,
  priorFrame: 0,
  priorBanner: 0,
});
const now = () => Math.floor(Date.now() / 1000);
export function quote(tier: number, target: number) {
  const from = target === 4 ? 0 : tier,
    offer = offers[from + "-" + target];
  if (!Number.isInteger(target) || !offer)
    reject("Ce palier est déjà inclus ou indisponible.");
  return {
    offer,
    target,
    from,
    cents: collection[target].cents - collection[from].cents,
  };
}
const pending = (o: Purchase) =>
  o.status === "open" || o.status === "processing";
function rights(l: Ledger) {
  let tier = 0,
    review = false;
  for (const o of l.orders)
    if (o.target !== 4 && o.status === "paid") {
      if (o.from === tier) tier = o.target;
      else review = true; // a refunded prerequisite must not trigger a second charge
    }
  const sub = l.orders.findLast(
    (o) => o.target === 4 && o.subscription && o.status !== "ended",
  );
  const plus = !!(sub?.status === "paid" && sub.until && sub.until > now());
  return { tier, review, sub, plus };
}
function normalize(l: Ledger) {
  const { tier, plus } = rights(l);
  for (const field of ["frame", "banner"] as const) {
    const prior = field === "frame" ? "priorFrame" : "priorBanner";
    if (l[prior] > tier) l[prior] = 0;
    if (l[field] === 4 && !plus) l[field] = l[prior];
    if (l[field] !== 4 && l[field] > tier) l[field] = 0;
  }
}
export function snapshot(l: Ledger): Omit<Snapshot, "name" | "avatar"> {
  normalize(l);
  const { tier, review, plus, sub } = rights(l),
    waiting = l.orders.find(pending);
  return {
    tier,
    review,
    plus,
    ends: sub?.until || 0,
    portal: !!sub,
    renewal: plus && !sub?.cancel,
    frame: l.frame,
    banner: l.banner,
    state: sub?.status || l.orders.at(-1)?.status || "new",
    pending: waiting
      ? { target: waiting.target, processing: waiting.status === "processing" }
      : null,
  };
}
export function equip(l: Ledger, target: number, slot: Slot) {
  normalize(l);
  const { tier, plus } = rights(l);
  if (
    !Number.isInteger(target) ||
    target < 0 ||
    (target === 4 ? !plus : target > tier) ||
    !["duo", "frame", "banner"].includes(slot)
  )
    reject("Cet objet n’est pas débloqué.");
  if (slot !== "banner") {
    l.frame = target;
    if (target !== 4) l.priorFrame = target;
  }
  if (slot !== "frame") {
    l.banner = target;
    if (target !== 4) l.priorBanner = target;
  }
}
// Project the signed facts again on every read so delivery order and retries
// cannot grant a second item. No entitlement comes from the return URL.
export function reconcile(l: Ledger, facts: Fact[], time = now()) {
  for (const o of l.orders) {
    const valid = facts.filter(
      (f) =>
        f.kind === "checkout" &&
        f.ref === o.id &&
        f.offer === o.offer &&
        f.cents === o.cents &&
        f.at <= o.expires &&
        (!o.session || o.session === f.session),
    );
    const paid = valid.find((f) => f.paid);
    const s = paid || valid.find((f) => f.failed) || valid[0];
    if (!s) {
      continue;
    }
    o.session = s.session;
    if (!paid) {
      o.status = s.failed ? "failed" : "processing";
      continue;
    }
    const bad = (pi?: string) =>
      !!pi && facts.some((f) => f.kind === "reverse" && f.pi === pi);
    if (o.target !== 4) {
      o.status = s.pi && !bad(s.pi) ? "paid" : "reversed";
      continue;
    }
    o.subscription = s.sub;
    const states = facts
      .filter((f) => f.kind === "sub" && f.sub === s.sub && f.cus === s.cus)
      .sort(
        (a, b) =>
          b.at - a.at ||
          Number(b.cancel) - Number(a.cancel) ||
          Number(b.active) - Number(a.active),
      );
    const st = states[0];
    o.cancel = !!st?.cancel;
    o.until = 0;
    if (states.some((f) => f.ended)) {
      o.status = "ended";
      continue;
    }
    if (!st || !st.active || !st.until || !st.bill) {
      o.status = st ? "overdue" : "processing";
      continue;
    }
    const bills = facts.filter(
      (f) =>
        f.kind === "bill" &&
        f.bill === st.bill &&
        f.sub === s.sub &&
        f.cus === s.cus,
    );
    const bill = bills.find((f) => f.paid && f.cents === 499);
    if (!bill) {
      o.status = bills.length ? "overdue" : "processing";
      continue;
    }
    const reversed =
      bad(bill.pi) ||
      facts.some(
        (f) => f.kind === "payment" && f.bill === bill.bill && bad(f.pi),
      );
    o.status = reversed ? "reversed" : "paid";
    o.until = st.until;
  }
  // A canceled reservation cannot be reclaimed by using a bookmarked link.
  const current = rights(l);
  l.orders = l.orders.filter(
    (o) =>
      o.status !== "failed" &&
      (o.status !== "open" ||
        (o.expires > time &&
          (o.target === 4 || (!current.review && o.from === current.tier)))),
  );
  normalize(l);
}
export type Input = {
  action: string;
  target?: number;
  cents?: number;
  slot?: Slot;
};
export function run(l: Ledger, body: Input) {
  const { action, target, cents, slot } = body;
  if (action === "checkout") {
    if (typeof target !== "number") reject("Choisis un palier.");
    const { tier, review, sub } = rights(l);
    const q = quote(tier, target);
    if (q.cents !== cents) reject("Le tarif a changé. Actualise la boutique.");
    const existing = l.orders.find(pending);
    if (existing && (existing.status !== "open" || existing.offer !== q.offer))
      reject("Une autre tentative est en cours.");
    if (target === 4 && sub)
      reject("Un abonnement de test est déjà associé à ce compte.");
    if (target !== 4 && review) reject("Un ancien palier a été remboursé.");
    const o: Purchase = existing || {
      ...q,
      id: randomUUID(),
      expires: now() + 2400,
      status: "open",
    };
    if (!existing) l.orders.push(o);
    const url = new URL(getLink(o.offer));
    if (
      url.origin !== "https://buy.stripe.com" ||
      !url.pathname.startsWith("/test_")
    )
      reject("Lien de test indisponible.");
    url.searchParams.set("client_reference_id", o.id);
    url.searchParams.set("locale", "fr");
    return { url: url.href };
  }
  if (action === "portal") {
    const portal = getLink("portal");
    if (
      !rights(l).sub ||
      !portal.startsWith("https://billing.stripe.com/p/login/test_")
    )
      reject("Aucun abonnement de test.");
    return { url: portal };
  }
  if (action === "equip") {
    if (target === undefined || !slot) reject("Choisis un objet.");
    equip(l, target, slot);
  } else if (action === "cancel") {
    l.orders = l.orders.filter((o) => o.status !== "open");
  } else if (action !== "refresh") throw new Trouble(400, "Action inconnue.");
  return snapshot(l);
}
