import Studio from "./Studio";
import "./studio.css";

export const metadata = {
  title: "Studio audio",
  description:
    "Écoute les sonneries Prisme et Aurore et les sons du Companion HUSHBACK.",
};
export default async function AudioPage({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string }>;
}) {
  return <Studio english={(await searchParams).lang === "en"} />;
}
