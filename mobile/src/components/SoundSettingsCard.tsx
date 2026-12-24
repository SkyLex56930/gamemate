import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import {
  useMobilePreferences,
  useAccentPalette,
} from "../lib/mobilePreferences";
import {
  preview,
  stopPreview,
  type Sound,
  type SoundSettings,
} from "../lib/sounds";
import { theme } from "../theme/theme";

const rings = [
  ["ring", "Prisme", "Clair et rythmé", "#ef9cff"],
  ["aurora", "Aurore", "Doux et aérien", "#70e5da"],
  ["classic", "Classique", "Cloche d’origine", "#b7c3ff"],
] as const;
const samples = [
  ["outgoing", "Appel en ligne"],
  ["offline", "Appel hors ligne"],
  ["notice", "Notification"],
  ["nav", "Navigation"],
  ["send", "Message envoyé"],
  ["start", "Début du vocal"],
  ["stop", "Fin du vocal"],
  ["success", "Vocal envoyé"],
] as const;
const levels = [
  ["calls", "Appels"],
  ["notifications", "Notifications"],
  ["messages", "Envois et vocaux"],
  ["navigation", "Navigation"],
] as const;

export function SoundSettingsCard() {
  const {
    preferences: { sounds },
    updatePreferences,
  } = useMobilePreferences();
  const accent = useAccentPalette();
  const [playing, setPlaying] = useState<Sound | null>(null);
  const [message, setMessage] = useState("");
  const [expanded, setExpanded] = useState(false);
  useFocusEffect(useCallback(() => () => stopPreview(), []));
  function change(patch: Partial<SoundSettings>) {
    stopPreview();
    setMessage("");
    updatePreferences({ sounds: { ...sounds, ...patch } });
  }
  function play(id: Sound) {
    setMessage("");
    if (playing === id) {
      stopPreview();
      return;
    }
    stopPreview();
    setPlaying(id);
    preview(id, (problem) => {
      setPlaying(null);
      setMessage(problem ?? "");
    });
  }
  function listen(id: Sound, name: string, color: string) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={(playing === id ? "Arrêter " : "Écouter ") + name}
        onPress={() => play(id)}
        style={s.icon}
      >
        <Ionicons
          name={playing === id ? "stop-circle" : "play-circle-outline"}
          size={27}
          color={color}
        />
      </Pressable>
    );
  }
  return (
    <View style={s.card}>
      <View style={s.row}>
        <Text style={[s.title, s.flex]}>Identité sonore</Text>
        <Switch
          accessibilityLabel="Sons de l’application"
          value={sounds.enabled}
          onValueChange={(enabled) => change({ enabled })}
          trackColor={{ true: accent.primary, false: theme.colors.border }}
          thumbColor="#fff"
        />
      </View>
      <Text style={s.small}>
        Ces réglages s’appliquent quand HUSHBACK est ouvert. En arrière-plan,
        ton téléphone gère les alertes.
      </Text>
      {sounds.enabled && (
        <>
          <Text style={s.section}>Sonnerie d’appel</Text>
          {rings.map(([id, name, desc, color]) => {
            const selected = sounds.ringtone === id;
            return (
              <View
                key={id}
                style={[
                  s.ring,
                  selected && {
                    borderColor: color,
                    backgroundColor: color + "14",
                  },
                ]}
              >
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  style={[s.row, s.flex]}
                  onPress={() => change({ ringtone: id })}
                >
                  <Ionicons
                    name={selected ? "radio-button-on" : "radio-button-off"}
                    size={19}
                    color={selected ? color : theme.colors.textMuted}
                  />
                  <View style={s.flex}>
                    <Text style={s.label}>{name}</Text>
                    <Text style={s.small}>{desc}</Text>
                  </View>
                </Pressable>
                {listen(id, name, color)}
              </View>
            );
          })}
          <Text style={s.section}>Effets sonores</Text>
          <View style={s.row}>
            {(["prism", "classic"] as const).map((id) => {
              const selected = sounds.effects === id;
              return (
                <Pressable
                  key={id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  onPress={() => change({ effects: id })}
                  style={[
                    s.chip,
                    s.flex,
                    selected && {
                      borderColor: accent.light,
                      backgroundColor: accent.primary + "35",
                    },
                  ]}
                >
                  <Text style={s.label}>
                    {id === "classic" ? "Classique" : "Prisme"}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Pressable
            style={s.row}
            accessibilityRole="button"
            accessibilityState={{ expanded }}
            onPress={() => {
              stopPreview();
              setExpanded(!expanded);
              setMessage("");
            }}
          >
            <Text style={[s.label, s.flex, { color: accent.light }]}>
              {expanded ? "Masquer les effets" : "Écouter les 8 effets"}
            </Text>
            <Ionicons
              name={expanded ? "chevron-up" : "chevron-down"}
              color={accent.light}
              size={19}
            />
          </Pressable>
          {expanded && (
            <View style={s.effects}>
              {samples.map(([id, name]) => (
                <Pressable
                  key={id}
                  accessibilityRole="button"
                  accessibilityLabel={
                    (playing === id ? "Arrêter " : "Écouter ") + name
                  }
                  onPress={() => play(id)}
                  style={s.cue}
                >
                  <Ionicons
                    name={
                      playing === id ? "stop-circle" : "play-circle-outline"
                    }
                    size={20}
                    color={accent.light}
                  />
                  <Text style={[s.small, s.flex]}>{name}</Text>
                </Pressable>
              ))}
            </View>
          )}
          {!!message && (
            <Text
              accessibilityLiveRegion="polite"
              style={{ color: theme.colors.warning }}
            >
              {message}
            </Text>
          )}
          <Text style={s.section}>Volumes</Text>
          {levels.map(([key, name]) => (
            <View key={key} style={s.row}>
              <Text style={[s.label, s.flex]}>{name}</Text>
              {([-10, 10] as const).map((delta) => (
                <View key={delta} style={s.row}>
                  {delta > 0 && <Text style={s.percent}>{sounds[key]} %</Text>}
                  <Pressable
                    style={s.icon}
                    accessibilityRole="button"
                    accessibilityLabel={
                      (delta > 0 ? "Augmenter " : "Baisser ") + name
                    }
                    disabled={
                      delta < 0 ? sounds[key] === 0 : sounds[key] === 100
                    }
                    onPress={() =>
                      change({
                        [key]: Math.min(100, Math.max(0, sounds[key] + delta)),
                      })
                    }
                  >
                    <Ionicons
                      name={
                        delta < 0
                          ? "remove-circle-outline"
                          : "add-circle-outline"
                      }
                      size={23}
                      color={accent.light}
                    />
                  </Pressable>
                </View>
              ))}
            </View>
          ))}
        </>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  card: {
    backgroundColor: theme.colors.surface,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
    gap: 9,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44 },
  flex: { flex: 1, minWidth: 0 },
  title: { fontSize: 18, fontWeight: "800", color: theme.colors.text },
  label: { fontSize: 14, fontWeight: "700", color: theme.colors.text },
  small: { fontSize: 12, lineHeight: 17, color: theme.colors.textSoft },
  section: {
    fontSize: 15,
    fontWeight: "800",
    color: theme.colors.text,
    marginTop: 8,
  },
  ring: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 13,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.background,
    paddingLeft: 12,
    paddingRight: 4,
    paddingVertical: 8,
    gap: 6,
  },
  icon: {
    height: 44,
    width: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  chip: {
    minHeight: 44,
    borderRadius: 12,
    borderColor: theme.colors.border,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  effects: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  cue: {
    flexDirection: "row",
    alignItems: "center",
    padding: 8,
    gap: 6,
    borderRadius: 10,
    backgroundColor: theme.colors.surfaceSoft,
    minHeight: 46,
    flexBasis: "47%",
    flexGrow: 1,
  },
  percent: {
    minWidth: 44,
    fontWeight: "700",
    fontSize: 12,
    fontVariant: ["tabular-nums"],
    textAlign: "center",
    color: theme.colors.text,
  },
});
