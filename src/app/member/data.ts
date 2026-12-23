import { createClient } from "@/lib/supabase/client";

export const switches = [
  ["show_bio", "Présentation", "Ta bio sur ton profil."],
  ["show_region", "Région", "La région que tu as renseignée."],
  ["show_language", "Langue", "Les langues que tu parles."],
  ["show_games", "Jeux et niveaux", "Tes jeux, tes plateformes et tes rangs."],
  ["show_gaming_dna", "Style de jeu", "Les traits de ton Gaming DNA."],
  ["show_looking_for", "Ce que tu recherches", "Tes envies de jeu en équipe."],
  [
    "show_availability",
    "Disponibilités",
    "Tes créneaux pour trouver des partenaires.",
  ],
  [
    "show_last_seen",
    "Dernière activité",
    "Tes amis peuvent voir ta dernière connexion.",
  ],
  ["allow_friend_requests", "Demandes d’ami", "Les joueurs peuvent t’ajouter."],
  [
    "allow_squad_invites",
    "Invitations de squad",
    "Les chefs de squad peuvent t’inviter.",
  ],
  [
    "allow_direct_calls",
    "Appels privés",
    "Tes amis peuvent t’appeler directement.",
  ],
] as const;
export type Field = (typeof switches)[number][0];
export type Privacy = Record<Field, boolean>;
export type Identity = {
  username: string;
  display_name: string;
  bio: string;
  region: string;
  language: string;
  avatar_url: string;
  banner_url: string;
  complete: boolean;
  version: string | null;
};
export type Account = { id: string; email: string; profile: Identity | null };
export type Game = import("./gameCatalog").Choice;
export type Slot = {
  id?: number;
  day_of_week: number;
  start_time: string;
  end_time: string;
  timezone: string;
};
type Entry = { id: number; name: string; is_active: boolean };
export type Catalog = {
  titles: import("./gameCatalog").Title[];
  platforms: Entry[];
  styles: (Entry & { category: string })[];
  goals: Entry[];
};
export type Preferences = {
  games: Game[];
  style: number[];
  goal: number[];
  slots: Slot[];
};
export const days = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];
export const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
export class Problem extends Error {}
export const conflict =
  "Tes données ont changé sur un autre appareil. Ferme le panneau et rouvre-le pour récupérer les derniers réglages.";
export function explain(err: unknown) {
  if (err instanceof Problem) return err.message;
  if (err && typeof err === "object" && "code" in err && err.code === "23505")
    return "Ce pseudo ou ce créneau est déjà utilisé.";
  return "Opération impossible. Vérifie ta connexion et réessaie.";
}
export async function verify(id: string) {
  const { data, error } = await createClient().auth.getUser();
  if (error || data.user?.id !== id)
    throw new Problem(
      "Session à vérifier. Recharge la page avant de continuer.",
    );
}
function take<T>(r: { data: T | null; error: unknown }) {
  if (r.error) throw r.error;
  if (r.data == null)
    throw new Problem("Données indisponibles. Réessaie dans un instant.");
  return r.data;
}
const columns =
  "username,display_name,bio,region,language,avatar_url,banner_url,is_onboarding_complete,updated_at";
function identity(row: Record<string, string | boolean | null>): Identity {
  function field(key: string) {
    return String(row[key] ?? "");
  }
  return {
    username: field("username"),
    display_name: field("display_name"),
    bio: field("bio"),
    region: field("region"),
    language: field("language"),
    avatar_url: field("avatar_url"),
    banner_url: field("banner_url"),
    complete: !!row.is_onboarding_complete,
    version: field("updated_at") || null,
  };
}
export async function readProfile(id: string) {
  return identity(
    take(
      await createClient()
        .from("profiles")
        .select(columns)
        .eq("id", id)
        .single(),
    ),
  );
}
export async function saveProfile(
  id: string,
  next: Identity,
  file: File | null,
) {
  const db = createClient();
  const { display_name, username, bio, language, region } = next;
  if (!display_name.trim() || username.trim().length < 3)
    throw new Problem(
      "Renseigne ton nom et un pseudo d’au moins 3 caractères.",
    );
  await verify(id);
  const changes: Record<string, string | null> = {
    display_name: display_name.trim(),
    username: username.trim(),
    bio: bio.trim() || null,
    language: language.trim() || null,
    region: region.trim() || null,
    updated_at: new Date().toISOString(),
  };
  if (file) {
    const ext = avatarType(file);
    const path = id + "/avatar/" + crypto.randomUUID() + "." + ext;
    const media = db.storage.from("profile-media");
    take(
      await media.upload(path, file, {
        contentType: file.type,
        upsert: false,
        cacheControl: "3600",
      }),
    );
    changes.avatar_url = media.getPublicUrl(path).data.publicUrl;
  }
  let request = db.from("profiles").update(changes).eq("id", id);
  if (next.version) request = request.eq("updated_at", next.version);
  const result = await request.select(columns).maybeSingle();
  if (!result.error && !result.data) throw new Problem(conflict);
  return identity(take(result));
}
export function avatarType(file: File) {
  const ext = (
    { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" } as Record<
      string,
      string
    >
  )[file.type];
  if (!ext || file.size > 5242880 || !file.size)
    throw new Problem("Choisis une image JPG, PNG ou WebP de 5 Mo maximum.");
  return ext;
}
function asPrivacy(row: Record<string, unknown>, id: string) {
  if (
    row.user_id !== id ||
    switches.some(([key]) => typeof row[key] !== "boolean")
  )
    throw new Problem(
      "Réglages de confidentialité incomplets. Réessaie plus tard.",
    );
  return Object.fromEntries(
    switches.map(([key]) => [key, row[key]]),
  ) as Privacy;
}
export async function readPrivacy(id: string) {
  return asPrivacy(
    take(await createClient().rpc("get_my_profile_privacy")),
    id,
  );
}
export async function savePrivacy(id: string, before: Privacy, next: Privacy) {
  await verify(id);
  if (!same(await readPrivacy(id), before)) throw new Problem(conflict);
  const args = Object.fromEntries(
    switches.map(([key]) => ["p_" + key, next[key]]),
  );
  const result = take(
    await createClient().rpc("update_my_profile_privacy_v16", args),
  );
  return asPrivacy(result, id);
}
export async function catalog(): Promise<Catalog> {
  const db = createClient();
  const [titles, platforms, styles, goals] = await Promise.all([
    db.from("hb_game_catalog").select("*").order("sort_order").order("name"),
    db
      .from("platforms")
      .select("id,name,is_active")
      .eq("is_active", true)
      .order("id"),
    db
      .from("gaming_dna_tags")
      .select("id,name:label,is_active,category")
      .order("sort_order"),
    db
      .from("looking_for_options")
      .select("id,name:label,is_active")
      .order("sort_order"),
  ]);
  return {
    titles: take(titles),
    platforms: take(platforms),
    styles: take(styles),
    goals: take(goals),
  };
}
export async function preferences(id: string): Promise<Preferences> {
  const db = createClient();
  const [games, style, goal, slots] = await Promise.all([
    db
      .from("user_games")
      .select(
        "game_id,platform_id,rank_text,role_text,mode_text,mic_enabled,crossplay_enabled,is_primary",
      )
      .eq("user_id", id)
      .order("id"),
    db
      .from("user_gaming_dna")
      .select("tag_id")
      .eq("user_id", id)
      .order("tag_id"),
    db
      .from("user_looking_for")
      .select("option_id")
      .eq("user_id", id)
      .order("option_id"),
    db
      .from("user_availability")
      .select("id,day_of_week,start_time,end_time,timezone")
      .eq("user_id", id)
      .order("id"),
  ]);
  return {
    games: take(games),
    style: take(style).map((x) => x.tag_id),
    goal: take(goal).map((x) => x.option_id),
    slots: take(slots),
  };
}
// Only touch the edited group. Keep existing ranks, roles and per-day time zones.
export async function saveGroup(
  id: string,
  before: Preferences,
  next: Preferences,
  key: keyof Preferences,
) {
  const db = createClient();
  await verify(id);
  if (!same((await preferences(id))[key], before[key]))
    throw new Problem(conflict);
  if (key === "games") {
    if (next.games.some((g) => !g.platform_id))
      throw new Problem("Choisis une plateforme pour chaque jeu.");
    if (
      new Set(next.games.map((g) => g.game_id + "/" + g.platform_id)).size !==
      next.games.length
    )
      throw new Problem("Ce jeu existe déjà sur cette plateforme.");
    const games = next.games.some((g) => g.is_primary)
      ? next.games
      : next.games.map((g, i) => ({ ...g, is_primary: i === 0 }));
    take(await db.rpc("save_my_games_v22", { p_games: games }));
  } else if (key === "slots") {
    // The editor only changes a single slot at a time.
    const old = before.slots.find(
      (a) => !next.slots.some((b) => a.id === b.id && same(a, b)),
    );
    const slot = next.slots.find(
      (a) => !before.slots.some((b) => a.id === b.id && same(a, b)),
    );
    if (slot) {
      if (
        !slot.start_time ||
        !slot.end_time ||
        slot.start_time.slice(0, 5) >= slot.end_time.slice(0, 5)
      )
        throw new Problem(
          "Choisis une heure de fin après le début du créneau.",
        );
      const { day_of_week, start_time, end_time, timezone } = slot;
      const values = { day_of_week, start_time, end_time, timezone };
      if (old)
        take(
          await db
            .from("user_availability")
            .update(values)
            .eq("user_id", id)
            .eq("id", old.id!)
            .select("id")
            .single(),
        );
      else
        take(
          await db
            .from("user_availability")
            .insert({ ...values, user_id: id })
            .select("id")
            .single(),
        );
    } else if (old)
      take(
        await db
          .from("user_availability")
          .delete()
          .eq("user_id", id)
          .eq("id", old.id!)
          .select("id")
          .single(),
      );
  } else {
    const table = key === "style" ? "user_gaming_dna" : "user_looking_for";
    const col = key === "style" ? "tag_id" : "option_id";
    const added = next[key].filter((x) => !before[key].includes(x));
    const removed = before[key].filter((x) => !next[key].includes(x));
    if (key === "style" && next.style.length > 8)
      throw new Problem("Choisis jusqu’à huit critères.");
    if (added.length)
      take(
        await db
          .from(table)
          .insert(added.map((v) => ({ user_id: id, [col]: v })))
          .select(col),
      );
    if (removed.length) {
      const rows = take(
        await db
          .from(table)
          .delete()
          .eq("user_id", id)
          .in(col, removed)
          .select(col),
      );
      if (rows.length !== removed.length) throw new Problem(conflict);
    }
  }
  return preferences(id);
}
