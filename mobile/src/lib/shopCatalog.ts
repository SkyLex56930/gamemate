export const collection = [
  { name: "Classique", cents: 0, detail: "Profil gratuit" },
  { name: "Brasier", cents: 299, detail: "Phénix de feu" },
  { name: "Foudre", cents: 599, detail: "Loup de foudre" },
  { name: "Dragon", cents: 999, detail: "Dragon de jade" },
  { name: "Éclipse", cents: 499, detail: "Duo animé" },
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
