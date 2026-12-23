import Stripe from "stripe";
import { links, plusPrice } from "./links";
import { Trouble } from "./engine";

export type Fact = {
  id: string;
  at: number;
  kind: "checkout" | "sub" | "bill" | "payment" | "reverse";
  ref?: string;
  session?: string;
  offer?: string;
  cents?: number;
  paid?: boolean;
  failed?: boolean;
  sub?: string;
  cus?: string;
  pi?: string;
  bill?: string;
  active?: boolean;
  ended?: boolean;
  until?: number;
  cancel?: boolean;
};
function id(v: string | { id: string } | null | undefined) {
  return typeof v === "string" ? v : v?.id;
}
export function verify(
  raw: string,
  sig: string,
  secret = process.env.HB_STRIPE_TEST_SIGNING_SECRET,
) {
  if (!secret?.startsWith("whsec_"))
    throw new Trouble(503, "Signature indisponible.");
  let event: Stripe.Event;
  try {
    event = Stripe.webhooks.constructEvent(raw, sig, secret, 300);
  } catch {
    throw new Trouble(400, "Signature invalide.");
  }
  if (event.livemode !== false)
    throw new Trouble(400, "Seuls les essais sont autorisés.");
  return extract(event);
}
export function extract(e: Stripe.Event): Fact | null {
  const base = { id: e.id, at: e.created };
  const app = "hushback_store_test";
  if (e.livemode !== false || !e.id?.startsWith("evt_")) return null;
  switch (e.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
    case "checkout.session.async_payment_failed": {
      const s = e.data.object;
      if (
        s.livemode !== false ||
        s.status !== "complete" ||
        !s.id.startsWith("cs_test_") ||
        s.metadata?.app !== app ||
        !s.client_reference_id ||
        !/^[a-f0-9-]{36}$/.test(s.client_reference_id)
      )
        return null;
      const offer = Object.keys(links).find(
        (k) => links[k as keyof typeof links].id === id(s.payment_link),
      );
      if (
        !offer ||
        s.metadata.offer !== offer ||
        s.mode !== (offer === "plus" ? "subscription" : "payment")
      )
        return null;
      // With Adaptive Pricing, Stripe reports the integration amounts separately
      // from presentment details. Never infer payment from browser parameters.
      if (s.currency !== "eur" || !s.amount_total) return null;
      return {
        ...base,
        kind: "checkout",
        ref: s.client_reference_id,
        offer,
        session: s.id,
        paid:
          s.payment_status === "paid" &&
          e.type !== "checkout.session.async_payment_failed",
        failed: e.type === "checkout.session.async_payment_failed",
        cents: s.amount_total,
        sub: id(s.subscription),
        cus: id(s.customer),
        pi: id(s.payment_intent),
      };
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
    case "customer.subscription.paused":
    case "customer.subscription.resumed": {
      const s = e.data.object,
        i = s.items.data[0];
      if (
        s.livemode !== false ||
        s.metadata?.app !== app ||
        s.metadata.offer !== "plus"
      )
        return null;
      return {
        ...base,
        kind: "sub",
        cus: id(s.customer),
        sub: s.id,
        bill: id(s.latest_invoice),
        active:
          s.status === "active" &&
          !s.pause_collection &&
          s.items.data.length === 1 &&
          i?.price.id === plusPrice &&
          i.quantity === 1,
        until: Math.min(i?.current_period_end || 0, s.cancel_at || Infinity),
        cancel: s.cancel_at_period_end || !!s.cancel_at,
        ended:
          e.type === "customer.subscription.deleted" ||
          ["canceled", "incomplete_expired"].includes(s.status),
      };
    }
    case "invoice.paid":
    case "invoice.payment_failed": {
      const b = e.data.object,
        details = b.parent?.subscription_details;
      if (
        b.livemode !== false ||
        !details ||
        b.currency !== "eur" ||
        (details.metadata?.app && details.metadata.app !== app)
      )
        return null;
      return {
        ...base,
        kind: "bill",
        bill: b.id,
        cus: id(b.customer),
        sub: id(details.subscription),
        paid: b.status === "paid" && e.type === "invoice.paid",
        cents: b.amount_paid,
      };
    }
    case "invoice_payment.paid": {
      const p = e.data.object;
      if (
        p.livemode !== false ||
        p.currency !== "eur" ||
        p.amount_paid !== 499 ||
        !p.payment.payment_intent
      )
        return null;
      return {
        ...base,
        kind: "payment",
        bill: id(p.invoice),
        pi: id(p.payment.payment_intent),
      };
    }
    case "charge.refunded":
    case "charge.dispute.created": {
      const c = e.data.object;
      if (c.livemode !== false || !c.payment_intent) return null;
      return { ...base, kind: "reverse", pi: id(c.payment_intent) };
    }
    default:
      return null;
  }
}
