import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator, ImageBackground, Keyboard, KeyboardAvoidingView, Platform, Pressable,
  ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BrandLogo } from "../components/BrandLogo";
import { useAndroidKeyboardOverlap } from "../lib/useAndroidKeyboardOverlap";
import { useAccountAccess } from "../lib/useAccountAccess";
import type { Fields } from "../lib/accountAccess";
import { theme } from "../theme/theme";

type Field = keyof Fields;
const labels = { username: "Pseudo", email: "Adresse e-mail", password: "Mot de passe", confirmation: "Confirme ton mot de passe" };
const icons = { username: "person-outline", email: "mail-outline", password: "lock-closed-outline", confirmation: "shield-checkmark-outline" } as const;

export function LoginScreen() {
  const access = useAccountAccess();
  const { mode, fields, busy, error, visible, invalid, seconds } = access;
  const signup = mode === "signup";
  const verify = mode === "verify";
  const { top } = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { root, keyboardVisible, keyboardInset, measureKeyboardOverlap } = useAndroidKeyboardOverlap();
  const scroll = useRef<ScrollView>(null);
  const inputs = useRef<Partial<Record<Field, TextInput | null>>>({});
  const bounds = useRef<View>(null);
  const scrollY = useRef(0);
  const [focus, setFocus] = useState<Field | null>(null);
  const compact = keyboardVisible || height < 590;
  const order: Field[] = signup ? ["username", "email", "password", "confirmation"] : ["email", "password"];

  const reveal = useCallback(() => {
    if (!focus || !keyboardVisible) return;
    const field = inputs.current[focus];
    const viewport = scroll.current;
    if (!field || !viewport) return;
    requestAnimationFrame(() => {
      bounds.current?.measureInWindow((_x, y, _w, h) => {
        field.measureInWindow((_left, fieldTop, _width, fieldHeight) => {
          if (!field.isFocused() || !h) return;
          const extra = fieldTop + fieldHeight + 20 - y - h;
          const clipped = fieldTop - 34 - y;
          if (extra > 0 || clipped < 0) {
            viewport.scrollTo({ y: Math.max(0, scrollY.current + (extra > 0 ? extra : clipped)), animated: true });
          }
        });
      });
    });
  }, [focus, keyboardVisible]);

  useEffect(() => { reveal(); }, [keyboardInset, reveal]);
  useEffect(() => {
    Keyboard.dismiss();
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [mode]);

  async function submit() {
    Keyboard.dismiss();
    await access.submit();
    // Keep any validation message next to the button in view.
    requestAnimationFrame(() => scroll.current?.scrollToEnd({ animated: false }));
  }

  return <View style={styles.root} ref={root} onLayout={measureKeyboardOverlap}>
    <KeyboardAvoidingView style={[styles.root, { paddingBottom: keyboardInset }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={Platform.OS === "ios" ? top : 0}>
      <View ref={bounds} collapsable={false} style={{ flex: 1 }}>
      <ScrollView ref={scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
        onLayout={reveal} onContentSizeChange={reveal} onScroll={event => { scrollY.current = event.nativeEvent.contentOffset.y; }}
        scrollEventThrottle={16} showsVerticalScrollIndicator={false}>
        <View style={styles.page}>
          {!compact && <ImageBackground source={require("../../assets/hushback/squad.png")}
            style={[styles.hero, { height: Math.max(130, Math.min(signup ? 188 : 258, height * (signup ? 0.21 : 0.31))) }]}>
            <LinearGradient colors={["rgba(9,7,16,0)", "rgba(9,7,16,0.12)", "#090710"]} style={styles.art}>
              <BrandLogo style={styles.logo} />
            </LinearGradient>
          </ImageBackground>}
          <View style={[styles.form, compact && styles.compact]}>
            {verify ? <>
              <View style={styles.mail}><Ionicons name="mail-open-outline" color={theme.colors.cyan} size={29} /></View>
              <Text style={styles.title} accessibilityRole="header">Vérifie tes e-mails</Text>
              <Text style={styles.info}>Ouvre le lien de confirmation envoyé à <Text style={styles.address}>{fields.email}</Text>, puis reviens ici pour te connecter.</Text>
              <Text style={styles.hint}>Pense à vérifier tes courriers indésirables. Si ton compte est déjà actif, connecte-toi directement.</Text>
              {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
              {access.resent && !error && <Text accessibilityLiveRegion="polite" style={styles.notice}>Demande de renvoi effectuée.</Text>}
              <Pressable accessibilityRole="button" disabled={busy} onPress={() => access.select("login")} style={styles.submit}>
                <LinearGradient colors={["#8624DC", "#B42EF2"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.fill}>
                  <Text style={styles.buttonLabel}>Retour à la connexion</Text><Ionicons name="arrow-forward" size={18} color="white" />
                </LinearGradient>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={busy || seconds > 0} onPress={() => void submit()} style={styles.link}>
                {busy ? <ActivityIndicator color={theme.colors.cyan} /> :
                  <Text style={[styles.linkText, seconds > 0 && styles.dim]}>{seconds > 0 ? `Renvoyer le lien dans ${seconds} s` : "Renvoyer le lien"}</Text>}
              </Pressable>
              <Pressable accessibilityRole="button" disabled={busy} onPress={() => access.select("signup")} style={styles.link}>
                <Text style={styles.hint}>Modifier l’adresse e-mail</Text>
              </Pressable>
            </> : <>
              {!compact && <>
                <Text style={styles.title} accessibilityRole="header">{signup ? "Crée ton " : "Bon "}<Text style={styles.accent}>{signup ? "compte." : "retour."}</Text></Text>
                <Text style={styles.info}>{signup ? "Après la connexion, choisis tes jeux et ton style de jeu, ou complète ton profil plus tard." : "Retrouve tes mates, tes messages et ta squad."}</Text>
              </>}
              <View style={[styles.tabs, compact && { marginTop: 0 }]} accessibilityRole="tablist">
                {(["login", "signup"] as const).map(item =>
                  <Pressable key={item} accessibilityRole="tab" accessibilityState={{ selected: item === mode }}
                    disabled={busy} style={[styles.tab, mode === item && styles.selected]} onPress={() => access.select(item)}>
                    <Text style={[styles.tabText, mode === item && styles.white]}>{item === "login" ? "Connexion" : "Inscription"}</Text>
                  </Pressable>)}
              </View>
              {order.map((field, index) => {
                const secret = field === "password" || field === "confirmation";
                const last = index === order.length - 1;
                const placeholder = field === "username" ? "Ton pseudo" : field === "email" ? "toi@exemple.com" :
                  field === "confirmation" ? "Encore une fois" : signup ? "8 caractères minimum" : "Ton mot de passe";
                return <View key={field} style={[styles.field, compact && { marginTop: 10 }]}>
                  <Text style={styles.label}>{labels[field]}</Text>
                  <View style={[styles.control, focus === field && styles.focus, invalid === field && styles.invalid]}>
                    <Ionicons name={icons[field]} size={18} color={focus === field ? theme.colors.primarySoft : theme.colors.textMuted} />
                    <TextInput ref={node => { inputs.current[field] = node; }} accessibilityLabel={labels[field]}
                      style={styles.input} placeholder={placeholder} placeholderTextColor={theme.colors.textMuted}
                      value={fields[field]} onChangeText={value => access.change(field, value)} editable={!busy}
                      onFocus={() => setFocus(field)} onBlur={() => setFocus(current => current === field ? null : current)}
                      maxLength={field === "username" ? 30 : undefined}
                      keyboardType={field === "email" ? "email-address" : "default"} keyboardAppearance="dark"
                      autoComplete={field === "email" ? "email" : field === "username" ? "username" : signup ? "new-password" : "current-password"}
                      secureTextEntry={secret && !visible} autoCapitalize="none" autoCorrect={false} spellCheck={false}
                      returnKeyType={last ? "go" : "next"} submitBehavior={last ? "blurAndSubmit" : "submit"}
                      onSubmitEditing={() => last ? void submit() : inputs.current[order[index + 1]]?.focus()} />
                    {field === "password" && <Pressable disabled={busy} style={styles.eye} accessibilityRole="button"
                      accessibilityLabel={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"} onPress={() => access.setVisible(!visible)}>
                      <Ionicons name={visible ? "eye-off-outline" : "eye-outline"} size={20} color={theme.colors.textSoft} />
                    </Pressable>}
                  </View>
                </View>;
              })}
              {!!error && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
              <Pressable accessibilityRole="button" accessibilityState={{ busy, disabled: busy }} disabled={busy}
                onPress={() => void submit()} style={({ pressed }) => [styles.submit, (pressed || busy) && styles.dim]}>
                <LinearGradient colors={["#8122DB", "#B32AED"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.fill}>
                  {busy ? <ActivityIndicator color="#fff" /> : <><Text style={styles.buttonLabel}>{signup ? "Créer mon compte" : "Se connecter"}</Text>
                    <Ionicons name="arrow-forward" size={19} color="#fff" /></>}
                </LinearGradient>
              </Pressable>
              {!compact && <Pressable accessibilityRole="button" style={styles.link} disabled={busy}
                onPress={() => access.select(signup ? "login" : "signup")}>
                <Text style={styles.hint}>{signup ? "Déjà un compte ? " : "Nouveau sur HUSHBACK ? "}<Text style={styles.linkText}>{signup ? "Se connecter" : "S’inscrire"}</Text></Text>
              </Pressable>}
            </>}
          </View>
        </View>
      </ScrollView>
      </View>
    </KeyboardAvoidingView>
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.colors.background },
  content: { flexGrow: 1, alignItems: "center" },
  page: { width: "100%", maxWidth: 570, paddingBottom: 22 },
  hero: { width: "100%", overflow: "hidden" },
  art: { flex: 1, justifyContent: "flex-end", paddingHorizontal: 19, paddingBottom: 9 },
  logo: { width: 194, height: 66 },
  form: { paddingHorizontal: 23, paddingTop: 6 },
  compact: { paddingTop: 9 },
  title: { fontFamily: "Anton", fontSize: 39, lineHeight: 50, color: "#FBF9FF", textTransform: "uppercase", transform: [{ skewX: "-6deg" }], paddingLeft: 3 },
  accent: { color: "#DC87FF" },
  info: { color: theme.colors.textSoft, fontSize: 14, lineHeight: 20, marginTop: 4 },
  address: { color: "white", fontWeight: "700" },
  tabs: { flexDirection: "row", marginTop: 21, gap: 5, padding: 4, backgroundColor: "#191421", borderRadius: 14, borderWidth: 1, borderColor: "#33283F" },
  tab: { flex: 1, minHeight: 42, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  tabText: { fontWeight: "700", fontSize: 14, color: theme.colors.textMuted },
  selected: { backgroundColor: "#422158", borderColor: "#9046B8", borderWidth: 1 },
  white: { color: "#fff" },
  field: { marginTop: 17, gap: 7 },
  label: { color: theme.colors.text, fontSize: 13, fontWeight: "700" },
  control: { flexDirection: "row", alignItems: "center", backgroundColor: "#17131F", borderWidth: 1, borderColor: "#362C45", borderRadius: 13, paddingLeft: 14, gap: 11 },
  input: { flex: 1, minWidth: 0, minHeight: 49, paddingVertical: 11, paddingRight: 9, color: "#fff", fontSize: 16 },
  eye: { width: 46, minHeight: 46, justifyContent: "center", alignItems: "center" },
  focus: { borderColor: "#C366FF" }, invalid: { borderColor: theme.colors.danger },
  error: { marginTop: 13, color: theme.colors.danger, fontSize: 14, lineHeight: 20 },
  notice: { marginTop: 13, color: theme.colors.success, fontSize: 14 },
  submit: { borderRadius: 14, marginTop: 22, overflow: "hidden" },
  fill: { minHeight: 54, flexDirection: "row", gap: 12, justifyContent: "center", alignItems: "center", paddingHorizontal: 12 },
  buttonLabel: { fontWeight: "800", fontSize: 16, color: "#fff" },
  link: { minHeight: 45, alignItems: "center", justifyContent: "center", marginTop: 8 },
  linkText: { color: theme.colors.cyan, fontWeight: "700", fontSize: 14 },
  hint: { color: theme.colors.textSoft, fontSize: 13, lineHeight: 20, marginTop: 9, textAlign: "center" },
  dim: { opacity: 0.62 },
  mail: { alignItems: "center", justifyContent: "center", width: 56, height: 56, backgroundColor: "#321D49", borderRadius: 18, marginBottom: 18 },
});
