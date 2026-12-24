import { SoundSettingsCard } from "../components/SoundSettingsCard";
import { Sections } from "../components/HubControls";
import { useCallback, useState } from "react";
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { accentPalettes, useMobilePreferences, type Accent, type SessionReminderMinutes } from "../lib/mobilePreferences";
import { supabase } from "../lib/supabase";
import { theme } from "../theme/theme";
import { signOutPhone, type PushStatus } from "../lib/mobilePush";

type Privacy = {
  show_bio: boolean;
  show_region: boolean;
  show_language: boolean;
  show_games: boolean;
  show_gaming_dna: boolean;
  show_looking_for: boolean;
  show_availability: boolean;
  show_last_seen: boolean;
  allow_friend_requests: boolean;
  allow_squad_invites: boolean;
  allow_direct_calls: boolean;
};

const privacyDefaults: Privacy = {
  show_bio: true, show_region: true, show_language: true, show_games: true,
  show_gaming_dna: true, show_looking_for: true, show_availability: true,
  show_last_seen: true, allow_friend_requests: true, allow_squad_invites: true,
  allow_direct_calls: true,
};

const pushStatusText: Record<PushStatus, string> = {
  checking: "Activation des alertes en cours…",
  ready: "Alertes activées sur ce téléphone.",
  "expo-go": "Installe HUSHBACK sur ton téléphone pour recevoir les alertes hors de l’application.",
  simulator: "Les alertes nécessitent un vrai téléphone.",
  "missing-project": "Le projet Expo doit être lié avant d’activer les alertes.",
  denied: "Les notifications sont désactivées dans les réglages du téléphone.",
  error: "Impossible d’activer les alertes. Vérifie la connexion et la version installée.",
};

export function AppSettingsScreen({ onBack, pushStatus, retryPush }: {
  onBack: () => void; pushStatus: PushStatus; retryPush: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { preferences, updatePreferences } = useMobilePreferences();
  const accent = accentPalettes[preferences.accent].primary;
  const [panel,setPanel]=useState(0);
  const [privacy, setPrivacy] = useState<Privacy>(privacyDefaults);
  const [privacyLoaded, setPrivacyLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");

  const [leaving, setLeaving] = useState(false);
  function confirmLogout() {
    Alert.alert("Se déconnecter ?", "Tes autres appareils resteront connectés.", [
      { text: "Annuler", style: "cancel" },
      { text: "Se déconnecter", style: "destructive", onPress: async () => {
        setLeaving(true);
        try {
          await signOutPhone();
        } catch {
          setLeaving(false);
          retryPush();
          Alert.alert("Déconnexion impossible", "Vérifie ta connexion Internet et réessaie.");
        }
      } },
    ]);
  }

  const loadPrivacy = useCallback(async () => {
    setPrivacyLoaded(false);
    try {
      const { data, error } = await supabase.rpc("get_my_profile_privacy");
      if (error) throw error;
      if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Confidentialité manquante");
      const row = data as Partial<Privacy> | null;
      setPrivacy(Object.fromEntries(Object.keys(privacyDefaults).map((key) => [
        key, typeof row?.[key as keyof Privacy] === "boolean"
          ? row[key as keyof Privacy] : privacyDefaults[key as keyof Privacy],
      ])) as Privacy);
      setNotice("");
      setPrivacyLoaded(true);
    } catch (error) {
      console.error("Confidentialité mobile :", error);
      setNotice("Impossible de charger la confidentialité. Réessaie.");
    }
  }, []);

  useFocusEffect(useCallback(() => { void loadPrivacy(); }, [loadPrivacy]));

  async function savePrivacy() {
    if (!privacyLoaded || saving) return;
    setSaving(true);
    setNotice("");
    try {
      const { error } = await supabase.rpc("update_my_profile_privacy_v16", {
        p_show_bio: privacy.show_bio,
        p_show_region: privacy.show_region,
        p_show_language: privacy.show_language,
        p_show_games: privacy.show_games,
        p_show_gaming_dna: privacy.show_gaming_dna,
        p_show_looking_for: privacy.show_looking_for,
        p_show_availability: privacy.show_availability,
        p_show_last_seen: privacy.show_last_seen,
        p_allow_friend_requests: privacy.allow_friend_requests,
        p_allow_squad_invites: privacy.allow_squad_invites,
        p_allow_direct_calls: privacy.allow_direct_calls,
      });
      if (error) throw error;
      setNotice("Confidentialité enregistrée pour ton compte.");
    } catch (error) {
      console.error("Enregistrement confidentialité mobile :", error);
      setNotice("Enregistrement impossible. Réessaie.");
    } finally {
      setSaving(false);
    }
  }

  const privacyToggle = (key: keyof Privacy, title: string, hint: string) =>
    <SettingSwitch key={key} title={title} hint={hint} value={privacy[key]}
      disabled={!privacyLoaded || saving} accent={accent}
      onChange={(value) => setPrivacy((current) => ({ ...current, [key]: value }))} />;

  return <ScrollView style={styles.root} contentContainerStyle={[styles.page, { paddingBottom: insets.bottom + 110 }]}>
    <View style={styles.header}>
      <Pressable onPress={onBack} style={styles.back} accessibilityRole="button" accessibilityLabel="Retour au profil">
        <Ionicons name="arrow-back" size={22} color={theme.colors.text} />
      </Pressable>
      <View style={styles.headerCopy}>
        <Text style={[styles.kicker, { color: accent }]}>HUSHBACK MOBILE</Text>
        <Text style={styles.title}>Paramètres</Text>
      </View>
    </View>

    <Sections labels={["Interface","Alertes","Vie privée"]} index={panel} select={setPanel}/>
    {panel===0 && <>
    <View style={styles.card}>
      <Text style={styles.section}>Couleur d’accent</Text>
      <View style={styles.palettes}>
        {(Object.keys(accentPalettes) as Accent[]).map((key) => <Pressable key={key}
          accessibilityRole="radio" accessibilityState={{ checked: preferences.accent === key }}
          onPress={() => updatePreferences({ accent: key })}
          style={[styles.palette, preferences.accent === key && { borderColor: accentPalettes[key].primary }]}>
          <View style={[styles.swatch, { backgroundColor: accentPalettes[key].primary }]} />
          <Text style={styles.paletteName}>{accentPalettes[key].label}</Text>
          {preferences.accent === key && <Ionicons name="checkmark-circle" size={18} color={accent} />}
        </Pressable>)}
      </View>
    </View>

    <View style={styles.card}>
      <Text style={styles.section}>Aperçu de la discussion</Text>
      <View style={{gap:preferences.density==="compact"?4:12,padding:14,borderRadius:15,backgroundColor:theme.colors.background}}>
        <Text style={{alignSelf:"flex-start",fontSize:preferences.messageSize==="large"?17:14,color:"white",backgroundColor:theme.colors.surfaceSoft,padding:11,borderRadius:13}}>On se retrouve en vocal ?</Text>
        <Text style={{alignSelf:"flex-end",fontSize:preferences.messageSize==="large"?17:14,color:"white",backgroundColor:accent,padding:11,borderRadius:13}}>J’arrive !</Text>
      </View>
      <Text style={styles.optionTitle}>Taille des messages</Text>
      <View style={styles.choices}>
        <Choice label="Normale" selected={preferences.messageSize === "normal"} accent={accent}
          onPress={() => updatePreferences({ messageSize: "normal" })} />
        <Choice label="Grande" selected={preferences.messageSize === "large"} accent={accent}
          onPress={() => updatePreferences({ messageSize: "large" })} />
      </View>
      <Text style={styles.optionTitle}>Espacement des messages</Text>
      <View style={styles.choices}>
        <Choice label="Confort" selected={preferences.density === "comfortable"} accent={accent}
          onPress={() => updatePreferences({ density: "comfortable" })} />
        <Choice label="Compact" selected={preferences.density === "compact"} accent={accent}
          onPress={() => updatePreferences({ density: "compact" })} />
      </View>
    </View>

    </>}
    {panel===1 && <SoundSettingsCard />}
    {panel===1 && <View style={styles.card}>
      <Text style={styles.section}>Notifications</Text>
      <SettingSwitch title="Compteur de messages" hint="Affiche les messages non lus dans la navigation."
        value={preferences.messageBadges} accent={accent}
        onChange={(messageBadges) => updatePreferences({ messageBadges })} />
      <View style={styles.divider} />
      <Text style={styles.optionTitle}>Alertes du téléphone</Text>
      <Text style={styles.hint}>{pushStatusText[pushStatus]}</Text>
      {pushStatus === "denied" && <Pressable onPress={() => void Linking.openSettings()}>
        <Text style={[styles.retryText, { color: accent }]}>Ouvrir les réglages du téléphone</Text>
      </Pressable>}
      {pushStatus === "error" && <Pressable onPress={retryPush}>
        <Text style={[styles.retryText, { color: accent }]}>Réessayer l’activation</Text>
      </Pressable>}
      <SettingSwitch title="Nouveaux messages" hint="Une alerte quand un joueur t’écrit."
        value={preferences.pushMessages} accent={accent}
        onChange={(pushMessages) => updatePreferences({ pushMessages })} />
      <SettingSwitch title="Demandes d’amis" hint="Une alerte pour une nouvelle demande."
        value={preferences.pushFriends} accent={accent}
        onChange={(pushFriends) => updatePreferences({ pushFriends })} />
      <SettingSwitch title="Invitations d’équipe" hint="Une alerte pour rejoindre une équipe."
        value={preferences.pushInvitations} accent={accent}
        onChange={(pushInvitations) => updatePreferences({ pushInvitations })} />
      <Text style={styles.optionTitle}>Rappels de parties</Text>
      <Text style={styles.hint}>Un rappel local pour les sessions où tu es présent ou peut-être.</Text>
      <View style={styles.choices}>
        {([0, 15, 30, 60] as SessionReminderMinutes[]).map((minutes) =>
          <Choice key={minutes} label={minutes === 0 ? "Non" : `${minutes} min`}
            selected={preferences.sessionReminderMinutes === minutes} accent={accent}
            onPress={() => updatePreferences({ sessionReminderMinutes: minutes })} />)}
      </View>
      <SettingSwitch title="Aperçu du message" hint="Affiche le texte sur l’écran verrouillé. Désactivé par défaut."
        value={preferences.showMessagePreview} accent={accent}
        onChange={(showMessagePreview) => updatePreferences({ showMessagePreview })} />
    </View>}

    {panel===2 && <View style={styles.card}>
      <Text style={styles.section}>Confidentialité</Text>
      <Text style={styles.hint}>Ces choix s’appliquent à ton compte HUSHBACK.</Text>
      {!privacyLoaded && !notice ? <ActivityIndicator color={accent} /> : null}
      {privacyToggle("show_bio", "Présentation", "Afficher ta bio sur ton profil.")}
      {privacyToggle("show_region", "Région", "Afficher ta région.")}
      {privacyToggle("show_language", "Langue", "Afficher ta langue.")}
      {privacyToggle("show_games", "Jeux", "Afficher tes jeux.")}
      {privacyToggle("show_gaming_dna", "Style de jeu", "Afficher tes traits de joueur.")}
      {privacyToggle("show_looking_for", "Recherche", "Afficher tes objectifs de jeu.")}
      {privacyToggle("show_availability", "Disponibilités", "Afficher tes créneaux.")}
      {privacyToggle("allow_direct_calls", "Appels directs", "Autoriser les appels directs.")}
      {privacyToggle("show_last_seen", "Dernière connexion", "Permet aux autres de voir ta dernière activité.")}
      {privacyToggle("allow_friend_requests", "Ajout depuis mon profil", "Affiche le bouton de demande d’ami sur ton profil public.")}
      {privacyToggle("allow_squad_invites", "Invitations d’équipe", "Autorise les invitations aux groupes.")}
      {!!notice && <Text style={styles.notice}>{notice}</Text>}
      {!privacyLoaded && !!notice ? <Pressable onPress={() => void loadPrivacy()} style={styles.retry}>
        <Text style={[styles.retryText, { color: accent }]}>Réessayer</Text>
      </Pressable> : null}
      <Pressable onPress={() => void savePrivacy()} disabled={!privacyLoaded || saving}
        style={[styles.save, { backgroundColor: accent }, (!privacyLoaded || saving) && styles.disabled]}>
        <Text style={styles.saveText}>{saving ? "Enregistrement…" : "Enregistrer la confidentialité"}</Text>
      </Pressable>
    </View>}
    <Pressable onPress={confirmLogout} accessibilityRole="button" disabled={leaving}
      style={[styles.save, { backgroundColor: "#431A32", minHeight: 50, marginVertical: 18 }]}>
      <Text style={styles.saveText}>{leaving ? "Déconnexion…" : "Se déconnecter de ce téléphone"}</Text>
    </Pressable>
  </ScrollView>;
}

function Choice({ label, selected, accent, onPress }: {
  label: string; selected: boolean; accent: string; onPress: () => void;
}) {
  return <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: selected }}
    style={[styles.choice, selected && { borderColor: accent }]}>
    <Text style={styles.choiceText}>{label}</Text>
    {selected && <Ionicons name="checkmark" size={16} color={accent} />}
  </Pressable>;
}

function SettingSwitch({ title, hint, value, accent, onChange, disabled = false }: {
  title: string; hint: string; value: boolean; accent: string;
  onChange: (value: boolean) => void; disabled?: boolean;
}) {
  return <View style={styles.switchRow}>
    <View style={styles.switchCopy}><Text style={styles.optionTitle}>{title}</Text><Text style={styles.hint}>{hint}</Text></View>
    <Switch value={value} onValueChange={onChange} disabled={disabled} trackColor={{ true: accent, false: theme.colors.border }}
      thumbColor="#FFFFFF" accessibilityLabel={title} />
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.colors.background },
  page: { paddingHorizontal: 18, paddingTop: 18, gap: 14 },
  header: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 5 },
  headerCopy: { flex: 1 },
  back: { width: 42, height: 42, borderRadius: 13, backgroundColor: theme.colors.surface, alignItems: "center", justifyContent: "center" },
  kicker: { fontSize: 10, fontWeight: "800", letterSpacing: 1.1 },
  title: { color: theme.colors.text, fontSize: 24, textTransform: "uppercase", fontFamily: "Anton", transform: [{ skewX: "-5deg" }] },
  card: { padding: 17, borderRadius: 18, backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border, gap: 11 },
  divider: { height: 1, backgroundColor: theme.colors.border, marginVertical: 3 },
  section: { color: theme.colors.text, fontSize: 17, fontWeight: "800" },
  hint: { color: theme.colors.textSoft, fontSize: 12, lineHeight: 17 },
  palettes: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
  palette: { width: "48%", minHeight: 62, flexGrow: 1, flexDirection: "row", alignItems: "center", gap: 8,
    borderWidth: 1, borderColor: theme.colors.border, borderRadius: 12, paddingHorizontal: 9, backgroundColor: theme.colors.surfaceSoft },
  swatch: { width: 18, height: 32, borderRadius: 6 },
  paletteName: { flex: 1, color: theme.colors.text, fontSize: 11, fontWeight: "700" },
  optionTitle: { color: theme.colors.text, fontSize: 13, fontWeight: "700" },
  choices: { flexDirection: "row", gap: 9 },
  choice: { flex: 1, minHeight: 42, flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    backgroundColor: theme.colors.surfaceSoft, borderRadius: 11, borderWidth: 1, borderColor: theme.colors.border, paddingHorizontal: 11 },
  choiceText: { color: theme.colors.text, fontSize: 12, fontWeight: "700" },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 3 },
  switchCopy: { flex: 1, gap: 3 },
  notice: { color: theme.colors.textSoft, fontSize: 12 },
  retry: { alignSelf: "flex-start", paddingVertical: 5 },
  retryText: { fontWeight: "800" },
  save: { alignItems: "center", borderRadius: 12, padding: 13 },
  saveText: { color: "#FFFFFF", fontWeight: "800" },
  disabled: { opacity: 0.5 },
});
