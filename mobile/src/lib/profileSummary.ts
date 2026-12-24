import { supabase } from "./supabase";

export type MyProfile = {
  id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  banner_url: string | null;
  equipped_frame_id: string | null;
  equipped_banner_cosmetic_id: string | null;
  bio: string | null;
  region: string | null;
  language: string | null;
};

type UserGame = {
  game_id: string;
  platform_id: string | null;
  mic_enabled: boolean;
  crossplay_enabled: boolean;
  is_primary: boolean;
  rank_text: string | null;
  role_text: string | null;
  mode_text: string | null;
};

export type ProfileSummary = {
  profile: MyProfile;
  games: string[];
  titles: { id: number; name: string; primary: boolean; detail: string }[];
  dna: string[];
  looking: string[];
  schedule: [string, number[]][];
  partial: boolean;
  gameCount: number;
  completion: number | null;
};

export async function getMyProfileSummary(
  userId: string,
  details = false,
): Promise<ProfileSummary> {
  const { data, error } = await supabase
    .from("profiles")
    .select(
      "id,username,display_name,avatar_url,banner_url,equipped_frame_id,equipped_banner_cosmetic_id,bio,region,language",
    )
    .eq("id", userId)
    .single();
  if (error || !data) throw error ?? new Error("Profil introuvable");
  const profile = data as MyProfile;

  const [gamesResult, dnaResult, availabilityResult, lookingForResult] =
    await Promise.all([
      supabase
        .from("user_games")
        .select(
          "game_id,is_primary,rank_text,role_text,mode_text,platform_id,mic_enabled,crossplay_enabled",
        )
        .eq("user_id", userId),
      supabase.from("user_gaming_dna").select("tag_id").eq("user_id", userId),
      supabase
        .from("user_availability")
        .select("day_of_week,start_time,end_time")
        .eq("user_id", userId),
      supabase
        .from("user_looking_for")
        .select("option_id")
        .eq("user_id", userId),
    ]);
  const userGames = (gamesResult.data ?? []) as UserGame[];
  const gameIds = [...new Set(userGames.map((game) => game.game_id))];
  // Load the additional labels only on Mon profil, never on every Home refresh.
  const platformIds = [
    ...new Set(
      userGames
        .map((game) => game.platform_id)
        .filter((id): id is string => id != null),
    ),
  ];
  const dnaIds = (dnaResult.data ?? []).map((row) => row.tag_id);
  const lookingIds = (lookingForResult.data ?? []).map((row) => row.option_id);
  const empty = { data: [], error: null };
  const [catalog, platforms, traits, wants] = await Promise.all([
    gameIds.length
      ? supabase.from("games").select("id,name").in("id", gameIds)
      : empty,
    details && platformIds.length
      ? supabase.from("platforms").select("id,name").in("id", platformIds)
      : empty,
    details && dnaIds.length
      ? supabase
          .from("gaming_dna_tags")
          .select("id,label")
          .in("id", dnaIds)
          .order("sort_order")
      : empty,
    details && lookingIds.length
      ? supabase
          .from("looking_for_options")
          .select("id,label")
          .in("id", lookingIds)
          .order("sort_order")
      : empty,
  ]);
  const names = new Map(
    (catalog.data ?? []).map((item) => [String(item.id), String(item.name)]),
  );
  const devices = new Map(
    (platforms.data ?? []).map((item) => [String(item.id), String(item.name)]),
  );
  const titles = [...userGames]
    .sort((a, b) => Number(b.is_primary) - Number(a.is_primary))
    .map((game) => ({
      id: Number(game.game_id),
      name: names.get(String(game.game_id)) ?? "Jeu indisponible",
      primary: game.is_primary,
      detail: [
        devices.get(String(game.platform_id)),
        game.rank_text,
        game.role_text,
        game.mode_text,
        game.mic_enabled ? "Micro" : null,
        game.crossplay_enabled ? "Crossplay" : null,
      ]
        .filter(Boolean)
        .join(" · "),
    }));
  const games = titles.map((game) => game.name);
  const slots = new Map<string, number[]>();
  for (const row of availabilityResult.data ?? []) {
    if (!row.start_time || !row.end_time) continue;
    const time = row.start_time.slice(0, 5) + " – " + row.end_time.slice(0, 5);
    slots.set(time, [...(slots.get(time) ?? []), Number(row.day_of_week)]);
  }
  const schedule = [...slots.entries()].sort(([a], [b]) => a.localeCompare(b));
  const partial = [
    catalog,
    platforms,
    traits,
    wants,
    gamesResult,
    dnaResult,
    availabilityResult,
    lookingForResult,
  ].some((x) => !!x.error);
  // Same weighted fields as the Companion's profile completion indicator.
  const completion = [
    gamesResult,
    dnaResult,
    availabilityResult,
    lookingForResult,
  ].some((result) => result.error)
    ? null
    : calculateCompletion(
        profile,
        userGames,
        dnaResult.data?.length ?? 0,
        availabilityResult.data?.length ?? 0,
        lookingForResult.data?.length ?? 0,
      );

  return {
    profile,
    games,
    titles,
    schedule,
    partial,
    gameCount: userGames.length,
    completion,
    dna: (traits.data ?? []).map((item) => String(item.label)),
    looking: (wants.data ?? []).map((item) => String(item.label)),
  };
}

function calculateCompletion(
  profile: MyProfile,
  games: UserGame[],
  dnaCount: number,
  availabilityCount: number,
  lookingForCount: number,
): number {
  const primary = games.find((game) => game.is_primary) ?? games[0];
  return [
    profile.username?.trim() && profile.display_name?.trim() ? 10 : 0,
    profile.avatar_url ? 10 : 0,
    profile.banner_url || profile.equipped_banner_cosmetic_id ? 5 : 0,
    profile.bio && profile.bio.trim().length >= 20 ? 10 : 0,
    profile.region?.trim() && profile.language?.trim() ? 10 : 0,
    games.length ? 20 : 0,
    primary && (primary.rank_text || primary.role_text || primary.mode_text)
      ? 10
      : 0,
    dnaCount >= 3 ? 10 : 0,
    lookingForCount ? 5 : 0,
    availabilityCount ? 10 : 0,
  ].reduce((sum, points) => sum + points, 0);
}
