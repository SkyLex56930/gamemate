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
  const { shopRequest } = require("../" + app + "/src/lib/testShop.ts");
  test(
    app + " • aperçu sans lien de paiement, inventaire et session conservés",
    async (t) => {
      let calls = 0;
      t.mock.method(globalThis, "fetch", async (url, options) => {
        calls++;
        assert.equal(url, "https://gamemate-three.vercel.app/api/boutique/app");
        assert.equal(options.headers.Authorization, "Bearer session-test");
        assert.equal(options.credentials, "omit");
        assert.equal(options.redirect, "error");
        const data = JSON.parse(options.body);
        if (data.action === "refresh")
          return Response.json({ url: "https://example.invalid", tier: 1 });
        assert.deepEqual(data, { action: "equip", target: 1, slot: "frame" });
        return Response.json({ tier: 1, frame: 1, banner: 0 });
      });
      await assert.rejects(shopRequest("B", "refresh"), /Session expirée/);
      for (const action of ["checkout", "portal"])
        await assert.rejects(
          shopRequest("A", action),
          /indisponible en aperçu/,
        );
      assert.equal(calls, 0);
      await assert.rejects(
        shopRequest("A", "refresh"),
        /Inventaire indisponible/,
      );
      assert.equal((await shopRequest("A", "equip", 1, "frame")).frame, 1);
      assert.equal(calls, 2);
    },
  );
}
test("Les collections restent en aperçu sur les trois interfaces", () => {
  for (const file of [
    "src/app/boutique/shop.tsx",
    "companion/src/pages/Shop.tsx",
    "mobile/src/components/ShopCollections.tsx",
  ]) {
    const source = text(file);
    assert.doesNotMatch(
      source,
      /checkout|stripe|portal|money\(|abonnement|4242|\/mois/i,
    );
    assert.match(source, /Voir le style classique/);
    assert.match(source, /Garder ce style/);
    assert.match(source, /Aperçu libre/);
  }
});
