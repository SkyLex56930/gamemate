import Shop from "./shop";
import "./shop.css";
export const metadata = {
  title: "Boutique · Collections en test",
  description:
    "Essaie les cadres et bannières Brasier, Foudre, Dragon et Éclipse. Sans débit réel.",
  robots: { index: false, follow: false },
};
export default function Page() {
  return <Shop />;
}
