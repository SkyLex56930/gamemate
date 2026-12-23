import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Session } from "@supabase/supabase-js";
import { useFocusEffect } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Filter, normalize, s, SearchBox, SocialAvatar, SocialHeading, stamp } from "../components/Social";
import { FriendsScreen } from "./FriendsScreen";
import { chatName, getConversations, messagePreview, type ConversationItem } from "../lib/messages";
import { supabase } from "../lib/supabase";
import type { MessagesStackParamList } from "../navigation/AppNavigator";

import { useAccentPalette, useMobilePreferences } from "../lib/mobilePreferences";

type Props = NativeStackScreenProps<MessagesStackParamList, "Conversations"> & {
  session: Session;
  onMessage: (id: string) => void;
  onUnreadChange: (count: number) => void;
};

export function MessagesScreen({ session, navigation, onUnreadChange, onMessage }: Props) {
  const palette = useAccentPalette();
  const { preferences } = useMobilePreferences();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<ConversationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async (initial = false) => {
    if (initial) setLoading(true);
    try {
      const rows = await getConversations(session.user.id);
      setItems(rows);
      onUnreadChange(rows.reduce((total, row) => total + row.unread, 0));
      setError("");
    } catch (cause) {
      console.error("Messages / conversations:", cause);
      setError("Impossible de charger les conversations. Appuie ici pour réessayer.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [session.user.id, onUnreadChange]);

  useFocusEffect(useCallback(() => { void load(true); }, [load]));

  useEffect(() => {
    const channel = supabase.channel(`mobile-conversations-${session.user.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, () => void load())
      .on("postgres_changes", { event: "*", schema: "public", table: "conversations" }, () => void load())
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [session.user.id, load]);

  const [unread, setUnread] = useState(false);
  const [query, setQuery] = useState("");
  const [compose, setCompose] = useState(false);
  const term = normalize(query);
  const count = items.filter(item => item.unread > 0).length;
  const filtered = items.filter(({ profile, lastMessage, unread: newCount }) =>
    (!unread || newCount > 0) && normalize([chatName(profile), profile.username && "@" + profile.username,
      lastMessage ? messagePreview(lastMessage.body) : ""].join(" ")).includes(term));

  if (compose) return <FriendsScreen session={session} onClose={() => setCompose(false)}
    onMessage={id => { setCompose(false); onMessage(id); }} />;
  return <View style={s.screen}>
    <FlatList data={filtered} keyExtractor={item => item.conversation.id} keyboardShouldPersistTaps="handled"
      contentContainerStyle={[s.list, { paddingBottom: insets.bottom + 110 }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={palette.light} />}
      ListHeaderComponent={<View style={s.head}>
        <SocialHeading title="Messages" subtitle={loading ? "Chargement…" : count ? count + (count > 1 ? " discussions non lues" : " discussion non lue") : "Tu es à jour"}>
          <Pressable accessibilityRole="button" accessibilityLabel="Nouveau message" style={s.action} onPress={() => setCompose(true)}>
            <Ionicons name="create-outline" color="white" size={23} /></Pressable>
        </SocialHeading>
        <SearchBox hint="Pseudo ou dernier message" value={query} onChange={setQuery} />
        <View style={s.line}>
          <Filter label="Toutes" selected={!unread} press={() => setUnread(false)} />
          <Filter label={preferences.messageBadges ? "Non lues · " + count : "Non lues"} selected={unread} press={() => setUnread(true)} />
        </View>
        {!!error && <Pressable accessibilityRole="button" onPress={() => void load(true)}><Text style={s.error}>{error}</Text></Pressable>}
      </View>}
      ListEmptyComponent={loading ? <ActivityIndicator color={palette.light} /> : error ? null :
        <View style={s.empty}>
          <Ionicons name={unread ? "checkmark-done-circle-outline" : "chatbubbles-outline"} size={36} color={palette.light} />
          <Text style={s.emptyTitle}>{term ? "Aucune discussion trouvée" : unread ? "Tout est lu" : "Commence une discussion"}</Text>
          <Pressable accessibilityRole="button" onPress={() => {
            if (term || unread) { setQuery(""); setUnread(false); } else setCompose(true);
          }}><Text style={[s.hint, { color: palette.light, padding: 10 }]}>{term || unread ? "Voir toutes les discussions" : "Choisir un ami"}</Text></Pressable>
        </View>}
      renderItem={({item}) => <Pressable
        onPress={() => navigation.navigate("Chat", { conversationId: item.conversation.id, profile: item.profile })}
        style={({ pressed }) => [s.row, preferences.density === "compact" && s.rowCompact, pressed && s.pressed]} accessibilityRole="button"
        accessibilityLabel={"Conversation avec " + chatName(item.profile) + (item.unread ? ", non lue" : "")}>
        <SocialAvatar name={chatName(item.profile)} url={item.profile.avatar_url} />
        <View style={s.copy}>
          <View style={s.line}>
            <Text style={s.name} numberOfLines={1}>{chatName(item.profile)}</Text>
            <Text style={[s.meta, !!item.unread && { color: palette.light }]}>{stamp(item.lastMessage?.created_at ?? item.conversation.updated_at)}</Text>
          </View>
          <View style={s.line}>
            <Text style={[s.preview, !!item.unread && s.unread, preferences.messageSize === "large" && { fontSize: 16 }]} numberOfLines={1}>
              {item.lastMessage ? (item.lastMessage.sender_id === session.user.id ? "Toi · " : "") + messagePreview(item.lastMessage.body) : "Commencer la conversation"}
            </Text>
            {preferences.messageBadges && item.unread > 0 && <View style={[s.badge, {backgroundColor: palette.primary}]}>
              <Text style={s.badgeText}>{item.unread > 99 ? "99+" : item.unread}</Text></View>}
          </View>
        </View>
      </Pressable>}
    />
  </View>;
}
