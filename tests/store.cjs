require("./types.cjs");
const test = require("node:test"),
  assert = require("node:assert/strict"),
  crypto = require("node:crypto"),
  fs = require("node:fs"),
  path = require("node:path");
const Stripe = require("stripe");
const { PGlite } = require("@electric-sql/pglite");
const {
  empty,
  run,
  reconcile,
  snapshot,
  quote,
} = require("../src/lib/billing/engine.ts");
const { links, plusPrice, getLink } = require("../src/lib/billing/links.ts");
process.env.HB_SANDBOX_URLS = JSON.stringify({
  ...Object.fromEntries(
    Object.keys(links).map((k) => [k, "https://buy.stripe.com/test_" + k]),
  ),
  portal: "https://billing.stripe.com/p/login/test_example",
});
const { verify } = require("../src/lib/billing/signals.ts");
const mod = require("node:module"),
  resolver = mod._resolveFilename;
mod._resolveFilename = function (s, ...args) {
  if (s.startsWith("@/")) s = path.join(__dirname, "../src", s.slice(2));
  return resolver.call(this, s, ...args);
};
const dbfile = require.resolve("../src/lib/supabase/server.ts");
let user = null;
require.cache[dbfile] = {
  exports: {
    createClient: async () => ({
      auth: { getUser: async () => ({ data: { user } }) },
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: { display_name: "Testeur" } }),
          }),
        }),
      }),
    }),
  },
};
const { change } = require("../src/lib/billing/server.ts");
const { POST: action } = require("../src/app/api/boutique/route.ts");
const { POST: notify } = require("../src/app/api/stripe/webhook/route.ts");
const site = "https://gamemate-three.vercel.app";
const secret = "whsec_" + crypto.randomBytes(32).toString("hex");
process.env.HB_STRIPE_TEST_SIGNING_SECRET = secret;
const now = Math.floor(Date.now() / 1000);
const check = (target, cents) => ({ action: "checkout", target, cents });
const equip = (target, slot = "duo") => ({ action: "equip", target, slot });
const refresh = { action: "refresh" };
const meta = { app: "hushback_store_test", offer: "plus" };
function signed(type, data, time = now, real = false) {
  const payload = JSON.stringify({
    id: "evt_" + crypto.randomUUID(),
    livemode: real,
    created: time,
    type,
    data: { object: { livemode: false, ...data } },
  });
  const sig = Stripe.webhooks.generateTestHeaderString({ payload, secret });
  return { payload, sig, take: () => verify(payload, sig) };
}
function checkout(o, extra = {}) {
  return signed("checkout.session.completed", {
    id: "cs_test_" + o.id,
    client_reference_id: o.id,
    payment_link: links[o.offer].id,
    metadata: { ...meta, offer: o.offer },
    mode: o.target === 4 ? "subscription" : "payment",
    currency: "eur",
    amount_total: o.cents,
    status: "complete",
    payment_status: "paid",
    customer: "cus_A",
    ...(o.target === 4
      ? { subscription: "sub_A" }
      : { payment_intent: "pi_" + o.id }),
    ...extra,
  });
}
function sub(status = "active", time = now, cancel = false, bill = "in_A") {
  return signed(
    "customer.subscription.updated",
    {
      id: "sub_A",
      customer: "cus_A",
      metadata: meta,
      status,
      cancel_at_period_end: cancel,
      items: {
        data: [
          {
            price: { id: plusPrice },
            quantity: 1,
            current_period_end: now + 3600,
          },
        ],
      },
      latest_invoice: bill,
    },
    time,
  ).take();
}
function invoice(id = "in_A") {
  return signed("invoice.paid", {
    id,
    status: "paid",
    amount_paid: 499,
    currency: "eur",
    customer: "cus_A",
    parent: { subscription_details: { subscription: "sub_A", metadata: meta } },
  }).take();
}
function buy(l, t, c) {
  run(l, check(t, c));
  let f = checkout(l.orders.at(-1)).take();
  reconcile(l, [f]);
  return f;
}
test("4 offres et 3 différences exactes", () => {
  for (let [f, t, c] of [
    [0, 1, 299],
    [0, 2, 599],
    [0, 3, 999],
    [0, 4, 499],
    [1, 2, 300],
    [1, 3, 700],
    [2, 3, 400],
    [3, 4, 499],
  ])
    assert.equal(quote(f, t).cents, c);
  for (let [f, t] of [
    [1, 1],
    [3, 2],
    [0, 0],
    [0, "1"],
    [0, 8],
  ])
    assert.throws(() => quote(f, t));
  for (let k of Object.keys(links))
    assert.match(getLink(k), /^https:\/\/buy\.stripe\.com\/test_/);
});
test("seuls les joueurs connectés peuvent commencer, même avec un faux retour", async () => {
  const post = (body, origin = site) =>
    action(
      new Request(site + "/api/boutique", {
        method: "POST",
        headers: {
          host: new URL(site).host,
          origin,
          "content-type": "application/json",
        },
        body: JSON.stringify(body),
      }),
    );
  assert.equal((await post(refresh, "https://other.invalid")).status, 403);
  for (let body of [
    check(3, 999),
    equip(4),
    { action: "cancel" },
    { action: "portal" },
  ])
    assert.equal((await post(body)).status, 401);
  const data = await (
    await post({ ...refresh, success: true, tier: 3, plus: true })
  ).json();
  assert(data.guest && !data.plus && data.tier === 0);
});
test("Aperçu web • domaines autorisés, même origine et aucune sortie vers un paiement", async (t) => {
  function post(host, origin, body = refresh) {
    return action(
      new Request(host + "/api/boutique", {
        method: "POST",
        headers: {
          host: new URL(host).host,
          origin,
          "content-type": "application/json",
        },
        body: JSON.stringify(body),
      }),
    );
  }
  const branded = "https://site.example";
  const previous = process.env.NEXT_PUBLIC_SITE_URL;
  t.after(() => {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = previous;
  });
  delete process.env.NEXT_PUBLIC_SITE_URL;
  assert.equal((await post(branded, branded)).status, 403);
  process.env.NEXT_PUBLIC_SITE_URL = branded;
  const addresses = [site, branded, "https://www.site.example"];
  for (const [host, origin] of [
    [site, branded],
    [branded, site],
    ["https://site.example.invalid", "https://site.example.invalid"],
  ])
    assert.equal((await post(host, origin)).status, 403);
  for (const address of addresses) {
    const guest = await post(address, address);
    assert.equal((await guest.json()).guest, true);
  }
  user = { id: crypto.randomUUID() };
  t.after(() => {
    user = null;
  });
  for (const address of addresses)
    for (const body of [check(1, 299), check(4, 499), { action: "portal" }]) {
      const res = await post(address, address, body);
      assert.equal(res.status, 403);
      assert.equal("url" in (await res.json()), false);
    }
});
test("prix forgé, cadeau indu et double clic", () => {
  const l = empty();
  assert.throws(() => run(l, check(3, 700)));
  assert.throws(() => run(l, equip(3)));
  const a = run(l, check(3, 999));
  assert.deepEqual(a, run(l, check(3, 999)));
  assert.equal(l.orders.length, 1);
  assert.throws(() => run(l, check(1, 299)));
  assert.equal(
    new URL(a.url).searchParams.get("client_reference_id"),
    l.orders[0].id,
  );
  assert.equal(run(l, refresh).tier, 0);
});
test("mauvaise devise, montant, référence, lien ou environnement", () => {
  const l = empty();
  run(l, check(1, 299));
  const o = l.orders[0];
  for (const extra of [
    { currency: "usd" },
    { amount_total: 1 },
    { client_reference_id: crypto.randomUUID() },
    { payment_link: links.dragon.id },
    { livemode: true },
    { mode: "subscription" },
    { status: "open" },
  ]) {
    reconcile(l, [checkout(o, extra).take()].filter(Boolean));
    assert.equal(snapshot(l).tier, 0);
  }
});
test("signature, horodatage, corps modifié et événement réel rejetés", async () => {
  const e = signed("charge.refunded", { payment_intent: "pi_ref" });
  assert.throws(() => verify(e.payload + " ", e.sig));
  assert.throws(() => signed("invoice.paid", {}, now, true).take());
  assert.throws(() =>
    verify(
      e.payload,
      Stripe.webhooks.generateTestHeaderString({
        payload: e.payload,
        secret,
        timestamp: 1,
      }),
    ),
  );
  const response = await notify(
    new Request(site + "/api/stripe/webhook", {
      method: "POST",
      headers: { "stripe-signature": e.sig },
      body: e.payload + " ",
    }),
  );
  assert.equal(response.status, 400);
});
test("une tentative annulée ou expirée ne peut pas être réutilisée", () => {
  for (let cancel of [true, false]) {
    const l = empty();
    run(l, check(1, 299));
    const f = checkout(l.orders[0]).take();
    if (cancel) run(l, { action: "cancel" });
    else reconcile(l, [], now + 2401);
    reconcile(l, [f]);
    assert.equal(snapshot(l).tier, 0);
    assert.equal(snapshot(l).pending, null);
  }
});
test("paiement différé et livraison en double", () => {
  const l = empty();
  run(l, check(1, 299));
  const o = l.orders[0];
  const p = checkout(o, { payment_status: "unpaid" }).take(),
    f = checkout(o).take();
  reconcile(l, [p]);
  assert.equal(snapshot(l).pending.processing, true);
  reconcile(l, [f, p, f]);
  assert.equal(snapshot(l).tier, 1);
  assert.equal(l.orders.length, 1);
});
test("Brasier puis Dragon, cumul, équipement et remboursement", () => {
  const l = empty();
  const b = buy(l, 1, 299),
    d = buy(l, 3, 700);
  assert.equal(run(l, equip(2, "frame")).frame, 2);
  assert.equal(run(l, equip(3, "banner")).banner, 3);
  reconcile(l, [
    b,
    d,
    signed("charge.refunded", { payment_intent: d.pi }).take(),
  ]);
  assert.equal(snapshot(l).tier, 1);
  assert.equal(snapshot(l).banner, 0);
});
test("remboursement d’un prérequis, commande ouverte ou déjà validée", () => {
  const l = empty();
  const b = buy(l, 1, 299);
  run(l, check(3, 700));
  const rev = signed("charge.refunded", { payment_intent: b.pi }).take();
  const paid = structuredClone(l);
  reconcile(l, [b, rev]);
  assert.equal(snapshot(l).pending, null);
  assert.throws(() => run(l, check(3, 700)));
  reconcile(paid, [b, rev, checkout(paid.orders[1]).take()]);
  assert.equal(snapshot(paid).review, true);
});
test("abonnement lié au bon client et à la facture payée, impayé et retour au style permanent", () => {
  const l = empty();
  buy(l, 2, 599);
  run(l, equip(2));
  run(l, check(4, 499));
  const a = checkout(l.orders[1]).take(),
    s = sub(),
    b = invoice();
  reconcile(l, [a]);
  assert(!snapshot(l).plus);
  reconcile(l, [a, s, { ...b, cus: "cus_wrong" }]);
  assert(!snapshot(l).plus);
  reconcile(l, [s, b, a]);
  assert(snapshot(l).plus);
  run(l, equip(4));
  assert.match(
    run(l, { action: "portal" }).url,
    /^https:\/\/billing\.stripe\.com\/p\/login\/test_/,
  );
  assert.throws(() => run(l, check(4, 499)));
  reconcile(l, [a, s, b, sub("active", now + 1, true)]);
  assert(!snapshot(l).renewal && snapshot(l).plus);
  reconcile(l, [a, b, sub("past_due", now + 2), s]);
  assert(!snapshot(l).plus);
  assert.equal(snapshot(l).frame, 2);
  reconcile(l, [a, b, sub("canceled", now + 3), s]);
  assert(!snapshot(l).portal);
  assert.equal(snapshot(l).tier, 2);
});
test("renouvellement sans facture, fin de période et remboursement de la facture", () => {
  const l = empty();
  run(l, check(4, 499));
  const a = checkout(l.orders[0]).take(),
    s = sub(),
    b = invoice();
  reconcile(l, [a, b, { ...s, until: now - 1 }]);
  assert(!snapshot(l).plus);
  reconcile(l, [a, b, sub("active", now + 2, false, "in_B")]);
  assert(!snapshot(l).plus);
  const pay = signed("invoice_payment.paid", {
    invoice: b.bill,
    currency: "eur",
    amount_paid: 499,
    payment: { payment_intent: "pi_month" },
  }).take();
  reconcile(l, [
    a,
    b,
    s,
    pay,
    signed("charge.refunded", { payment_intent: "pi_month" }).take(),
  ]);
  assert(!snapshot(l).plus);
});
test("PostgreSQL, droits, commandes simultanées, rattachement, anti-rejeu et isolation entre joueurs", async () => {
  const pg = new PGlite(),
    token = crypto.randomBytes(48).toString("hex"),
    hash = crypto.createHash("sha256").update(token).digest("hex");
  const alice = crypto.randomUUID(),
    bob = crypto.randomUUID();
  const access = async (cmd, uid = null, rev = 0, doc = null) =>
    (
      await pg.query("select public.hb_shop_test_v27($1,$2,$3,$4) as v", [
        cmd,
        uid,
        rev,
        doc ? JSON.stringify(doc) : null,
      ])
    ).rows[0].v;
  try {
    await pg.exec(
      "create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);insert into auth.users values ('" +
        alice +
        "'),('" +
        bob +
        "')",
    );
    const sql = fs
      .readFileSync(path.resolve("SUPABASE_HB_SHOP_TEST_V27.sql"), "utf8")
      .replace("__TOKEN_DIGEST__", hash);
    await pg.exec(sql);
    await pg.exec(sql);
    for (const role of ["authenticated", "anon"]) {
      await pg.exec("reset role;set role " + role);
      await assert.rejects(pg.exec("select * from hb_shop_test.players"));
      await assert.rejects(access("load", alice));
      await assert.rejects(access("signal", null, 0, { id: "evt_foo" }));
    }
    await pg.query("select set_config('request.headers',$1,false)", [
      JSON.stringify({ "x-hb-store": token }),
    ]);
    assert.equal(await access("ready"), true);
    const [a, b] = await Promise.all([
      change(alice, check(1, 299), access),
      change(alice, check(1, 299), access),
    ]);
    assert.equal(a.url, b.url);
    const o = (await access("load", alice)).ledger.orders[0];
    const f = checkout(o).take();
    for (let i = 0; i < 2; i++) await access("signal", null, 0, f);
    assert.equal((await access("load", alice)).facts.length, 1);
    assert.equal((await change(alice, refresh, access)).tier, 1);
    assert.equal((await change(bob, refresh, access)).tier, 0);
    await change(alice, check(4, 499), access);
    const s = checkout((await access("load", alice)).ledger.orders[1]).take();
    for (const doc of [invoice(), sub(), s])
      await access("signal", null, 0, doc);
    assert((await change(alice, refresh, access)).plus);
    await access(
      "signal",
      null,
      0,
      signed("charge.refunded", { payment_intent: f.pi }).take(),
    );
    assert.equal((await change(alice, refresh, access)).tier, 0);
  } finally {
    await pg.close();
  }
});

test("Boutique native • origine Windows, session mobile et même inventaire par joueur", async (t) => {
  const { POST, OPTIONS } = require("../src/app/api/boutique/app/route.ts");
  const origin = "http://tauri.localhost";
  function req(headers, body = refresh) {
    return new Request(site + "/api/boutique/app", {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
  }
  const headers = { origin, authorization: "Bearer valid" };
  assert.equal(OPTIONS(req(headers)).status, 204);
  assert.equal(OPTIONS(req({ origin: site })).status, 403);
  assert.equal((await POST(req({ cookie: "S=abc" }))).status, 401);
  assert.equal(
    (await POST(req({ ...headers, origin: "https://tauri.localhost.example" })))
      .status,
    403,
  );
  assert.equal(
    (await POST(req(headers, { ...refresh, uid: "autre" }))).status,
    400,
  );
  const vars = {
    NEXT_PUBLIC_SUPABASE_URL: "https://fixture.invalid",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "fixture",
    HB_SANDBOX_STORE_TOKEN: "fixture",
  };
  for (const key in vars) {
    const was = process.env[key];
    t.after(() => {
      if (was === undefined) delete process.env[key];
      else process.env[key] = was;
    });
    process.env[key] = vars[key];
  }
  const uid = crypto.randomUUID();
  let reads = 0;
  t.mock.method(globalThis, "fetch", async (input, params) => {
    const u = new URL(input.url || input);
    const auth = new Headers(params?.headers || input.headers).get(
      "authorization",
    );
    if (u.pathname === "/auth/v1/user")
      return auth === "Bearer valid"
        ? Response.json({ id: uid })
        : Response.json({ message: "expired" }, { status: 401 });
    if (u.pathname === "/rest/v1/profiles") {
      assert.equal(auth, "Bearer valid");
      assert.equal(u.searchParams.get("id"), "eq." + uid);
      return Response.json([{ display_name: "Testeur" }]);
    }
    assert.equal(u.pathname, "/rest/v1/rpc/hb_shop_test_v27");
    const body = JSON.parse(params.body);
    assert.equal(body.player, uid);
    if (body.cmd === "load") {
      reads++;
      return Response.json({ rev: 1, facts: [] });
    }
    return Response.json(true);
  });
  assert.equal(
    (await POST(req({ authorization: "Bearer expired" }))).status,
    401,
  );
  assert.equal(reads, 0);
  const pc = await POST(req(headers));
  assert.equal(pc.headers.get("access-control-allow-origin"), origin);
  assert.equal((await pc.json()).name, "Testeur");
  const mobile = { authorization: headers.authorization };
  assert.equal((await (await POST(req(mobile))).json()).tier, 0);
  for (const client of [headers, mobile]) {
    for (const body of [check(1, 299), check(4, 499), { action: "portal" }]) {
      const result = await POST(req(client, body));
      assert.equal(result.status, 403);
      assert.equal("url" in (await result.json()), false);
    }
  }
  assert.equal(reads, 2);
  assert.equal((await POST(req(mobile, equip(1)))).status, 409);
  assert.equal((await POST(req(headers, equip(0)))).status, 200);
});
