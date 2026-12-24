import { beforeVoiceNote, playEffect, silenceEffects } from "../lib/sounds";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus,
  useAudioRecorder, useAudioRecorderState } from "expo-audio";
import type { Session } from "@supabase/supabase-js";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { SocialAvatar, stamp } from "../components/Social";
import { LinearGradient } from "expo-linear-gradient";
import { chatName, formatVoiceDuration, getMessages, markRead, MAX_VOICE_DURATION_SECONDS,
  parseVoiceMessage, sendMessage, VOICE_MESSAGE_BUCKET, VOICE_MESSAGE_MARKER,
  type Message, type VoiceMessagePayload } from "../lib/messages";
import { supabase } from "../lib/supabase";
import type { MessagesStackParamList } from "../navigation/AppNavigator";
import { theme } from "../theme/theme";
import { accentPalettes, useMobilePreferences } from "../lib/mobilePreferences";
import { useAndroidKeyboardOverlap } from "../lib/useAndroidKeyboardOverlap";
import { useDirectCalls } from "../lib/directCalls";

type Props = NativeStackScreenProps<MessagesStackParamList, "Chat"> & { session: Session };

export function ChatScreen({ session, navigation, route }: Props) {
  const { preferences } = useMobilePreferences();
  const accent = accentPalettes[preferences.accent].primary;
  const { conversationId, profile } = route.params;
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [sendingVoice, setSendingVoice] = useState(false);
  const [error, setError] = useState("");
  const atBottom = useRef(true);
  const list = useRef<FlatList<Message>>(null);
  const request = useRef(0);
  const { top } = useSafeAreaInsets();
  const { root, keyboardInset, measureKeyboardOverlap } = useAndroidKeyboardOverlap();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder, 250);
  const { startCall, busy: callBusy } = useDirectCalls();
  const preparing = useRef(false);
  const mounted = useRef(false);
  const quiet = useRef<(() => void) | null>(null);
  const resumeSounds = useCallback(async () => {
    if (!quiet.current) return;
    quiet.current();
    quiet.current = null;
    await setAudioModeAsync({ playsInSilentMode: false, allowsRecording: false })
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; void resumeSounds(); };
  }, [resumeSounds]);
  useEffect(() => {
    if (recorderState.isRecording) return () => { void resumeSounds(); };
  }, [recorderState.isRecording, resumeSounds]);

  const load = useCallback(async () => {
    const currentRequest = ++request.current;
    try {
      const rows = await getMessages(conversationId);
      if (currentRequest !== request.current) return;
      setMessages(rows);
      setError("");
      if (rows.some((row) => row.sender_id !== session.user.id && !row.read_at)) {
        await markRead(conversationId);
      }
    } catch (cause) {
      console.error("Messages / chat:", cause);
      if (currentRequest === request.current) setError("Impossible de charger cette conversation.");
    } finally {
      if (currentRequest === request.current) setLoading(false);
    }
  }, [conversationId, session.user.id]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => { if (active) void load(); });
    const channel = supabase.channel(`mobile-chat-${conversationId}`)
      .on("postgres_changes", {
        event: "*", schema: "public", table: "messages", filter: `conversation_id=eq.${conversationId}`,
      }, () => void load())
      .subscribe();
    const activeRequest = request;
    return () => { active = false; activeRequest.current++; void supabase.removeChannel(channel); };
  }, [conversationId, load]);

  async function send() {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setError("");
    try {
      await sendMessage(conversationId, body);
      playEffect("send");
      atBottom.current = true;
      setDraft(current => current === draft ? "" : current);
      await load();
    } catch (cause) {
      console.error("Messages / send:", cause);
      const message = cause instanceof Error ? cause.message : "";
      setError(message.includes("messaging_muted") ? "Tu ne peux pas envoyer de messages pendant ton mute."
        : message.includes("account_restricted") ? "Ton compte ne peut pas envoyer de messages actuellement."
        : message.includes("conversation_blocked") ? "Impossible d'envoyer le message : cette conversation est bloquée."
        : "Envoi impossible. Réessaie.");
    } finally {
      setSending(false);
    }
  }

  async function startRecording() {
    if (preparing.current || quiet.current || sendingVoice || recorderState.isRecording) return;
    preparing.current = true;
    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (!permission.granted) {
        Alert.alert("Microphone", "Autorise HUSHBACK à utiliser le micro pour envoyer un message vocal.");
        return;
      }
      setError("");
      if (!mounted.current || !navigation.isFocused()) return;
      await beforeVoiceNote();
      if (!mounted.current || !navigation.isFocused()) return;
      quiet.current = silenceEffects();
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
      await recorder.prepareToRecordAsync();
      if (!mounted.current || !navigation.isFocused()) { await resumeSounds(); return; }
      recorder.record({ forDuration: MAX_VOICE_DURATION_SECONDS });
    } catch (cause) {
      await resumeSounds();
      console.error("Messages / enregistrement mobile :", cause);
      setError("Impossible de démarrer l’enregistrement vocal.");
    } finally { preparing.current = false; }
  }

  async function stopRecording(send = true) {
    if (!recorderState.isRecording) return;
    const duration = Math.max(1, Math.round(recorderState.durationMillis / 1000));
    try { await recorder.stop(); } finally { await resumeSounds(); }
    playEffect("stop");
    if (!send || !recorder.uri) return;
    if (duration < 1) { setError("Le message vocal est trop court."); return; }
    setSendingVoice(true);
    try {
      const response = await fetch(recorder.uri);
      const audio = await response.arrayBuffer();
      const path = `${conversationId}/${session.user.id}/${Date.now()}-${Math.random().toString(36).slice(2)}.m4a`;
      const { error: uploadError } = await supabase.storage.from(VOICE_MESSAGE_BUCKET)
        .upload(path, audio, { contentType: "audio/mp4", cacheControl: "3600", upsert: false });
      if (uploadError) throw uploadError;
      const payload: VoiceMessagePayload = { version: 1, path,
        duration: Math.min(MAX_VOICE_DURATION_SECONDS, duration), mime: "audio/mp4" };
      try {
        await sendMessage(conversationId, `🎙️ Message vocal${VOICE_MESSAGE_MARKER}${JSON.stringify(payload)}`);
      } catch (sendError) {
        await supabase.storage.from(VOICE_MESSAGE_BUCKET).remove([path]);
        throw sendError;
      }
      playEffect("success");
      await load();
    } catch (cause) {
      console.error("Messages / vocal mobile :", cause);
      setError("Le message vocal n’a pas pu être envoyé.");
    } finally { setSendingVoice(false); }
  }

  return <View ref={root} style={styles.root} onLayout={measureKeyboardOverlap}>
    <SafeAreaView style={[styles.root, Platform.OS === "android" && { paddingBottom: keyboardInset }]} edges={["bottom"]}>
    <KeyboardAvoidingView style={styles.root} keyboardVerticalOffset={Platform.OS === "ios" ? top : 0} behavior={Platform.OS === "ios" ? "padding" : undefined}>
    <View style={styles.header}>
      <Pressable onPress={() => navigation.goBack()} accessibilityLabel="Retour aux conversations" style={styles.back}>
        <Ionicons name="arrow-back" size={23} color={theme.colors.text} />
      </Pressable>
      <SocialAvatar name={chatName(profile)} url={profile.avatar_url} size={43} />
      <View style={styles.identity}>
        <Text style={styles.name} numberOfLines={1}>{chatName(profile)}</Text>
        {!!profile.username && <Text style={styles.handle} numberOfLines={1}>@{profile.username}</Text>}
      </View>
      <Pressable disabled={callBusy} onPress={() => void startCall(profile.id)} accessibilityLabel={`Appeler ${chatName(profile)}`}
        style={[styles.headerAction, callBusy && styles.disabled]}>
        <Ionicons name="call-outline" size={20} color={theme.colors.cyan} />
      </Pressable>
    </View>
    {loading ? <ActivityIndicator style={styles.loading} color={accent} /> :
      <FlatList ref={list} data={messages} keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.thread, preferences.density === "compact" && styles.threadCompact]}
        keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
        onScroll={({nativeEvent: {contentOffset, layoutMeasurement, contentSize}}) => {
          atBottom.current = contentOffset.y + layoutMeasurement.height > contentSize.height - 100;
        }} scrollEventThrottle={48}
        onContentSizeChange={() => { if (atBottom.current) list.current?.scrollToEnd({ animated: false }); }}
        onLayout={() => { if (atBottom.current) list.current?.scrollToEnd({ animated: false }); }}
        ListEmptyComponent={<View style={styles.intro}>
          <SocialAvatar name={chatName(profile)} url={profile.avatar_url} size={72} />
          <Text style={styles.empty}>Dis bonjour à {chatName(profile)} !</Text>
        </View>}
        renderItem={({ item, index }) => {
          const mine = item.sender_id === session.user.id;
          const previous = messages[index - 1];
          const next = messages[index + 1];
          const day = stamp(item.created_at, true);
          const first = !previous || stamp(previous.created_at, true) !== day;
          const last = !next || next.sender_id !== item.sender_id || Date.parse(next.created_at) - Date.parse(item.created_at) > 180000 || stamp(next.created_at, true) !== day;
          const vocal = parseVoiceMessage(item.body);
          return <View>
            {first && <View style={styles.divider}><View style={styles.line} /><Text style={styles.day}>{day}</Text><View style={styles.line} /></View>}
            <View style={[styles.group, mine && { justifyContent: "flex-end" }]}>
              {!mine && <View style={styles.thumb}>{last && <SocialAvatar name={chatName(profile)} url={profile.avatar_url} size={30} />}</View>}
              <View style={{ maxWidth: "82%", alignItems: mine ? "flex-end" : "flex-start" }}>
                <LinearGradient colors={mine ? [accent, "#59228F"] : ["#262032","#201B2A"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.7 }}
                  style={[styles.bubble, last && (mine ? styles.mine : styles.theirs)]}>
                  {vocal ? <VoiceMessagePlayer payload={vocal} mine={mine} />
                    : <Text selectable style={[styles.body, preferences.messageSize === "large" && styles.bodyLarge]}>{item.body}</Text>}
                </LinearGradient>
                {last && <Text style={styles.time}>{new Date(item.created_at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}{mine && item.read_at ? "  ·  Lu" : ""}</Text>}
              </View>
            </View>
          </View>;
        }}
      />}
    {!!error && <Pressable onPress={() => void load()} style={styles.errorBox}><Text style={styles.error}>{error}</Text></Pressable>}
    {recorderState.isRecording ? <View style={styles.recordingBar}>
      <Pressable onPress={() => void stopRecording(false)} style={styles.recordAction} accessibilityLabel="Annuler le vocal">
        <Ionicons name="trash-outline" size={21} color={theme.colors.textSoft} /></Pressable>
      <View style={styles.recordDot} /><Text style={styles.recordTime}>{formatVoiceDuration(recorderState.durationMillis / 1000)}</Text>
      <View style={styles.wave}>{Array.from({ length: 13 }, (_, index) => <View key={index} style={[styles.waveBar, { height: 7 + ((index * 7) % 18) }]} />)}</View>
      <Pressable onPress={() => void stopRecording(true)} style={[styles.recordAction, styles.stopAction]} accessibilityLabel="Envoyer le vocal">
        <Ionicons name="send" size={19} color="#FFF" /></Pressable>
    </View> : <View style={styles.composer}>
      <Pressable onPress={() => void startRecording()} disabled={sendingVoice || sending} style={styles.mic} accessibilityLabel="Enregistrer un message vocal">
        {sendingVoice ? <ActivityIndicator size="small" color={theme.colors.cyan} /> : <Ionicons name="mic-outline" size={21} color={theme.colors.cyan} />}
      </Pressable>
      <TextInput style={styles.input} accessibilityLabel="Message" placeholder={sendingVoice ? "Envoi du vocal…" : "Ton message…"} placeholderTextColor={theme.colors.textMuted}
        value={draft} onChangeText={setDraft} onFocus={() => requestAnimationFrame(measureKeyboardOverlap)}
        multiline maxLength={4000} editable={!sendingVoice} />
      <Pressable onPress={() => void send()} disabled={!draft.trim() || sending || sendingVoice}
        accessibilityLabel="Envoyer le message" style={[styles.send, { backgroundColor: accent }, (!draft.trim() || sending || sendingVoice) && styles.disabled]}>
        <Ionicons name="send" size={19} color="#FFFFFF" />
      </Pressable>
    </View>}
    </KeyboardAvoidingView>
    </SafeAreaView>
  </View>;
}

function VoiceMessagePlayer({ payload, mine }: { payload: VoiceMessagePayload; mine: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const player = useAudioPlayer(url, { updateInterval: 250 });
  const status = useAudioPlayerStatus(player);
  useEffect(() => {
    let active = true;
    void supabase.storage.from(VOICE_MESSAGE_BUCKET).createSignedUrl(payload.path, 3600).then(({ data, error }) => {
      if (!active) return;
      if (error || !data?.signedUrl) setFailed(true); else setUrl(data.signedUrl);
    });
    return () => { active = false; };
  }, [payload.path]);
  const progress = status.duration ? Math.min(1, status.currentTime / status.duration) : 0;
  return <Pressable disabled={!url || failed} onPress={() => {
    if (status.playing) player.pause(); else { if (status.didJustFinish) void player.seekTo(0); player.play(); }
  }} style={styles.voiceMessage} accessibilityLabel={status.playing ? "Mettre le vocal en pause" : "Lire le message vocal"}>
    <View style={[styles.voicePlay, mine && styles.voicePlayMine]}><Ionicons name={status.playing ? "pause" : "play"} size={16} color="#FFF" /></View>
    <View style={styles.voiceWave}>{Array.from({ length: 15 }, (_, index) => <View key={index}
      style={[styles.voiceWaveBar, index / 15 <= progress && styles.voiceWaveProgress,
        { height: 6 + ((index * 11) % 16) }]} />)}</View>
    <Text style={styles.voiceDuration}>{failed ? "Erreur" : formatVoiceDuration(status.duration || payload.duration)}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.colors.background },
  header: { height: 72, flexDirection: "row", alignItems: "center", gap: 11, paddingHorizontal: 14, borderBottomWidth: 1, borderBottomColor: theme.colors.border, backgroundColor: theme.colors.surface },
  back: { padding: 8 },
  headerAction: { width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(214,131,255,0.10)" },
  identity: { flex: 1 },
  name: { fontWeight: "700", fontSize: 16, color: theme.colors.text },
  handle: { fontSize: 11, color: theme.colors.textSoft },
  loading: { flex: 1 },
  thread: { flexGrow: 1, justifyContent: "flex-end", padding: 14, gap: 8 },
  threadCompact: { gap: 4, paddingVertical: 8 },
  empty: { textAlign: "center", color: theme.colors.textSoft, marginBottom: 18 },
  group: { flexDirection: "row", alignItems: "flex-end", gap: 7 },
  thumb: { width: 30, paddingBottom: 21 },
  divider: { flexDirection: "row", alignItems: "center", gap: 13, marginVertical: 17 },
  day: { color: "#B7ADC6", fontSize: 11, fontWeight: "700" },
  line: { height: 1, flex: 1, backgroundColor: "#2B2535" },
  intro: { alignItems: "center", gap: 12, marginBottom: 35 },
  bubble: { borderRadius: 19, paddingHorizontal: 15, paddingVertical: 11 },
  mine: { borderBottomRightRadius: 5 },
  theirs: { borderBottomLeftRadius: 5 },
  body: { color: theme.colors.text, fontSize: 15, lineHeight: 21 },
  bodyLarge: { fontSize: 17, lineHeight: 25 },
  time: { color: "#B8AFC7", fontSize: 10, marginHorizontal: 4, marginTop: 4, marginBottom: 5 },
  errorBox: { padding: 8 },
  error: { color: theme.colors.danger, textAlign: "center" },
  composer: { flexDirection: "row", alignItems: "flex-end", gap: 8, paddingHorizontal: 12, paddingTop: 11, paddingBottom: 11, backgroundColor: theme.colors.surface, borderTopWidth: 1, borderTopColor: theme.colors.border },
  mic: { width: 42, height: 42, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(214,131,255,0.09)" },
  input: { flex: 1, minHeight: 42, maxHeight: 125, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18, backgroundColor: "#231E2E", color: theme.colors.text, fontSize: 15 },
  send: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: theme.colors.primary },
  disabled: { opacity: 0.5 },
  recordingBar: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingTop: 11, paddingBottom: 11,
    borderTopWidth: 1, borderTopColor: "rgba(227,59,255,0.34)", backgroundColor: theme.colors.surface },
  recordAction: { width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: theme.colors.surfaceHover },
  stopAction: { backgroundColor: theme.colors.magenta },
  recordDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.colors.magenta },
  recordTime: { color: theme.colors.text, fontWeight: "900", fontVariant: ["tabular-nums"] },
  wave: { flex: 1, height: 30, flexDirection: "row", alignItems: "center", gap: 3 },
  waveBar: { flex: 1, maxWidth: 4, borderRadius: 3, backgroundColor: theme.colors.magenta },
  voiceMessage: { minWidth: 190, flexDirection: "row", alignItems: "center", gap: 8 },
  voicePlay: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: theme.colors.primary },
  voicePlayMine: { backgroundColor: "rgba(4,10,28,0.36)" },
  voiceWave: { flex: 1, flexDirection: "row", alignItems: "center", gap: 2, height: 26 },
  voiceWaveBar: { width: 3, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.35)" },
  voiceWaveProgress: { backgroundColor: theme.colors.cyan },
  voiceDuration: { color: "#E7ECFF", fontSize: 10, fontWeight: "700", minWidth: 30 },
});
