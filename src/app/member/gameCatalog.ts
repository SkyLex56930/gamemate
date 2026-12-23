export type Title = {
  id: number;
  name: string;
  genre: string | null;
  aliases: string[];
  modes: string[];
  roles: string[];
  ranks: string[];
  platform_ids: number[];
  crossplay_ids: number[];
  hint: string | null;
};
export type Choice = {
  game_id: number;
  platform_id: number | null;
  is_primary: boolean;
  rank_text: string | null;
  role_text: string | null;
  mode_text: string | null;
  mic_enabled: boolean;
  crossplay_enabled: boolean;
};
export type Device = { id: number; name: string };
export const groupNames: Record<string, string> = {
  vibe: "Ambiance",
  style: "Façon de jouer",
  communication: "Vocal",
  availability: "Rythme",
  activity: "Activités",
};
export function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}
export function findTitles(
  list: Title[],
  query: string,
  device: number,
  genre: string,
) {
  const key = normalize(query);
  return list.filter(
    (g) =>
      (!device || supports(g, device)) &&
      (!genre || g.genre === genre) &&
      [g.name, ...g.aliases, g.genre || ""].some((s) =>
        normalize(s).includes(key),
      ),
  );
}
export function supports(g: Title, p: number) {
  return !g.platform_ids.length || g.platform_ids.map(Number).includes(p);
}
export function crossplay(g: Title | undefined, p: number | null) {
  return !!p && !!g?.crossplay_ids.map(Number).includes(p);
}
export function taken(rows: Choice[], id: number, p: number, except = -1) {
  return rows.some(
    (row, i) => i !== except && row.game_id === id && row.platform_id === p,
  );
}
export function newChoice(id: number, p: number, first: boolean): Choice {
  return {
    game_id: id,
    platform_id: p,
    is_primary: first,
    rank_text: null,
    role_text: null,
    mode_text: null,
    mic_enabled: false,
    crossplay_enabled: false,
  };
}
export function updateChoice(
  rows: Choice[],
  at: number,
  patch: Partial<Choice> | null,
): Choice[] {
  const next = rows.flatMap((row, i) =>
    i === at
      ? patch
        ? [{ ...row, ...patch }]
        : []
      : [patch?.is_primary ? { ...row, is_primary: false } : row],
  );
  if (next.length && !next.some((r) => r.is_primary))
    next[0] = { ...next[0], is_primary: true };
  return next;
}
export function fields(g?: Title) {
  return [
    { key: "mode_text", label: "Mode favori", options: g?.modes ?? [] },
    { key: "role_text", label: "Rôle", options: g?.roles ?? [] },
    {
      key: "rank_text",
      label: g?.ranks.length ? "Rang" : "Niveau",
      options: g?.ranks.length
        ? g.ranks
        : ["Débutant", "Intermédiaire", "Confirmé", "Expert"],
    },
  ] as const;
}
