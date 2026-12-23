// Stripe Sandbox only. The checkout link is returned after authenticating the player.
export const links = {
  foudre_dragon: {
    id: "plink_1Upy3wQAn5tPSHuPGhd3NFqE",
  },
  brasier_dragon: {
    id: "plink_1Upy3sQAn5tPSHuP1PQfKJDu",
  },
  brasier_foudre: {
    id: "plink_1Upy3mQAn5tPSHuPOqRuUmzV",
  },
  plus: {
    id: "plink_1Upy3hQAn5tPSHuPBojR67bV",
  },
  dragon: {
    id: "plink_1Upy3dQAn5tPSHuP6cGuUodn",
  },
  foudre: {
    id: "plink_1Upy3aQAn5tPSHuPdT3mPJON",
  },
  brasier: {
    id: "plink_1Upy3TQAn5tPSHuPVbmgFGgt",
  },
} as const;
export function getLink(name: keyof typeof links | "portal") {
  const config = JSON.parse(process.env.HB_SANDBOX_URLS || "{}");
  const url = config[name];
  if (typeof url !== "string") throw new Error("Missing test URL");
  return url;
}
export function ready() {
  return (
    Object.keys(links).every((k) =>
      getLink(k as keyof typeof links).startsWith(
        "https://buy.stripe.com/test_",
      ),
    ) &&
    getLink("portal").startsWith("https://billing.stripe.com/p/login/test_")
  );
}
export const plusPrice = "price_1UpxfmQAn5tPSHuPdkQ1gBFX";
