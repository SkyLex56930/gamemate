import Shop from "./shop";
import "./shop.css";
export const metadata = {
  title: "Boutique · Aperçu des collections",
  description:
    "Essaie librement les cadres et les bannières Brasier, Foudre, Dragon et Éclipse sur ton avatar.",
  robots: { index: false, follow: false },
};
export default function Page() {
  return <Shop />;
}
