export const collection = [
  { name: "Classique", cents: 0, detail: "Profil gratuit" },
  { name: "Brasier", cents: 299, detail: "Le phénix · 1 duo à vie" },
  { name: "Foudre", cents: 599, detail: "Le loup et Brasier · 2 duos à vie" },
  { name: "Dragon", cents: 999, detail: "Les 3 duos à vie" },
  { name: "Éclipse", cents: 499, detail: "HUSHBACK+ · Duo animé" },
] as const;
export const money = (n: number) =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(
    n / 100,
  );
export type Slot = "frame" | "banner" | "duo";
export type Snapshot = {
  guest?: boolean;
  name: string;
  avatar: string | null;
  tier: number;
  plus: boolean;
  renewal: boolean;
  ends: number;
  portal: boolean;
  frame: number;
  banner: number;
  review: boolean;
  state: string;
  pending: null | { target: number; processing: boolean };
};
