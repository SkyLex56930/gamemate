import type { ReactNode } from "react";
import { ImageBackground, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useAccentPalette } from "../lib/mobilePreferences";
import { theme } from "../theme/theme";
import { Avatar } from "./Avatar";

export function SocialHeading({ title, subtitle, children }: { title: string; subtitle: string; children?: ReactNode }) {
  return <ImageBackground style={s.cover} source={require("../../assets/hushback/horizon.png")}>
    <LinearGradient style={s.shade} colors={["#100A20", "rgba(18,9,38,0.84)", "rgba(17,7,30,0.08)"]}
      start={{ x: 0, y: 0.6 }} end={{ x: 0.88, y: 0.38 }}>
      <View style={{ flex: 1 }}>
        <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={s.title}>{title}</Text>
        <Text numberOfLines={2} style={s.subtitle}>{subtitle}</Text>
      </View>
      {children}
    </LinearGradient>
  </ImageBackground>;
}

export function SearchBox({ value, onChange, hint }: { value: string; onChange: (q: string) => void; hint: string }) {
  const palette = useAccentPalette();
  return <View style={s.search}>
    <Ionicons name="search-outline" size={19} color={theme.colors.textMuted} />
    <TextInput value={value} onChangeText={onChange} autoCorrect={false} autoCapitalize="none" returnKeyType="search"
      keyboardAppearance="dark" accessibilityLabel={hint} placeholder={hint} placeholderTextColor={theme.colors.textMuted}
      selectionColor={palette.light} style={s.input} />
    {!!value && <Pressable accessibilityRole="button" accessibilityLabel="Effacer la recherche" hitSlop={8} onPress={() => onChange("")}>
      <Ionicons name="close-circle" size={21} color={theme.colors.textSoft} />
    </Pressable>}
  </View>;
}

export function Filter({ label, selected, press }: { label: string; selected: boolean; press: () => void }) {
  const palette = useAccentPalette();
  return <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={press}
    style={[s.filter, selected && { backgroundColor: palette.primary + "26", borderColor: palette.primary + "80" }]}>
    <Text numberOfLines={1} adjustsFontSizeToFit style={[s.filterText, selected && { color: palette.light }]}>{label}</Text>
  </Pressable>;
}

export const normalize = (text: string) => text.trim().toLocaleLowerCase("fr").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
export function stamp(iso: string, full = false) {
  const value = new Date(iso);
  const day = new Date();
  const date = value.toDateString();
  if (date === day.toDateString()) return full ? "Aujourd’hui" : value.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  day.setDate(day.getDate() - 1);
  if (date === day.toDateString()) return "Hier";
  return value.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: full ? "numeric" : undefined });
}

export type Presence = { user_id: string; status: string; custom_status?: string; activity_text?: string; activity_game_name?: string };
export const connected = (p?: Presence) => !!p && ["online", "away", "dnd"].includes(p.status);
export function displayStatus(p?: Presence) {
  if (!p) return "";
  if (!connected(p)) return "Hors ligne";
  if (p.status === "away") return "Absent";
  if (p.status === "dnd") return "Ne pas déranger";
  return p.custom_status || [p.activity_game_name, p.activity_text].filter(Boolean).join(" · ") || "En ligne";
}

export function SocialAvatar({ name, url, presence, size = 51 }: { name: string; url: string | null; presence?: Presence; size?: number }) {
  const color = presence?.status === "online" ? "#4CE3AC" : presence?.status === "dnd" ? "#FF7594" : presence?.status === "away" ? "#FDB451" : "#847F98";
  return <View>
    <Avatar name={name} url={url} size={size} />
    {presence && <View style={[s.dot, { backgroundColor: color }]} />}
  </View>;
}

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  list: { paddingHorizontal: 16, paddingTop: 16 },
  head: { gap: 13, marginBottom: 6 },
  cover: { overflow: "hidden", borderRadius: 19, backgroundColor: "#241043" },
  shade: { paddingHorizontal: 19, paddingVertical: 16, minHeight: 103, flexDirection: "row", alignItems: "center", gap: 10 },
  title: { color: "#fff", fontSize: 32, fontFamily: "Anton", textTransform: "uppercase", transform: [{ skewX: "-6deg" }], paddingRight: 7 },
  subtitle: { color: "#E5D8F7", fontSize: 12, marginTop: 4, fontWeight: "600" },
  action: { width: 44, height: 44, borderRadius: 15, backgroundColor: "#1C102BDD", borderWidth: 1, borderColor: "#FFFFFF50", alignItems: "center", justifyContent: "center" },
  search: { backgroundColor: "#181421", borderWidth: 1, borderColor: "#31293C", borderRadius: 15, flexDirection: "row", gap: 10, paddingHorizontal: 14, alignItems: "center" },
  input: { flex: 1, minHeight: 46, paddingVertical: 10, color: "#F7F1FF", fontSize: 15 },
  line: { flexDirection: "row", alignItems: "center", gap: 8 },
  filter: { minHeight: 38, flexShrink: 1, justifyContent: "center", paddingHorizontal: 15, borderRadius: 24, borderWidth: 1, backgroundColor: "#17131F", borderColor: "#2C2637" },
  filterText: { color: "#BDB6CA", fontWeight: "700", fontSize: 13 },
  dot: { position: "absolute", bottom: 0, right: -1, width: 15, height: 15, borderRadius: 9, borderWidth: 2.5, borderColor: theme.colors.background },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, paddingHorizontal: 4, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#30293B" },
  rowCompact: { paddingVertical: 9 },
  pressed: { opacity: 0.65 },
  copy: { flex: 1, gap: 5, minWidth: 0 },
  name: { color: "#F9F6FF", fontSize: 16, fontWeight: "800", flex: 1 },
  meta: { color: "#A49BAF", fontSize: 11, fontWeight: "600" },
  preview: { color: "#AFA7BF", fontSize: 13.5, flex: 1 },
  unread: { color: "#FBF7FF", fontWeight: "700" },
  badge: { borderRadius: 12, minWidth: 21, height: 21, justifyContent: "center", alignItems: "center", paddingHorizontal: 5 },
  badgeText: { color: "white", fontWeight: "900", fontSize: 11 },
  empty: { alignItems: "center", gap: 10, paddingVertical: 36, paddingHorizontal: 20 },
  emptyTitle: { color: "#FCF9FF", fontWeight: "800", fontSize: 17, textAlign: "center" },
  hint: { color: "#BCB1CC", fontSize: 14, lineHeight: 20, textAlign: "center" },
  error: { color: theme.colors.danger, paddingVertical: 14, fontSize: 14, textAlign: "center" },
});
