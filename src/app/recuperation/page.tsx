import Link from "next/link";
import Recovery from "./Recovery";
import "../access.css";

export const metadata = {
  title: "Récupération du compte",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function RecoveryPage() {
  return (
    <main className="access">
      <div className="access-inner min-w-0">
        <div className="access-card">
          <Link prefetch={false} className="access-logo" href="/" aria-label="HUSHBACK · Accueil" />
          <Recovery />
        </div>
      </div>
    </main>
  );
}
