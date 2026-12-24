import { GameLogo } from "./CollectionArt";
import { useState, useEffect } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  type Choice,
  type Device,
  type Title,
  crossplay,
  fields,
  findTitles,
  groupNames,
  newChoice,
  supports,
  taken,
  updateChoice,
} from "../lib/gameCatalog";
import { useAccentPalette } from "../lib/mobilePreferences";
import { supabase } from "../lib/supabase";
import { theme } from "../theme/theme";

type Option = { id: number; label: string; category?: string };
const columns =
  "game_id,platform_id,is_primary,rank_text,role_text,mode_text,mic_enabled,crossplay_enabled";
type Slot = {
  day_of_week: number;
  start_time: string;
  end_time: string;
  timezone: string;
};
const dayNames = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];

export function MatchPreferencesEditor({
  userId,
  gamesPanel,
}: {
  userId: string;
  gamesPanel: boolean;
}) {
  const palette = useAccentPalette();
  const [catalog, setCatalog] = useState<Title[]>([]);
  const [games, setGames] = useState<Choice[]>([]);
  const [initial, setInitial] = useState<Choice[]>([]);
  const [platforms, setPlatforms] = useState<Device[]>([]);
  const [selectedId, setSelectedId] = useState(0);
  const [query, search] = useState("");
  const [genre, filter] = useState("");
  const [device, pick] = useState(0);
  const [limit, more] = useState(6);
  const [candidate, choose] = useState<Title | null>(null);
  const [browse, show] = useState(false);
  const [dnaOptions, setDnaOptions] = useState<Option[]>([]);
  const [intentOptions, setIntentOptions] = useState<Option[]>([]);
  const [dna, setDna] = useState<number[]>([]);
  const [intents, setIntents] = useState<number[]>([]);
  const [initialDna, setInitialDna] = useState<number[]>([]);
  const [initialIntents, setInitialIntents] = useState<number[]>([]);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [days, setDays] = useState<number[]>([]);
  const [start, setStart] = useState("18:00");
  const [end, setEnd] = useState("23:00");
  const [timezone, setTimezone] = useState("Etc/UTC");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    void Promise.all([
      supabase
        .from("user_games")
        .select(columns)
        .eq("user_id", userId)
        .order("id"),
      supabase
        .from("platforms")
        .select("id,name")
        .eq("is_active", true)
        .order("id"),
      supabase
        .from("gaming_dna_tags")
        .select("id,label,category")
        .eq("is_active", true)
        .order("sort_order"),
      supabase
        .from("looking_for_options")
        .select("id,label")
        .eq("is_active", true)
        .order("sort_order"),
      supabase.from("user_gaming_dna").select("tag_id").eq("user_id", userId),
      supabase
        .from("user_looking_for")
        .select("option_id")
        .eq("user_id", userId),
      supabase
        .from("user_availability")
        .select("day_of_week,start_time,end_time,timezone")
        .eq("user_id", userId),
      supabase
        .from("hb_game_catalog")
        .select("*")
        .order("sort_order")
        .order("name"),
    ])
      .then(
        ([
          gameRes,
          platformRes,
          tagRes,
          intentRes,
          ownTagRes,
          ownIntentRes,
          slotRes,
          catalogRes,
        ]) => {
          if (!active) return;
          const failure = [
            gameRes,
            platformRes,
            tagRes,
            intentRes,
            ownTagRes,
            ownIntentRes,
            slotRes,
            catalogRes,
          ].find((result) => result.error);
          if (failure?.error) {
            setError("Impossible de charger les préférences de recherche.");
            setLoading(false);
            return;
          }
          const loadedGames = (gameRes.data ?? []) as Choice[];
          setGames(loadedGames);
          setInitial(loadedGames);
          setCatalog(catalogRes.data ?? []);
          setSelectedId(
            Math.max(
              0,
              loadedGames.findIndex((g) => g.is_primary),
            ),
          );
          setPlatforms(platformRes.data ?? []);
          setDnaOptions(
            (tagRes.data ?? []).map((row) => ({
              id: Number(row.id),
              label: row.label,
              category: row.category,
            })),
          );
          setIntentOptions(
            (intentRes.data ?? []).map((row) => ({
              id: Number(row.id),
              label: row.label,
            })),
          );
          const tagIds = (ownTagRes.data ?? []).map((row) =>
            Number(row.tag_id),
          );
          const intentIds = (ownIntentRes.data ?? []).map((row) =>
            Number(row.option_id),
          );
          setDna(tagIds);
          setInitialDna(tagIds);
          setIntents(intentIds);
          setInitialIntents(intentIds);
          const loadedSlots = (slotRes.data ?? []) as Slot[];
          setSlots(loadedSlots);
          setDays(loadedSlots.map((row) => row.day_of_week));
          if (loadedSlots.length) {
            setStart(loadedSlots[0].start_time.slice(0, 5));
            setEnd(loadedSlots[0].end_time.slice(0, 5));
            setTimezone(loadedSlots[0].timezone || "Etc/UTC");
          } else {
            setTimezone(
              Intl.DateTimeFormat().resolvedOptions().timeZone || "Etc/UTC",
            );
          }
          setError("");
          setLoading(false);
        },
      )
      .catch(() => {
        if (active) {
          setError("Impossible de charger le catalogue.");
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [userId, attempt]);
  const [feedbackPanel, setFeedbackPanel] = useState(gamesPanel);
  const selected = games[selectedId];
  const title = catalog.find((g) => g.id === selected?.game_id);
  const devices = platforms.filter((p) =>
    catalog.some((g) => supports(g, p.id)),
  );
  const matches = findTitles(catalog, query, device, genre);
  function reset() {
    choose(null);
    more(6);
  }
  function add(g: Title, p: number) {
    if (!p || !supports(g, p) || taken(games, g.id, p) || busy) return;
    if (games.length >= 100) {
      setFeedbackPanel(gamesPanel);
      setError("Limite de 100 configurations atteinte.");
      return;
    }
    setSelectedId(games.length);
    setGames([...games, newChoice(g.id, p, !games.length)]);
    setError("");
    setNotice("");
    show(false);
    search("");
    reset();
  }
  function editGame(values: Partial<Choice> | null) {
    if (busy) return;
    setGames(updateChoice(games, selectedId, values));
    setNotice("");
    setError("");
    if (!values) setSelectedId(0);
  }
  function toggle(
    id: number,
    current: number[],
    set: (value: number[]) => void,
  ) {
    set(
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id],
    );
  }
  async function run(action: () => Promise<void>, success: string) {
    if (busy) return;
    setFeedbackPanel(gamesPanel);
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      setNotice(success);
    } catch (cause) {
      console.error("Préférences matching :", cause);
      setError(
        cause instanceof Error && cause.message === "stale"
          ? "Tes jeux ont changé sur un autre appareil. Rouvre ton profil."
          : "Enregistrement impossible. Réessaie.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function saveGame() {
    if (games.some((g) => !g.platform_id)) {
      setFeedbackPanel(gamesPanel);
      setError("Précise la plateforme de chaque jeu avant d’enregistrer.");
      return;
    }
    await run(async () => {
      const check = await supabase
        .from("user_games")
        .select(columns)
        .eq("user_id", userId)
        .order("id");
      if (check.error) throw check.error;
      if (JSON.stringify(check.data) !== JSON.stringify(initial))
        throw new Error("stale");
      const { error: saveError } = await supabase.rpc("save_my_games_v22", {
        p_games: games.map((g, i) => ({
          ...g,
          is_primary: games.some((row) => row.is_primary)
            ? g.is_primary
            : i === 0,
        })),
      });
      if (saveError) throw saveError;
      const saved = await supabase
        .from("user_games")
        .select(columns)
        .eq("user_id", userId)
        .order("id");
      if (saved.error) throw saved.error;
      const rows = (saved.data ?? []) as Choice[];
      setInitial(rows);
      setGames(rows);
      setSelectedId(
        Math.max(
          0,
          rows.findIndex((g) => g.is_primary),
        ),
      );
    }, "Tes jeux sont enregistrés.");
  }
  async function saveTraits() {
    if (dna.length > 8) {
      setFeedbackPanel(gamesPanel);
      setError("Choisis au maximum 8 traits.");
      return;
    }
    await run(async () => {
      const addDna = dna.filter((id) => !initialDna.includes(id));
      const removeDna = initialDna.filter((id) => !dna.includes(id));
      const addIntents = intents.filter((id) => !initialIntents.includes(id));
      const removeIntents = initialIntents.filter(
        (id) => !intents.includes(id),
      );
      if (addDna.length) {
        const { error } = await supabase
          .from("user_gaming_dna")
          .insert(addDna.map((tag_id) => ({ user_id: userId, tag_id })));
        if (error) throw error;
      }
      if (removeDna.length) {
        const { error } = await supabase
          .from("user_gaming_dna")
          .delete()
          .eq("user_id", userId)
          .in("tag_id", removeDna);
        if (error) throw error;
      }
      if (addIntents.length) {
        const { error } = await supabase
          .from("user_looking_for")
          .insert(
            addIntents.map((option_id) => ({ user_id: userId, option_id })),
          );
        if (error) throw error;
      }
      if (removeIntents.length) {
        const { error } = await supabase
          .from("user_looking_for")
          .delete()
          .eq("user_id", userId)
          .in("option_id", removeIntents);
        if (error) throw error;
      }
      setInitialDna([...dna]);
      setInitialIntents([...intents]);
    }, "Style de jeu et attentes enregistrés.");
  }
  async function saveSlots() {
    const clock = /^([01]\d|2[0-3]):[0-5]\d$/;
    if (
      !clock.test(start) ||
      !clock.test(end) ||
      (days.length > 0 && start >= end)
    ) {
      setFeedbackPanel(gamesPanel);
      setError(
        "Saisis des heures valides (HH:MM), avec une fin après le début.",
      );
      return;
    }
    await run(async () => {
      const oldDays = new Set(slots.map((slot) => slot.day_of_week));
      for (const day of days) {
        const values = { start_time: start, end_time: end, timezone };
        const { error } = oldDays.has(day)
          ? await supabase
              .from("user_availability")
              .update(values)
              .eq("user_id", userId)
              .eq("day_of_week", day)
          : await supabase
              .from("user_availability")
              .insert({ ...values, user_id: userId, day_of_week: day });
        if (error) throw error;
      }
      const removed = slots
        .map((slot) => slot.day_of_week)
        .filter((day) => !days.includes(day));
      if (removed.length) {
        const { error } = await supabase
          .from("user_availability")
          .delete()
          .eq("user_id", userId)
          .in("day_of_week", removed);
        if (error) throw error;
      }
      setSlots(
        days.map((day_of_week) => ({
          day_of_week,
          start_time: start,
          end_time: end,
          timezone,
        })),
      );
    }, "Disponibilités enregistrées.");
  }

  if (loading)
    return <ActivityIndicator color={palette.primary} style={styles.loader} />;
  if (!catalog.length || !platforms.length)
    return (
      <View style={styles.wrap}>
        <Text style={styles.error}>Catalogue indisponible.</Text>
        <Button
          label="Réessayer"
          busy={busy}
          color={palette.primary}
          onPress={() => {
            setLoading(true);
            retry((x) => x + 1);
          }}
        />
      </View>
    );
  return (
    <View style={styles.wrap}>
      {gamesPanel ? (
        <View style={styles.card}>
          <Text style={styles.title}>Mes jeux · {games.length}</Text>
          {!!games.length && (
            <Chip
              label={browse ? "Fermer le catalogue" : "＋ Ajouter un jeu"}
              active={browse}
              color={palette.primary}
              onPress={() => {
                show(!browse);
                reset();
              }}
            />
          )}
          {!games.length || browse ? (
            <>
              <TextInput
                value={query}
                onChangeText={(v) => {
                  search(v);
                  reset();
                }}
                style={styles.input}
                placeholder="Chercher un jeu, LoL, CS2…"
                accessibilityLabel="Chercher un jeu"
                autoCorrect={false}
                placeholderTextColor={theme.colors.textMuted}
              />
              <ScrollView
                horizontal
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={styles.row}
              >
                {[{ id: 0, name: "Toutes les plateformes" }, ...devices].map(
                  (p) => (
                    <Chip
                      key={p.id}
                      label={p.name}
                      active={device === p.id}
                      color={palette.primary}
                      onPress={() => {
                        pick(device === p.id ? 0 : p.id);
                        reset();
                      }}
                    />
                  ),
                )}
              </ScrollView>
              <ScrollView
                horizontal
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={styles.row}
              >
                {[
                  "",
                  ...new Set(catalog.map((g) => g.genre ?? "").filter(Boolean)),
                ].map((s) => (
                  <Chip
                    key={s}
                    label={s || "Tous les genres"}
                    active={genre === s}
                    color={palette.primary}
                    onPress={() => {
                      filter(genre === s ? "" : s);
                      reset();
                    }}
                  />
                ))}
              </ScrollView>
              {candidate ? (
                <>
                  <View style={styles.result}>
                    <GameLogo game={candidate} />
                    <Text style={[styles.label, { flex: 1 }]}>
                      {candidate.name} · Choisis ta plateforme
                    </Text>
                  </View>
                  <View style={styles.chips}>
                    {devices
                      .filter(
                        (p) =>
                          supports(candidate, p.id) &&
                          !taken(games, candidate.id, p.id),
                      )
                      .map((p) => (
                        <Chip
                          key={p.id}
                          label={p.name + " ＋"}
                          active={false}
                          color={palette.primary}
                          onPress={() => add(candidate, p.id)}
                        />
                      ))}
                  </View>
                  {candidate.hint && (
                    <Text style={styles.hint}>{candidate.hint}</Text>
                  )}
                  <Chip
                    label="Retour aux résultats"
                    active={false}
                    color={palette.primary}
                    onPress={() => choose(null)}
                  />
                </>
              ) : (
                <>
                  <Text style={styles.label}>
                    {matches.length} résultat{matches.length === 1 ? "" : "s"}
                  </Text>
                  {matches.slice(0, limit).map((g) => {
                    const full = devices
                      .filter(
                        (p) =>
                          supports(g, p.id) && (!device || device === p.id),
                      )
                      .every((p) => taken(games, g.id, p.id));
                    return (
                      <Pressable
                        key={g.id}
                        accessibilityRole="button"
                        disabled={full || busy}
                        style={[styles.result, full && styles.disabled]}
                        onPress={() => (device ? add(g, device) : choose(g))}
                      >
                        <GameLogo game={g} />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.game}>{g.name}</Text>
                          <Text style={styles.hint}>{g.genre}</Text>
                        </View>
                        <Text style={{ color: palette.light }}>
                          {full ? "Ajouté" : "＋"}
                        </Text>
                      </Pressable>
                    );
                  })}
                  {!matches.length && (
                    <Chip
                      label="Réinitialiser les filtres"
                      active={false}
                      color={palette.primary}
                      onPress={() => {
                        search("");
                        pick(0);
                        filter("");
                        reset();
                      }}
                    />
                  )}
                  {matches.length > limit && (
                    <Chip
                      label="Voir plus de jeux"
                      active={false}
                      color={palette.primary}
                      onPress={() => more(limit + 10)}
                    />
                  )}
                </>
              )}
            </>
          ) : (
            selected && (
              <>
                <View style={styles.chips}>
                  {games.map((g, i) => (
                    <Chip
                      key={i}
                      label={
                        (g.is_primary ? "★ " : "") +
                        (catalog.find((t) => t.id === g.game_id)?.name ??
                          "Jeu") +
                        " · " +
                        (platforms.find((p) => p.id === g.platform_id)?.name ??
                          "À préciser")
                      }
                      active={selectedId === i}
                      color={palette.primary}
                      onPress={() => setSelectedId(i)}
                    />
                  ))}
                </View>
                {title && (
                  <View style={styles.result}>
                    <GameLogo game={title} />
                    <Text style={[styles.game, { flex: 1 }]}>{title.name}</Text>
                  </View>
                )}
                <Text style={styles.label}>Plateforme</Text>
                <View style={styles.chips}>
                  {platforms
                    .filter(
                      (p) =>
                        (!title ||
                          supports(title, p.id) ||
                          p.id === selected.platform_id) &&
                        !taken(games, selected.game_id, p.id, selectedId),
                    )
                    .map((p) => (
                      <Chip
                        key={p.id}
                        label={p.name}
                        active={selected.platform_id === p.id}
                        color={palette.primary}
                        onPress={() =>
                          editGame({
                            platform_id: p.id,
                            crossplay_enabled:
                              selected.crossplay_enabled &&
                              crossplay(title, p.id),
                          })
                        }
                      />
                    ))}
                </View>
                <Text style={styles.hint}>
                  Facultatif · Choisis une suggestion ou écris ta réponse.
                </Text>
                {fields(title).map(({ key, label, options }) => (
                  <View key={key} style={{ gap: 7 }}>
                    <Text style={styles.label}>{label}</Text>
                    <TextInput
                      style={styles.input}
                      value={selected[key] ?? ""}
                      maxLength={60}
                      accessibilityLabel={label}
                      placeholder="À préciser"
                      placeholderTextColor={theme.colors.textMuted}
                      onChangeText={(v) => editGame({ [key]: v })}
                    />
                    <View style={styles.chips}>
                      {options.map((o) => (
                        <Chip
                          key={o}
                          label={o}
                          active={selected[key] === o}
                          color={palette.primary}
                          onPress={() =>
                            editGame({ [key]: selected[key] === o ? null : o })
                          }
                        />
                      ))}
                    </View>
                  </View>
                ))}
                <Toggle
                  label="Avec micro"
                  value={selected.mic_enabled}
                  onChange={(mic_enabled) => editGame({ mic_enabled })}
                  color={palette.primary}
                />
                {(crossplay(title, selected.platform_id) ||
                  selected.crossplay_enabled) && (
                  <Toggle
                    label="Crossplay accepté"
                    value={selected.crossplay_enabled}
                    onChange={(crossplay_enabled) =>
                      editGame({ crossplay_enabled })
                    }
                    color={palette.primary}
                  />
                )}
                {!!title?.hint && <Text style={styles.hint}>{title.hint}</Text>}
                <View style={styles.chips}>
                  <Chip
                    label={
                      selected.is_primary
                        ? "★ Jeu principal"
                        : "Définir comme principal"
                    }
                    active={selected.is_primary}
                    color={palette.primary}
                    onPress={() => editGame({ is_primary: true })}
                  />
                  <Chip
                    label="Retirer"
                    active={false}
                    color={palette.primary}
                    onPress={() => editGame(null)}
                  />
                </View>
              </>
            )
          )}
          {!games.length && !!initial.length && (
            <Text style={styles.hint}>
              L’enregistrement retirera tous les jeux de ton profil.
            </Text>
          )}
          {JSON.stringify(initial) !== JSON.stringify(games) && (
            <Button
              label="Enregistrer mes jeux"
              busy={busy}
              color={palette.primary}
              onPress={() => void saveGame()}
            />
          )}
        </View>
      ) : (
        <>
          <View style={styles.card}>
            <Text style={styles.title}>Style de jeu et attentes</Text>
            <Text style={styles.hint}>
              {dna.length} / 8 critères ·{" "}
              {dna.length >= 8
                ? "Retire un choix pour en changer."
                : "Décris tes parties préférées."}
            </Text>
            {[...new Set(dnaOptions.map((o) => o.category))].map((group) => (
              <View key={group ?? "other"} style={{ gap: 7 }}>
                <Text style={styles.label}>
                  {groupNames[group ?? ""] || "Autres préférences"}
                </Text>
                <View style={styles.chips}>
                  {dnaOptions
                    .filter((o) => o.category === group)
                    .map((item) => (
                      <Chip
                        key={item.id}
                        label={item.label}
                        active={dna.includes(item.id)}
                        color={palette.primary}
                        onPress={() => {
                          if (dna.length < 8 || dna.includes(item.id))
                            toggle(item.id, dna, setDna);
                        }}
                      />
                    ))}
                </View>
              </View>
            ))}
            <Text style={styles.label}>Je cherche…</Text>
            <View style={styles.chips}>
              {intentOptions.map((item) => (
                <Chip
                  key={item.id}
                  label={item.label}
                  active={intents.includes(item.id)}
                  color={palette.primary}
                  onPress={() => toggle(item.id, intents, setIntents)}
                />
              ))}
            </View>
            <Button
              label="Enregistrer mes préférences"
              busy={busy}
              color={palette.primary}
              onPress={() => void saveTraits()}
            />
          </View>
          <View style={styles.card}>
            <Text style={styles.title}>Mes disponibilités</Text>
            <Text style={styles.hint}>
              Sélectionne les jours, puis un créneau dans ton fuseau horaire (
              {timezone}).
            </Text>
            <View style={styles.chips}>
              {dayNames.map((name, day) => (
                <Chip
                  key={day}
                  label={name}
                  active={days.includes(day)}
                  color={palette.primary}
                  onPress={() => toggle(day, days, setDays)}
                />
              ))}
            </View>
            <View style={styles.row}>
              <View style={styles.half}>
                <Text style={styles.label}>Début</Text>
                <TextInput
                  style={styles.input}
                  value={start}
                  onChangeText={setStart}
                  placeholder="18:00"
                  keyboardType="numbers-and-punctuation"
                  maxLength={5}
                />
              </View>
              <View style={styles.half}>
                <Text style={styles.label}>Fin</Text>
                <TextInput
                  style={styles.input}
                  value={end}
                  onChangeText={setEnd}
                  placeholder="23:00"
                  keyboardType="numbers-and-punctuation"
                  maxLength={5}
                />
              </View>
            </View>
            <Button
              label="Enregistrer mes disponibilités"
              busy={busy}
              color={palette.primary}
              onPress={() => void saveSlots()}
            />
          </View>
        </>
      )}
      {feedbackPanel === gamesPanel && !!error && (
        <Text style={styles.error}>{error}</Text>
      )}
      {feedbackPanel === gamesPanel && !!notice && (
        <Text style={styles.notice}>{notice}</Text>
      )}
    </View>
  );
}

function Chip({
  label,
  active,
  color,
  onPress,
}: {
  label: string;
  active: boolean;
  color: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[
        styles.chip,
        active && { backgroundColor: color, borderColor: color },
      ]}
    >
      <Text style={styles.chipText}>{label}</Text>
    </Pressable>
  );
}
function Toggle({
  label,
  value,
  onChange,
  color,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  color: string;
}) {
  return (
    <View style={styles.toggle}>
      <Text style={styles.label}>{label}</Text>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: theme.colors.border, true: color }}
        thumbColor="#FFF"
        accessibilityLabel={label}
      />
    </View>
  );
}
function Button({
  label,
  busy,
  color,
  onPress,
}: {
  label: string;
  busy: boolean;
  color: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      disabled={busy}
      onPress={onPress}
      style={[
        styles.button,
        { backgroundColor: color },
        busy && styles.disabled,
      ]}
    >
      <Text style={styles.buttonText}>{busy ? "Enregistrement…" : label}</Text>
    </Pressable>
  );
}
const styles = StyleSheet.create({
  wrap: { gap: 14, paddingBottom: 20 },
  result: {
    padding: 12,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: 12,
    backgroundColor: theme.colors.surfaceSoft,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  game: { fontSize: 14, fontWeight: "800", color: theme.colors.text },
  loader: { marginVertical: 28 },
  card: {
    padding: 16,
    borderRadius: 18,
    backgroundColor: theme.colors.surface,
    borderColor: theme.colors.border,
    borderWidth: 1,
    gap: 10,
  },
  title: { color: theme.colors.text, fontSize: 19, fontWeight: "800" },
  hint: { color: theme.colors.textSoft, fontSize: 12, lineHeight: 18 },
  label: { color: theme.colors.textSoft, fontSize: 12, fontWeight: "800" },
  row: { flexDirection: "row", gap: 8 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 11,
    borderRadius: 10,
    borderColor: theme.colors.border,
    borderWidth: 1,
    backgroundColor: theme.colors.surfaceSoft,
  },
  chipText: { color: theme.colors.text, fontWeight: "700", fontSize: 12 },
  input: {
    minHeight: 47,
    paddingHorizontal: 12,
    borderRadius: 11,
    backgroundColor: theme.colors.surfaceSoft,
    color: theme.colors.text,
  },
  toggle: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  half: { flex: 1, gap: 5 },
  button: {
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 11,
  },
  buttonText: { color: "#FFF", fontSize: 12, fontWeight: "900" },
  disabled: { opacity: 0.55 },
  error: { color: theme.colors.danger, fontSize: 12 },
  notice: { color: theme.colors.success, fontSize: 12 },
});
