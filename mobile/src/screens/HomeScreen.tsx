import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, ImageBackground, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { Session } from "@supabase/supabase-js";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { stamp } from "../components/Social";
import { Avatar } from "../components/Avatar";
import { BrandLogo } from "../components/BrandLogo";
import { chatName, getConversations, messagePreview, type ConversationItem } from "../lib/messages";
import { getMyProfileSummary, type ProfileSummary } from "../lib/profileSummary";
import { supabase } from "../lib/supabase";
import { theme } from "../theme/theme";
import { useAccentPalette, useMobilePreferences } from "../lib/mobilePreferences";

type Props = {
  session: Session;
  onNavigate: (tab: "Messages" | "Reseau" | "Squads" | "Profil" | "Boutique" | "Jeux") => void;
  onOpenConversation: (item: ConversationItem) => void;
  onUnreadChange: (count: number) => void;
  onPlanning: () => void;
  onNotifications: () => void;
};

export function HomeScreen({ session, onNavigate, onOpenConversation, onUnreadChange, onNotifications, onPlanning }: Props) {
  const palette = useAccentPalette();
  const { preferences } = useMobilePreferences();
  const insets = useSafeAreaInsets();
  const [summary, setSummary] = useState<ProfileSummary | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState(false);
  const [next,setNext] = useState<{title:string;starts_at:string;squad_name:string;going_count:number;max_players:number}|null>(null);
  const [recent, setRecent] = useState<ConversationItem[]>([]);

  const loadProfile = useCallback(async () => {
    try {
      setSummary(await getMyProfileSummary(session.user.id));
      setProfileError(false);
    } catch (error) {
      console.error("Accueil / profil:", error);
      setProfileError(true);
    } finally {
      setProfileLoading(false);
    }
  }, [session.user.id]);

  const loadRecent = useCallback(async () => {
    try {
      const conversations = await getConversations(session.user.id);
      setRecent(conversations.slice(0, 3));
      onUnreadChange(conversations.reduce((count, item) => count + item.unread, 0));
    } catch (error) {
      console.error("Accueil / conversations:", error);
    }
  }, [session.user.id, onUnreadChange]);

  useFocusEffect(useCallback(() => {
    void loadProfile();
    void loadRecent();
    let active = true;
    async function getNext() {
      const {data,error} = await supabase.rpc("get_my_scheduled_sessions_v12",{p_squad_id:null,p_limit:1});
      if(active) setNext(error ? null : data?.[0] ?? null);
    }
    void getNext().catch(()=>{if(active)setNext(null);});
    return ()=>{active=false;};
  }, [loadProfile, loadRecent]));

  useEffect(() => {
    const channel = supabase.channel(`mobile-home-${session.user.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, () => void loadRecent())
      .on("postgres_changes", { event: "*", schema: "public", table: "profiles", filter: `id=eq.${session.user.id}` }, () => void loadProfile())
      .on("postgres_changes", { event: "*", schema: "public", table: "user_games", filter: `user_id=eq.${session.user.id}` }, () => void loadProfile())
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [session.user.id, loadRecent, loadProfile]);

  const profile = summary?.profile;
  const name = profile?.display_name || profile?.username || "Joueur";

  return <View style={styles.root}>
    <ScrollView contentContainerStyle={[styles.page, { paddingBottom: insets.bottom + 110 }]}
      showsVerticalScrollIndicator={false}>
      <View style={styles.topbar}>
        <BrandLogo style={styles.logo} />
        <View style={{flex:1}} />
        <Pressable onPress={()=>onNavigate("Profil")} accessibilityLabel="Mon profil" accessibilityRole="button" style={{marginRight:10}}>
          <Avatar url={profile?.avatar_url} name={name} size={44}/>
        </Pressable>
        <Pressable onPress={onNotifications} style={styles.notificationButton} accessibilityRole="button" accessibilityLabel="Voir les notifications">
          <Ionicons name="notifications-outline" size={21} color={theme.colors.text} />
        </Pressable>
      </View>

      <ImageBackground style={styles.hero} source={require("../../assets/hushback/squad.png")}>
        <LinearGradient colors={["rgba(10,4,22,0.96)", "rgba(10,4,22,0.50)", "rgba(10,4,22,0)"]}
          start={{ x: 0, y: 1 }} end={{ x: 0.96, y: 0.1 }} style={styles.heroCopy}>
          <Text style={styles.welcomeKicker} numberOfLines={1}>{summary?.games[0]?.toUpperCase() ?? "ESPACE DE JEU"}</Text>
          <Text style={styles.welcomeTitle} adjustsFontSizeToFit minimumFontScale={0.65} numberOfLines={2}>
            Salut,{"\n"}<Text style={{ color: palette.light }}>{name.split(" ")[0]} !</Text>
          </Text>
          <Pressable accessibilityRole="button" style={[styles.play, { backgroundColor: palette.primary }]} onPress={() => onNavigate("Reseau")}>
            <Ionicons name="search" color="white" size={16} /><Text style={styles.playText}>Trouver des mates</Text>
          </Pressable>
        </LinearGradient>
      </ImageBackground>
      {next && <Pressable accessibilityRole="button" onPress={onPlanning} style={[styles.discover,{marginTop:14}]}>
        <View style={styles.discoverIcon}><Ionicons name="calendar-outline" color={palette.light} size={22}/></View>
        <View style={styles.discoverCopy}>
          <Text style={[styles.label,{color:palette.light}]} numberOfLines={1}>{next.squad_name || "PROCHAINE PARTIE"}</Text>
          <Text style={styles.discoverTitle} numberOfLines={1}>{next.title}</Text>
          <Text style={styles.discoverDescription}>{new Date(next.starts_at).toLocaleString("fr-FR",{weekday:"short",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})} · {next.going_count}/{next.max_players}</Text>
        </View><Ionicons name="chevron-forward" size={17} color={theme.colors.textSoft} />
      </Pressable>}
      <View style={styles.shortcuts}>
        <Pressable accessibilityRole="button" style={styles.shortcut} onPress={() => onNavigate("Squads")}>
          <Ionicons name="people-outline" size={20} color={palette.light}/><Text adjustsFontSizeToFit numberOfLines={1} style={styles.shortcutText}>Ma squad</Text>
        </Pressable>
        <Pressable accessibilityRole="button" style={styles.shortcut} onPress={onNotifications}>
          <Ionicons name="person-add-outline" size={20} color={palette.light}/><Text adjustsFontSizeToFit numberOfLines={1} style={styles.shortcutText}>Invitations</Text>
        </Pressable>
      </View>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Messages récents</Text>
        <Pressable onPress={() => onNavigate("Messages")} accessibilityRole="button">
          <Text style={[styles.seeAll, { color: palette.light }]}>Voir tout</Text>
        </Pressable>
      </View>
      {recent.length ? recent.map((item) => <Pressable key={item.conversation.id}
        onPress={() => onOpenConversation(item)} style={styles.conversation} accessibilityRole="button">
        <Avatar name={chatName(item.profile)} url={item.profile.avatar_url} size={46} />
        <View style={styles.conversationMain}>
          <View style={styles.conversationTop}>
            <Text style={styles.conversationName} numberOfLines={1}>{chatName(item.profile)}</Text>
            <Text style={styles.time}>{item.lastMessage
              ? stamp(item.lastMessage.created_at) : ""}</Text>
          </View>
          <View style={styles.conversationBottom}>
            <Text numberOfLines={1} style={[styles.preview, preferences.messageSize === "large" && styles.previewLarge]}>
              {item.lastMessage ? messagePreview(item.lastMessage.body) : "Commencer la conversation"}
            </Text>
            {preferences.messageBadges && item.unread > 0 && <View style={[styles.unread, { backgroundColor: palette.primary }]}>
              <Text style={styles.unreadText}>{item.unread}</Text>
            </View>}
          </View>
        </View>
      </Pressable>) : <Text style={styles.noConversations}>Tes discussions apparaîtront ici.</Text>}

      {profileLoading && !summary ? <ActivityIndicator style={styles.loading} color={palette.primary} /> :
        profileError && !summary ? <Pressable style={styles.retry} onPress={() => void loadProfile()}>
          <Text style={styles.retryText}>Impossible de charger ton profil. Appuie pour réessayer.</Text>
        </Pressable> :
        summary && <LinearGradient colors={["#21172E", "#181121", "#13101B"]}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.profileCard}>
          <Text style={styles.label}>MES JEUX</Text>
          {summary.games.length ? <View style={styles.games}>
            {summary.games.slice(0, 3).map((game, index) => <View style={styles.game} key={`${game}-${index}`}>
              <Text style={styles.gameText} numberOfLines={1}>{game}</Text>
            </View>)}
            {summary.gameCount > 3 && <Text style={styles.moreGames}>+{summary.gameCount - 3}</Text>}
          </View> : <Pressable accessibilityRole="button" onPress={()=>onNavigate("Jeux")} style={{paddingVertical:12}}>
            <Text style={{color:palette.light,fontWeight:"800"}}>＋ Choisir mes jeux</Text>
            <Text style={styles.emptyGames}>Ajoute tes plateformes et ton style de jeu quand tu veux.</Text>
          </Pressable>}

          {summary.completion !== null && <View style={styles.completion}>
            <View style={styles.completionLine}>
              <Text style={styles.completionLabel}>Profil complété</Text>
              <Text style={[styles.completionValue, { color: palette.light }]}>{summary.completion}%</Text>
            </View>
            <View style={styles.track}><View style={[styles.fill, { width: `${summary.completion}%`, backgroundColor: palette.primary }]} /></View>
          </View>}

          <Pressable style={styles.profileLink} onPress={() => onNavigate("Profil")} accessibilityRole="button">
            <Text style={[styles.profileLinkText, { color: palette.light }]}>Voir mon profil</Text>
            <Ionicons name="arrow-forward" size={17} color={palette.light} />
          </Pressable>
        </LinearGradient>}

      <Pressable style={styles.discover} onPress={() => onNavigate("Boutique")} accessibilityRole="button">
        <View style={styles.discoverIcon}>
          <Ionicons name="sparkles-outline" size={21} color={palette.secondary} />
        </View>
        <View style={styles.discoverCopy}>
          <Text style={styles.discoverTitle}>Boutique HUSHBACK</Text>
          <Text style={styles.discoverDescription}>Découvre les cadres, bannières et récompenses.</Text>
        </View>
        <Ionicons name="chevron-forward" size={17} color={theme.colors.textSoft} />
      </Pressable>
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.colors.background },
  page: { paddingHorizontal: 18, paddingTop: 10 },
  topbar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 13 },
  logo: { width: 157, height: 52 },
  notificationButton: { width: 44, height: 44, borderRadius: 15, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface },
  hero: { width: "100%", borderRadius: 21, overflow: "hidden", borderWidth: 1, borderColor: "#6F408E" },
  heroCopy: { padding: 18, minHeight: 208, justifyContent: "center", alignItems: "flex-start" },
  welcomeKicker: { color: "#ECC6FF", fontSize: 10, fontWeight: "800", letterSpacing: 1.5, maxWidth: "70%" },
  welcomeTitle: { fontFamily: "Anton", fontSize: 39, lineHeight: 46, color: "white", textTransform: "uppercase", transform: [{ skewX: "-6deg" }], paddingLeft: 5, maxWidth: "70%", marginVertical: 8 },
  play: { minHeight: 43, borderRadius: 12, paddingHorizontal: 15, flexDirection: "row", gap: 8, alignItems: "center" },
  playText: { color: "white", fontSize: 13, fontWeight: "800" },
  shortcuts: { flexDirection: "row", gap: 10, marginTop: 13 },
  shortcut: { flex: 1, minHeight: 54, gap: 7, flexDirection: "row", alignItems: "center", paddingHorizontal: 11, backgroundColor: theme.colors.surface, borderRadius: 13, borderWidth: 1, borderColor: theme.colors.border },
  shortcutText: { color: "white", fontWeight: "700", fontSize: 13, flex: 1 },
  loading: { marginVertical: 65 },
  retry: { padding: 24, borderRadius: 16, backgroundColor: theme.colors.surface },
  retryText: { color: theme.colors.danger },
  profileCard: { marginTop: 21, padding: 16, borderRadius: 18, borderWidth: 1, borderColor: "#422D57",
    shadowColor: theme.colors.primary, shadowOpacity: 0.22, shadowRadius: 22, shadowOffset: { width: 0, height: 10 }, elevation: 8 },
  identity: { flexDirection: "row", alignItems: "center", gap: 12 },
  identityText: { flex: 1, gap: 3 },
  name: { color: theme.colors.text, fontSize: 21, fontWeight: "800" },
  handle: { color: theme.colors.textSoft, fontSize: 13 },
  editButton: { height: 38, width: 38, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: theme.colors.surfaceSoft },
  bio: { color: theme.colors.text, fontSize: 13, lineHeight: 19, marginTop: 15 },
  bioEmpty: { color: theme.colors.textSoft },
  meta: { flexDirection: "row", flexWrap: "wrap", gap: 13, marginTop: 12 },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  metaText: { color: theme.colors.textSoft, fontSize: 12 },
  separator: { height: 1, backgroundColor: theme.colors.border, marginTop: 16, marginBottom: 13 },
  label: { color: theme.colors.textMuted, fontSize: 10, fontWeight: "800", letterSpacing: 1 },
  games: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 7, marginTop: 9 },
  game: { maxWidth: "65%", paddingHorizontal: 10, paddingVertical: 7, borderRadius: 9, backgroundColor: theme.colors.surfaceSoft },
  gameText: { color: theme.colors.text, fontSize: 12, fontWeight: "600" },
  moreGames: { color: theme.colors.textSoft, fontSize: 12 },
  emptyGames: { color: theme.colors.textSoft, fontSize: 12, marginTop: 8 },
  completion: { marginTop: 17, gap: 7 },
  completionLine: { flexDirection: "row", justifyContent: "space-between" },
  completionLabel: { color: theme.colors.textSoft, fontSize: 12 },
  completionValue: { color: theme.colors.primarySoft, fontWeight: "800", fontSize: 12 },
  track: { height: 5, borderRadius: 4, backgroundColor: theme.colors.surfaceHover, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 4, backgroundColor: theme.colors.primary },
  profileLink: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: theme.colors.border },
  profileLinkText: { color: theme.colors.primarySoft, fontSize: 13, fontWeight: "700" },
  sectionHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 26, marginBottom: 5 },
  sectionTitle: { color: theme.colors.text, fontSize: 18, fontWeight: "800" },
  seeAll: { color: theme.colors.primarySoft, fontSize: 12, fontWeight: "700" },
  conversation: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  conversationMain: { flex: 1, gap: 5 },
  conversationTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  conversationName: { color: theme.colors.text, fontSize: 14, fontWeight: "700", flex: 1 },
  time: { color: theme.colors.textMuted, fontSize: 10 },
  conversationBottom: { flexDirection: "row", alignItems: "center", gap: 8 },
  preview: { flex: 1, color: theme.colors.textSoft, fontSize: 12 },
  previewLarge: { fontSize: 15 },
  unread: { minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: theme.colors.primary },
  unreadText: { color: "#FFFFFF", fontSize: 10, fontWeight: "800" },
  noConversations: { color: theme.colors.textSoft, fontSize: 13, marginTop: 12 },
  discover: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 15, padding: 13, borderRadius: 15, backgroundColor: theme.colors.surface },
  discoverIcon: { width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: theme.colors.surfaceSoft },
  discoverCopy: { flex: 1, gap: 3 },
  discoverTitle: { color: theme.colors.text, fontSize: 13, fontWeight: "700" },
  discoverDescription: { color: theme.colors.textSoft, fontSize: 11, lineHeight: 15 },
});
