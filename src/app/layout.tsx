import type { Metadata, Viewport } from "next";
import "./globals.css";

const title = "HUSHBACK — Trouve ta squad";
const description =
  "Trouve des joueurs de ton niveau, passe en vocal et organise tes parties. Télécharge Hushback gratuitement sur Windows et Android.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://gamemate-three.vercel.app"),
  title: { default: title, template: "%s | HUSHBACK" },
  description,
  applicationName: "Hushback",
  keywords: ["Hushback", "gaming", "chat vocal", "squad", "LFG", "recherche de joueurs"],
  icons: { icon: "/hushback/favicon.svg", apple: "/hushback/apple-touch-icon.png" },
  openGraph: {
    title,
    description,
    type: "website",
    locale: "fr_FR",
    siteName: "Hushback",
    images: [{ url: "/hushback/share.jpg", width: 1200, height: 630, alt: "Hushback" }],
  },
  twitter: { card: "summary_large_image", title, description, images: ["/hushback/share.jpg"] },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#08060f",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
