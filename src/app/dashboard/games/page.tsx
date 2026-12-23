import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import GamesSettingsForm from "./games-settings-form";

export const dynamic = "force-dynamic";

export default async function GamesSettingsPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("is_onboarding_complete")
    .eq("id", user.id)
    .single();

  if (!profile?.is_onboarding_complete) {
    redirect("/onboarding");
  }

  const [games, platforms, library] = await Promise.all([
    supabase
      .from("hb_game_catalog")
      .select("*")
      .order("sort_order")
      .order("name"),
    supabase
      .from("platforms")
      .select("id,name")
      .eq("is_active", true)
      .order("id"),
    supabase
      .from("user_games")
      .select(
        "game_id,platform_id,rank_text,role_text,mode_text,mic_enabled,crossplay_enabled,is_primary",
      )
      .eq("user_id", user.id)
      .order("id"),
  ]);
  if (games.error || platforms.error || library.error)
    return (
      <main className="p-8 text-white">
        Impossible de charger tes jeux. Recharge cette page pour réessayer.
      </main>
    );
  return (
    <main className="min-h-screen bg-[#08060F] text-white">
      <div className="mx-auto max-w-6xl px-5 py-8 md:px-8 md:py-12">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2 text-sm text-slate-400 transition hover:text-white"
        >
          ← Retour à mon espace
        </Link>

        <div className="mt-8">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-400">
            Profil Hushback
          </p>

          <h1 className="mt-2 text-3xl font-bold md:text-4xl">
            Mes jeux & plateformes
          </h1>

          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-400">
            Modifie les jeux auxquels tu joues, tes plateformes, ton rang, ton
            rôle et tes préférences de jeu.
          </p>
        </div>

        <div className="mt-8">
          <GamesSettingsForm
            games={games.data}
            platforms={platforms.data}
            initialSelections={library.data}
            userId={user.id}
          />
        </div>
      </div>
    </main>
  );
}
