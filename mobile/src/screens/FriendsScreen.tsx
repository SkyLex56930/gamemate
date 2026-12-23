import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import type { Session } from "@supabase/supabase-js";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import { supabase } from "../lib/supabase";
import { useAccentPalette, useMobilePreferences } from "../lib/mobilePreferences";
import { useDirectCalls } from "../lib/directCalls";
import { type ChatProfile, chatName } from "../lib/messages";
import { connected, displayStatus, Filter, normalize, type Presence, s, SearchBox, SocialAvatar, SocialHeading } from "../components/Social";

type Friend = ChatProfile & { presence?: Presence };
type Props = { session: Session; onMessage: (userId: string) => void; onClose?: () => void };
export function FriendsScreen({ session, onMessage, onClose }: Props) {
  const palette = useAccentPalette();
  const { preferences } = useMobilePreferences();
  const insets = useSafeAreaInsets();
  const { startCall, busy } = useDirectCalls();
  const [friends, setFriends] = useState<Friend[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [refresh, setRefresh] = useState(false);
  const [query, setQuery] = useState("");
  const [online, setOnline] = useState(false);
  const [unknown, setUnknown] = useState(false);
  const sequence = useRef(0);
  const uid = session.user.id;
  const load = useCallback(async () => {
    const current = ++sequence.current;
    try {
      const links = await supabase.from("friendships").select("requester_id,addressee_id")
        .eq("status", "accepted").or(`requester_id.eq.${uid},addressee_id.eq.${uid}`);
      if (links.error) throw links.error;
      const ids = [...new Set((links.data ?? []).map(row => row.requester_id === uid ? row.addressee_id : row.requester_id))];
      let rows: Friend[] = [];
      let missing = false;
      if (ids.length) {
        const [profiles, statuses] = await Promise.all([
          supabase.from("profiles").select("id,username,display_name,avatar_url").in("id", ids),
          supabase.rpc("get_presence_v15", { p_user_ids: ids }),
        ]);
        if (profiles.error) throw profiles.error;
        missing = !!statuses.error;
        const byId = new Map(((statuses.data ?? []) as Presence[]).map(p => [p.user_id, p]));
        rows = ((profiles.data ?? []) as ChatProfile[]).map(p => ({ ...p, presence: byId.get(p.id) }))
          .sort((a,b) => Number(connected(b.presence)) - Number(connected(a.presence)) || chatName(a).localeCompare(chatName(b), "fr"));
      }
      if (current === sequence.current) {
        setFriends(rows); setError(false); setUnknown(missing);
        if (missing) setOnline(false);
      }
    } catch {
      if (current === sequence.current) setError(true);
    } finally {
      if (current === sequence.current) { setLoading(false); setRefresh(false); }
    }
  }, [uid]);

  useFocusEffect(useCallback(() => {
    void load();
    const channel = supabase.channel("hb-friends-" + uid)
      .on("postgres_changes", { event: "*", schema: "public", table: "friendships" }, () => void load()).subscribe();
    const timer = setInterval(() => void load(), 60000);
    return () => { sequence.current++; clearInterval(timer); void supabase.removeChannel(channel); };
  }, [load, uid]));

  const available = friends.filter(f => connected(f.presence)).length;
  const term = normalize(query);
  const filtered = friends.filter(f => (!online || connected(f.presence)) &&
    normalize([chatName(f), f.username && "@" + f.username, displayStatus(f.presence)].join(" ")).includes(term));
  return <View style={s.screen}>
    <FlatList data={filtered} keyExtractor={f => f.id} keyboardShouldPersistTaps="handled"
      contentContainerStyle={[s.list, { paddingBottom: insets.bottom + 110 }]}
      refreshControl={<RefreshControl refreshing={refresh} onRefresh={() => { setRefresh(true); void load(); }} tintColor={palette.light} />}
      ListHeaderComponent={<View style={s.head}>
        <SocialHeading title={onClose ? "Écrire à un ami" : "Mes amis"}
          subtitle={onClose ? "Choisis une personne" : unknown ? "Statuts indisponibles" : `${available} en ligne · ${friends.length} ami${friends.length > 1 ? "s" : ""}`}>
          {onClose && <Pressable onPress={onClose} style={s.action} accessibilityRole="button" accessibilityLabel="Retour aux messages">
            <Ionicons name="close" size={23} color="#fff" /></Pressable>}
        </SocialHeading>
        <SearchBox value={query} onChange={setQuery} hint="Rechercher un ami" />
        <View style={s.line}>
          <Filter label={`Tous · ${friends.length}`} selected={!online} press={() => setOnline(false)} />
          {!unknown && <Filter label={`En ligne · ${available}`} selected={online} press={() => setOnline(true)} />}
        </View>
        {error && <Pressable accessibilityRole="button" onPress={() => void load()}><Text style={s.error}>Chargement impossible. Appuie pour réessayer.</Text></Pressable>}
      </View>}
      ListEmptyComponent={loading ? <ActivityIndicator color={palette.light} /> : error ? null :
        <View style={s.empty}><Ionicons name="people-outline" size={30} color={palette.light} />
          <Text style={s.emptyTitle}>{term ? "Aucun résultat" : online ? "Personne en ligne" : "Aucun ami pour le moment"}</Text>
          <Text style={s.hint}>{term ? "Essaie un autre pseudo." : online ? "Affiche tous tes amis pour leur écrire." : "Dans Réseau, ouvre Découvrir pour trouver des joueurs."}</Text>
        </View>}
      renderItem={({ item }) => <View style={[s.row, preferences.density === "compact" && s.rowCompact]}>
        <Pressable style={({pressed}) => [s.line, { flex: 1, gap: 12 }, pressed && s.pressed]} onPress={() => onMessage(item.id)}
          accessibilityRole="button" accessibilityLabel={`Écrire à ${chatName(item)}. ${displayStatus(item.presence)}`}>
          <SocialAvatar name={chatName(item)} url={item.avatar_url} presence={item.presence} />
          <View style={s.copy}>
            <Text style={[s.name, { flex: 0 }]} numberOfLines={1}>{chatName(item)}</Text>
            <Text numberOfLines={1} style={[s.meta, { fontSize: 13 }, item.presence?.status === "online" && { color: "#65DFC2" }]}>
              {displayStatus(item.presence) || (item.username ? "@" + item.username : "Ami")}</Text>
          </View>
        </Pressable>
        {!onClose && <Pressable disabled={busy} onPress={() => void startCall(item.id)}
          accessibilityRole="button" accessibilityLabel={`Appeler ${chatName(item)}`}
          style={[s.action, { borderColor: "#352D44", backgroundColor: "#191522" }, busy && s.pressed]}>
          <Ionicons name="call-outline" size={19} color="#E5DAF8" /></Pressable>}
        <Pressable onPress={() => onMessage(item.id)} accessibilityRole="button" accessibilityLabel={`Message à ${chatName(item)}`}
          style={[s.action, { backgroundColor: palette.primary + "26", borderColor: palette.primary + "40" }]}>
          <Ionicons name="chatbubble-ellipses-outline" size={21} color={palette.light} /></Pressable>
      </View>}
    />
  </View>;
}
