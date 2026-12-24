// Run from the repository root with node --test distribution/collections.test.cjs
require("../tests/types.cjs");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.resolve(root, file));
const text = (file) => read(file).toString().replace(/\r\n/g, "\n");
const { gameArt } = require("../src/app/member/gameArt.ts");

test("Les 64 visuels, les prix et les règles de test sont partagés", () => {
  assert.deepEqual(
    Object.values(gameArt)
      .map(([, i]) => i)
      .sort((a, b) => a - b),
    Array.from({ length: 64 }, (_, i) => i),
  );
  for (const app of ["companion", "mobile"]) {
    assert.equal(
      text(app + "/src/components/gameArt.ts"),
      text("src/app/member/gameArt.ts"),
    );
    assert.equal(
      text(app + "/src/lib/shopCatalog.ts"),
      text("src/lib/billing/catalog.ts"),
    );
    for (const name of ["games.webp", "scenes.webp", "frames.webp"]) {
      const prefix =
        app === "mobile"
          ? "mobile/assets/hushback/"
          : "companion/public/collections/";
      assert.ok(read(prefix + name).equals(read("public/collections/" + name)));
    }
  }
  assert.equal(
    text("mobile/src/lib/testShop.ts"),
    text("companion/src/lib/testShop.ts"),
  );
});

for (const app of ["mobile", "companion"]) {
  const fake = require.resolve("../" + app + "/src/lib/supabase.ts");
  require.cache[fake] = {
    exports: {
      supabase: {
        auth: {
          getSession: async () => ({
            data: {
              session: { access_token: "session-test", user: { id: "A" } },
            },
          }),
        },
      },
    },
  };
  const { checkedLink, shopRequest } = require(
    "../" + app + "/src/lib/testShop.ts",
  );
  const checkout =
    "https://buy.stripe.com/test_abc?client_reference_id=56fbef49-2024-4d3e-80db-24933b0191c1&locale=fr";
  const portal = "https://billing.stripe.com/p/login/test_abc";
  test(
    app +
      " • seuls les liens de test de l’action demandée peuvent quitter l’application",
    () => {
      assert.equal(checkedLink("checkout", checkout), checkout);
      assert.equal(checkedLink("portal", portal), portal);
      for (const url of [
        portal,
        checkout.replace("test_", ""),
        checkout.replace("stripe.com", "stripe.com.example"),
        checkout + "&next=https://example.com",
        checkout.replace("https:", "http:"),
      ]) {
        assert.throws(() => checkedLink("checkout", url));
      }
      assert.throws(() => checkedLink("refresh", checkout));
      assert.throws(() => checkedLink("portal", portal.replace("test_", "")));
    },
  );
  test(
    app +
      " • session vérifiée avant tout envoi et montant contrôlé par le serveur",
    async (t) => {
      let calls = 0;
      t.mock.method(globalThis, "fetch", async (url, options) => {
        calls++;
        assert.equal(url, "https://gamemate-three.vercel.app/api/boutique/app");
        assert.equal(options.headers.Authorization, "Bearer session-test");
        assert.equal(options.credentials, "omit");
        assert.equal(options.redirect, "error");
        const data = JSON.parse(options.body);
        if (data.action === "refresh") return Response.json({ url: checkout });
        if (data.cents !== 700)
          return Response.json({ error: "Tarif obsolète" }, { status: 400 });
        assert.deepEqual(data, { action: "checkout", target: 3, cents: 700 });
        return Response.json({ url: checkout });
      });
      await assert.rejects(
        shopRequest("B", "checkout", 3, 700),
        /Session expirée/,
      );
      assert.equal(calls, 0);
      await assert.rejects(
        shopRequest("A", "refresh"),
        /Inventaire indisponible/,
      );
      await assert.rejects(
        shopRequest("A", "checkout", 3, 500),
        /Tarif obsolète/,
      );
      assert.deepEqual(await shopRequest("A", "checkout", 3, 700), {
        url: checkout,
      });
    },
  );
}
