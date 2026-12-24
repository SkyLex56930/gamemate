import { GameLogo } from "../components/CollectionArt";
import { Sections, Meter } from "../components/HubControls";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  ImageBackground,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { Session } from "@supabase/supabase-js";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Avatar } from "../components/Avatar";
import { cosmeticColors, type Cosmetic } from "../lib/cosmetics";
import {
  getMyProfileSummary,
  type ProfileSummary,
} from "../lib/profileSummary";
import { supabase } from "../lib/supabase";
import { theme } from "../theme/theme";
import { accentPalettes, useMobilePreferences } from "../lib/mobilePreferences";

type MyPost = {
  post_id: string;
  title: string;
  description: string | null;
  game_name: string;
  post_status: "open" | "closed" | "cancelled";
  created_at: string;
};

export function ProfileScreen({
  session,
  onSettings,
  onAppSettings,
  onShop,
}: {
  session: Session;
  onSettings: (section?: "games" | "preferences") => void;
  onAppSettings: () => void;
  onShop: () => void;
}) {
  const { preferences } = useMobilePreferences();
  const palette = accentPalettes[preferences.accent];
  const accent = palette.primary;
  const insets = useSafeAreaInsets();
  const [panel, setPanel] = useState(0);
  const [summary, setSummary] = useState<ProfileSummary | null>(null);
  const [posts, setPosts] = useState<MyPost[]>([]);
  const [frame, setFrame] = useState<Cosmetic | null>(null);
  const [banner, setBanner] = useState<Cosmetic | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [feedError, setFeedError] = useState(false);

  const reload = useCallback(async () => {
    try {
      const profileSummary = await getMyProfileSummary(session.user.id, true);
      setSummary(profileSummary);
      setError("");
      const {
        equipped_frame_id: frameId,
        equipped_banner_cosmetic_id: bannerId,
      } = profileSummary.profile;
      const ids = [frameId, bannerId].filter((id): id is string => !!id);
      const [feedResult, cosmeticsResult] = await Promise.all([
        supabase.rpc("get_lfg_feed_v8", {
          p_game_id: null,
          p_scope: "mine",
          p_limit: 20,
        }),
        ids.length
          ? supabase
              .from("profile_cosmetics")
              .select(
                "id,name,cosmetic_type,rarity,unlock_method,unlock_label,price_eur_cents,style",
              )
              .in("id", ids)
          : Promise.resolve({ data: [], error: null }),
      ]);
      setFeedError(!!feedResult.error);
      setPosts(
        feedResult.error
          ? []
          : ((feedResult.data ?? []) as MyPost[]).sort((a, b) =>
              b.created_at.localeCompare(a.created_at),
            ),
      );
      const cosmetics = (cosmeticsResult.data ?? []) as Cosmetic[];
      setFrame(cosmetics.find((item) => item.id === frameId) ?? null);
      setBanner(cosmetics.find((item) => item.id === bannerId) ?? null);
    } catch (cause) {
      console.error("Profil mobile :", cause);
      setError("Impossible de charger ton profil. Appuie pour réessayer.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [session.user.id]);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  const profile = summary?.profile;
  const name = profile?.display_name || profile?.username || "Joueur";
  const [expanded, setExpanded] = useState(false);

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={[
        styles.page,
        { paddingBottom: insets.bottom + 110 },
      ]}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            void reload();
          }}
          tintColor={accent}
        />
      }
    >
      <View style={styles.top}>
        <Text style={styles.title}>Mon profil</Text>
        <Pressable
          onPress={onAppSettings}
          style={styles.settings}
          accessibilityRole="button"
          accessibilityLabel="Paramètres de l’application"
        >
          <Ionicons
            name="settings-outline"
            size={22}
            color={theme.colors.text}
          />
        </Pressable>
      </View>
      {loading && !summary ? (
        <ActivityIndicator style={styles.loading} color={accent} />
      ) : error && !summary ? (
        <Pressable onPress={() => void reload()} style={styles.errorBox}>
          <Text style={styles.error}>{error}</Text>
        </Pressable>
      ) : (
        summary && (
          <>
            <View style={styles.hero}>
              {banner ? (
                <LinearGradient
                  colors={cosmeticColors(banner)}
                  style={StyleSheet.absoluteFill}
                />
              ) : (
                <ImageBackground
                  style={StyleSheet.absoluteFill}
                  source={
                    profile?.banner_url
                      ? { uri: profile.banner_url }
                      : require("../../assets/hushback/horizon.png")
                  }
                />
              )}
              <LinearGradient
                colors={["#09071000", "#100b1b8c", "#100b1bf5"]}
                style={StyleSheet.absoluteFill}
              />
              <View style={styles.identity}>
                <View
                  style={[
                    styles.avatarFrame,
                    { borderColor: frame?.style?.accent || palette.light },
                  ]}
                >
                  <View style={styles.round}>
                    <Avatar name={name} url={profile?.avatar_url} size={76} />
                  </View>
                </View>
                <View style={styles.flex}>
                  <Text
                    style={styles.name}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.7}
                  >
                    {name}
                  </Text>
                  {!!profile?.username && (
                    <Text style={styles.handle} numberOfLines={1}>
                      @{profile.username}
                    </Text>
                  )}
                  {!!(profile?.region || profile?.language) && (
                    <Text style={styles.meta}>
                      {[profile?.region, profile?.language]
                        .filter(Boolean)
                        .join("  ·  ")}
                    </Text>
                  )}
                </View>
              </View>
              <View style={styles.row}>
                <Pressable
                  onPress={() => onSettings()}
                  accessibilityRole="button"
                  style={[
                    styles.action,
                    styles.flex,
                    { backgroundColor: accent },
                  ]}
                >
                  <Ionicons name="create-outline" color="white" size={17} />
                  <Text style={styles.actionText}>Modifier mon profil</Text>
                </Pressable>
                <Pressable
                  onPress={onShop}
                  accessibilityRole="button"
                  style={styles.action}
                >
                  <Ionicons
                    name="sparkles-outline"
                    color={palette.light}
                    size={16}
                  />
                  <Text style={styles.actionText}>Boutique</Text>
                </Pressable>
              </View>
            </View>
            <View style={styles.tabs}>
              <Sections
                labels={["Vue d’ensemble", "Apparence", "Annonces"]}
                index={panel}
                select={setPanel}
              />
            </View>
            {(!!error || summary.partial) && (
              <Pressable
                accessibilityRole="button"
                onPress={() => void reload()}
                style={styles.errorBox}
              >
                <Text style={styles.error}>
                  {error ||
                    "Certaines informations sont indisponibles. Appuie pour actualiser."}
                </Text>
              </Pressable>
            )}
            {panel === 0 && (
              <>
                <View style={styles.section}>
                  <View style={styles.row}>
                    <Ionicons
                      name="game-controller-outline"
                      color={palette.light}
                      size={22}
                    />
                    <Text style={[styles.sectionTitle, styles.flex]}>
                      Mes jeux · {summary.gameCount}
                    </Text>
                    <Pressable
                      onPress={() => onSettings("games")}
                      accessibilityRole="button"
                      accessibilityLabel="Gérer mes jeux"
                      style={styles.edit}
                    >
                      <Text style={[styles.link, { color: palette.light }]}>
                        ＋ Gérer
                      </Text>
                    </Pressable>
                  </View>
                  {summary.titles.length ? (
                    summary.titles
                      .slice(0, expanded ? undefined : 3)
                      .map((game, index) => (
                        <View
                          key={game.id + "-" + index}
                          style={[
                            styles.game,
                            game.primary && { borderColor: palette.primary },
                          ]}
                        >
                          <GameLogo game={game} />
                          <View style={styles.flex}>
                            {game.primary && (
                              <Text
                                style={[styles.tag, { color: palette.light }]}
                              >
                                ★ JEU PRINCIPAL
                              </Text>
                            )}
                            <Text style={styles.gameName}>{game.name}</Text>
                            {!!game.detail && (
                              <Text style={styles.detail}>{game.detail}</Text>
                            )}
                          </View>
                        </View>
                      ))
                  ) : (
                    <Pressable
                      onPress={() => onSettings("games")}
                      style={styles.action}
                      accessibilityRole="button"
                    >
                      <Text style={styles.actionText}>
                        Choisir mon premier jeu
                      </Text>
                    </Pressable>
                  )}
                  {summary.titles.length > 3 && (
                    <Pressable
                      style={styles.edit}
                      onPress={() => setExpanded(!expanded)}
                      accessibilityRole="button"
                      accessibilityState={{ expanded }}
                    >
                      <Text style={[styles.link, { color: palette.light }]}>
                        {expanded
                          ? "Réduire"
                          : "Voir tous mes jeux (" +
                            summary.titles.length +
                            ")"}
                      </Text>
                    </Pressable>
                  )}
                </View>
                <View style={styles.section}>
                  <View style={styles.row}>
                    <Ionicons
                      name="person-outline"
                      color={palette.light}
                      size={19}
                    />
                    <Text style={[styles.sectionTitle, styles.flex]}>
                      À propos
                    </Text>
                    <Pressable
                      style={styles.edit}
                      accessibilityRole="button"
                      accessibilityLabel="Modifier ma présentation"
                      onPress={() => onSettings()}
                    >
                      <Ionicons
                        name="create-outline"
                        size={19}
                        color={palette.light}
                      />
                    </Pressable>
                  </View>
                  <Text style={styles.bio}>
                    {profile?.bio ||
                      "Ajoute une bio pour te présenter aux autres joueurs."}
                  </Text>
                  {summary.completion !== null && summary.completion < 100 && (
                    <>
                      <View style={styles.row}>
                        <Text style={[styles.detail, styles.flex]}>
                          Profil complété
                        </Text>
                        <Text style={[styles.link, { color: palette.light }]}>
                          {summary.completion}%
                        </Text>
                      </View>
                      <Meter percent={summary.completion} />
                    </>
                  )}
                </View>
                <View style={styles.section}>
                  <View style={styles.row}>
                    <Ionicons
                      name="options-outline"
                      color={palette.light}
                      size={21}
                    />
                    <Text style={[styles.sectionTitle, styles.flex]}>
                      Mon style de jeu
                    </Text>
                    <Pressable
                      onPress={() => onSettings("preferences")}
                      style={styles.edit}
                      accessibilityRole="button"
                      accessibilityLabel="Modifier mon style de jeu"
                    >
                      <Ionicons
                        name="create-outline"
                        size={19}
                        color={palette.light}
                      />
                    </Pressable>
                  </View>
                  {summary.dna.length ? (
                    <View style={styles.chips}>
                      {summary.dna.map((tag) => (
                        <Text
                          key={tag}
                          style={[styles.chip, { color: palette.light }]}
                        >
                          {tag}
                        </Text>
                      ))}
                    </View>
                  ) : (
                    <Text style={styles.detail}>
                      Choisis tes préférences de jeu.
                    </Text>
                  )}
                  <Text style={styles.gameName}>Je recherche</Text>
                  <Text style={styles.bio}>
                    {summary.looking.join(" · ") ||
                      "Indique le type de partie que tu recherches."}
                  </Text>
                </View>
                <View style={styles.section}>
                  <View style={styles.row}>
                    <Ionicons
                      name="calendar-outline"
                      color={palette.light}
                      size={20}
                    />
                    <Text style={[styles.sectionTitle, styles.flex]}>
                      Disponibilités
                    </Text>
                    <Pressable
                      onPress={() => onSettings("preferences")}
                      style={styles.edit}
                      accessibilityRole="button"
                      accessibilityLabel="Modifier mes disponibilités"
                    >
                      <Ionicons
                        name="create-outline"
                        size={19}
                        color={palette.light}
                      />
                    </Pressable>
                  </View>
                  {summary.schedule.length ? (
                    summary.schedule.map(([time, days]) => (
                      <View key={time} style={styles.schedule}>
                        <View style={styles.week}>
                          {[
                            "Lun",
                            "Mar",
                            "Mer",
                            "Jeu",
                            "Ven",
                            "Sam",
                            "Dim",
                          ].map((day, i) => {
                            const selected = days.includes((i + 1) % 7);
                            return (
                              <View
                                style={[
                                  styles.day,
                                  selected && { backgroundColor: accent },
                                ]}
                                key={day}
                              >
                                <Text
                                  numberOfLines={1}
                                  adjustsFontSizeToFit
                                  style={[
                                    styles.dayText,
                                    selected && { color: "white" },
                                  ]}
                                  accessibilityLabel={
                                    day +
                                    (selected
                                      ? ", disponible"
                                      : ", indisponible")
                                  }
                                >
                                  {day}
                                </Text>
                              </View>
                            );
                          })}
                        </View>
                        <Text style={styles.gameName}>
                          <Ionicons
                            name="time-outline"
                            size={15}
                            color={palette.light}
                          />{" "}
                          {time}
                        </Text>
                      </View>
                    ))
                  ) : (
                    <Pressable
                      onPress={() => onSettings("preferences")}
                      style={styles.action}
                      accessibilityRole="button"
                    >
                      <Text style={styles.actionText}>Ajouter un créneau</Text>
                    </Pressable>
                  )}
                </View>
              </>
            )}
            {panel === 1 && (
              <>
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>Mon apparence</Text>
                  <View style={styles.row}>
                    <View
                      style={[
                        styles.miniFace,
                        { borderColor: frame?.style?.accent || palette.light },
                      ]}
                    >
                      <Avatar name={name} url={profile?.avatar_url} size={42} />
                    </View>
                    <View style={styles.flex}>
                      <Text style={styles.detail}>Cadre</Text>
                      <Text style={styles.gameName}>
                        {frame?.name || "Classique"}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.row}>
                    {banner ? (
                      <LinearGradient
                        colors={cosmeticColors(banner)}
                        style={styles.preview}
                      />
                    ) : (
                      <ImageBackground
                        style={styles.preview}
                        source={
                          profile?.banner_url
                            ? { uri: profile.banner_url }
                            : require("../../assets/hushback/horizon.png")
                        }
                      />
                    )}
                    <View style={styles.flex}>
                      <Text style={styles.detail}>Bannière</Text>
                      <Text style={styles.gameName}>
                        {banner?.name ||
                          (profile?.banner_url
                            ? "Image personnelle"
                            : "Horizon")}
                      </Text>
                    </View>
                  </View>
                </View>
                <Pressable
                  style={styles.shopLink}
                  onPress={onShop}
                  accessibilityRole="button"
                >
                  <View style={styles.shopIcon}>
                    <Ionicons
                      name="sparkles"
                      size={23}
                      color={palette.secondary}
                    />
                  </View>
                  <View style={styles.shopCopy}>
                    <Text style={styles.shopTitle}>
                      Boutique et cosmétiques
                    </Text>
                    <Text style={styles.shopSubtitle}>
                      Cadres, bannières et récompenses
                    </Text>
                  </View>
                  <Ionicons
                    name="chevron-forward"
                    size={18}
                    color={theme.colors.textSoft}
                  />
                </Pressable>
              </>
            )}
            {panel === 2 && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Mes annonces</Text>
                <Text style={styles.sectionSubtitle}>
                  Mes annonces de recherche de joueurs
                </Text>
                {feedError ? (
                  <Pressable onPress={() => void reload()}>
                    <Text style={styles.error}>
                      Impossible de charger le fil. Réessayer
                    </Text>
                  </Pressable>
                ) : posts.length ? (
                  posts.map((post) => (
                    <View key={post.post_id} style={styles.post}>
                      <View style={styles.postHeader}>
                        <Ionicons
                          name="people-outline"
                          size={17}
                          color={palette.secondary}
                        />
                        <Text
                          style={[
                            styles.postKind,
                            { color: palette.secondary },
                          ]}
                        >
                          RECHERCHE DE MATES
                        </Text>
                        <Text style={styles.date}>
                          {new Date(post.created_at).toLocaleDateString(
                            "fr-FR",
                          )}
                        </Text>
                      </View>
                      <Text style={styles.postTitle}>{post.title}</Text>
                      {!!post.description && (
                        <Text style={styles.postDescription}>
                          {post.description}
                        </Text>
                      )}
                      <View style={styles.postFooter}>
                        <Text
                          style={[styles.gameLabel, { color: palette.light }]}
                        >
                          {post.game_name}
                        </Text>
                        <Text
                          style={[
                            styles.status,
                            post.post_status === "open" && styles.open,
                          ]}
                        >
                          {post.post_status === "open"
                            ? "En cours"
                            : post.post_status === "closed"
                              ? "Terminée"
                              : "Annulée"}
                        </Text>
                      </View>
                    </View>
                  ))
                ) : (
                  <Text style={styles.empty}>
                    Aucune annonce pour l’instant. Tes annonces HUSHBACK
                    s’afficheront ici.
                  </Text>
                )}
              </View>
            )}
          </>
        )
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.colors.background },
  page: { paddingTop: 13, gap: 13 },
  top: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginHorizontal: 18,
  },
  title: {
    color: theme.colors.text,
    fontSize: 24,
    textTransform: "uppercase",
    fontFamily: "Anton",
    transform: [{ skewX: "-5deg" }],
  },
  settings: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: theme.colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  flex: { flex: 1, minWidth: 0, gap: 3 },
  loading: { marginVertical: 64 },
  errorBox: {
    marginHorizontal: 18,
    padding: 14,
    borderRadius: 14,
    backgroundColor: theme.colors.surface,
  },
  error: { color: theme.colors.danger, fontSize: 13 },
  hero: {
    marginHorizontal: 16,
    minHeight: 236,
    justifyContent: "flex-end",
    borderRadius: 20,
    overflow: "hidden",
    gap: 16,
    padding: 15,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingTop: 76,
  },
  identity: { flexDirection: "row", alignItems: "center", gap: 14 },
  avatarFrame: {
    borderRadius: 50,
    padding: 4,
    borderWidth: 2,
    backgroundColor: theme.colors.background,
  },
  round: { borderRadius: 40, overflow: "hidden" },
  name: {
    fontFamily: "Anton",
    fontSize: 32,
    color: "white",
    textTransform: "uppercase",
    transform: [{ skewX: "-4deg" }],
  },
  handle: { color: "#f6edff", fontSize: 14, fontWeight: "700" },
  meta: { color: "#e5ddef", fontSize: 12, fontWeight: "600" },
  tabs: { marginHorizontal: 16 },
  row: { flexDirection: "row", alignItems: "center", gap: 9 },
  action: {
    minHeight: 45,
    paddingHorizontal: 11,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 12,
    backgroundColor: theme.colors.surfaceSoft,
  },
  actionText: {
    color: "white",
    fontSize: 13,
    fontWeight: "800",
    textAlign: "center",
    flexShrink: 1,
  },
  section: {
    marginHorizontal: 16,
    gap: 10,
    backgroundColor: theme.colors.surface,
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#ffffff10",
  },
  sectionTitle: { fontSize: 17, fontWeight: "800", color: theme.colors.text },
  sectionSubtitle: { color: theme.colors.textSoft, fontSize: 13 },
  edit: {
    alignItems: "center",
    justifyContent: "center",
    minWidth: 41,
    minHeight: 41,
  },
  link: { fontSize: 13, fontWeight: "800" },
  game: {
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#ffffff09",
    backgroundColor: "#211c2c",
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  tag: { fontWeight: "900", fontSize: 10, letterSpacing: 1 },
  gameName: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: "800",
    color: theme.colors.text,
  },
  detail: { color: theme.colors.textSoft, fontSize: 12, lineHeight: 18 },
  bio: { color: theme.colors.textSoft, fontSize: 14, lineHeight: 21 },
  chips: { flexDirection: "row", gap: 7, flexWrap: "wrap", paddingBottom: 5 },
  chip: {
    backgroundColor: theme.colors.surfaceSoft,
    padding: 9,
    borderRadius: 10,
    fontSize: 12,
    fontWeight: "800",
  },
  schedule: { gap: 10 },
  week: { flexDirection: "row", gap: 4 },
  day: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 36,
    borderRadius: 9,
    backgroundColor: theme.colors.surfaceSoft,
  },
  dayText: { fontSize: 11, color: theme.colors.textMuted, fontWeight: "800" },
  miniFace: { borderRadius: 26, borderWidth: 2, overflow: "hidden" },
  preview: { width: 46, height: 46, overflow: "hidden", borderRadius: 11 },
  empty: { color: theme.colors.textSoft, fontSize: 12, lineHeight: 19 },
  shopLink: {
    marginHorizontal: 18,
    marginTop: 6,
    padding: 14,
    borderRadius: 17,
    backgroundColor: theme.colors.surface,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  shopIcon: {
    backgroundColor: theme.colors.surfaceSoft,
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  shopCopy: { flex: 1, gap: 4 },
  shopTitle: { color: theme.colors.text, fontSize: 14, fontWeight: "800" },
  shopSubtitle: { color: theme.colors.textSoft, fontSize: 11 },
  post: {
    backgroundColor: theme.colors.surface,
    padding: 14,
    borderRadius: 15,
    gap: 9,
  },
  postHeader: { flexDirection: "row", gap: 6, alignItems: "center" },
  postKind: {
    color: theme.colors.cyan,
    fontSize: 10,
    fontWeight: "800",
    flex: 1,
  },
  date: { color: theme.colors.textMuted, fontSize: 10 },
  postTitle: { color: theme.colors.text, fontSize: 14, fontWeight: "800" },
  postDescription: {
    color: theme.colors.textSoft,
    fontSize: 12,
    lineHeight: 18,
  },
  postFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  gameLabel: {
    color: theme.colors.primarySoft,
    fontSize: 11,
    fontWeight: "700",
  },
  status: { color: theme.colors.textMuted, fontSize: 10 },
  open: { color: theme.colors.success },
});
