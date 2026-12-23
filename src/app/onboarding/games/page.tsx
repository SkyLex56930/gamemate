import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import GamesForm from "./games-form";

export const dynamic = "force-dynamic";

export default async function GamesOnboardingPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("is_onboarding_complete, onboarding_step")
    .eq("id", user.id)
    .single();

  if (profile?.is_onboarding_complete) {
    redirect("/");
  }

  if ((profile?.onboarding_step ?? 1) < 2) {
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
    <GamesForm
      initialSelections={library.data}
      userId={user.id}
      games={games.data}
      platforms={platforms.data}
    />
  );
}
