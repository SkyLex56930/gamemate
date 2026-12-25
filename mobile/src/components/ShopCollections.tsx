import { useCallback, useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  AppState,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useIsFocused } from "@react-navigation/native";
import { LinearGradient } from "expo-linear-gradient";
import { theme } from "../theme/theme";
import { collection, type Slot, type Snapshot } from "../lib/shopCatalog";
import { shopRequest, type Action } from "../lib/testShop";
import { Portrait, Scene } from "./CollectionArt";

const colors = ["#c3b9d1", "#ffa265", "#66cfff", "#60f4cc", "#ca91ff"];
const slots = ["duo", "frame", "banner"] as const;

function ShopButton({
  label,
  press,
  disabled = false,
  primary = false,
}: {
  label: string;
  press: () => void;
  disabled?: boolean;
  primary?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={press}
      style={({ pressed }) => [
        s.button,
        primary && s.primary,
        (disabled || pressed) && s.dim,
      ]}
    >
      <Text style={s.buttonText}>{label}</Text>
    </Pressable>
  );
}

export function ShopCollections({ userId }: { userId: string }) {
  const [view, setView] = useState<Snapshot | null>(null);
  const [choice, choose] = useState(4);
  const [slot, place] = useState<Slot>("duo");
  const [message, tell] = useState("");
  const [busy, working] = useState(false);
  const [motion, play] = useState(false);
  const [foreground, setForeground] = useState(
    AppState.currentState !== "background",
  );
  const focused = useIsFocused();
  const active = focused && foreground;
  const gate = useRef(false);
  const [classic, compare] = useState(false);
  const [glow] = useState(() => new Animated.Value(0));
  const tier = view?.tier ?? 0;
  const selected = collection[choice];
  const owns = (n: number) => (n === 4 ? !!view?.plus : n <= tier);
  const banner = classic ? 0 : slot === "frame" ? (view?.banner ?? 0) : choice;
  const frame = classic ? 0 : slot === "banner" ? (view?.frame ?? 0) : choice;
  const worn = view?.frame === frame && view?.banner === banner;
  const eclipse = frame === 4 || banner === 4;

  const request = useCallback(
    async (action: Action, target?: number, part?: Slot) => {
      if (gate.current) return;
      gate.current = true;
      working(true);
      tell("");
      try {
        const result = await shopRequest(userId, action, target, part);
        setView(result);
        if (action === "equip") tell("Style enregistré dans la boutique.");
        if (action === "cancel") tell("Ancien essai fermé.");
      } catch (e) {
        tell(
          e instanceof Error ? e.message : "Boutique indisponible. Réessaie.",
        );
      } finally {
        gate.current = false;
        working(false);
      }
    },
    [userId],
  );

  useEffect(() => {
    const state = AppState.addEventListener("change", (s) =>
      setForeground(s === "active"),
    );
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((reduced) => {
        if (mounted) play(!reduced);
      })
      .catch(() => {});
    const preference = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      (reduced) => play(!reduced),
    );
    return () => {
      mounted = false;
      state.remove();
      preference.remove();
    };
  }, []);
  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => void request("refresh"), 80);
    return () => clearTimeout(timer);
  }, [active, request]);
  useEffect(() => {
    if (!active || (!view?.pending && !view?.plus)) return;
    const ms = view.pending
      ? 8000
      : Math.min(180000, Math.max(1000, view.ends * 1000 - Date.now() + 500));
    const timer = setTimeout(() => void request("refresh"), ms);
    return () => clearTimeout(timer);
  }, [active, view, request]);
  useEffect(() => {
    if (!motion || !active || !eclipse) return;
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, {
          toValue: 1,
          duration: 1700,
          useNativeDriver: true,
          isInteraction: false,
        }),
        Animated.timing(glow, {
          toValue: 0,
          duration: 2100,
          useNativeDriver: true,
          isInteraction: false,
        }),
      ]),
    );
    pulse.start();
    return () => {
      pulse.stop();
      glow.setValue(0);
    };
  }, [active, motion, eclipse, glow]);

  return (
    <>
      <View style={s.status}>
        <Ionicons name="eye-outline" size={16} color={theme.colors.success} />
        <Text style={s.statusText}>Aperçu libre</Text>
      </View>
      <View style={s.feature}>
        <View style={s.panorama}>
          <Scene n={banner} />
          {banner === 4 && (
            <Animated.View
              pointerEvents="none"
              style={[StyleSheet.absoluteFill, { opacity: glow }]}
            >
              <LinearGradient
                style={StyleSheet.absoluteFill}
                colors={["#9f47ff03", "#9f47ff70", "#f5e1ff20"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0.7 }}
              />
            </Animated.View>
          )}
        </View>
        {eclipse && (
          <Pressable
            style={s.motion}
            accessibilityRole="button"
            onPress={() => play(!motion)}
          >
            <Text style={s.micro}>{motion ? "Ⅱ  Pause" : "▷  Animer"}</Text>
          </Pressable>
        )}
        <View style={s.identity}>
          <View style={s.portrait}>
            <Portrait
              n={frame}
              name={view?.name || "HB"}
              url={view?.avatar}
              size={112}
            />
            {frame === 4 && (
              <Animated.View
                pointerEvents="none"
                style={[s.halo, { opacity: glow }]}
              />
            )}
          </View>
          <View style={s.flex}>
            <Text style={s.name} numberOfLines={1}>
              {view?.name || "Mon profil"}
            </Text>
            <Text style={s.micro}>
              {classic ? "Comparaison" : worn ? "Enregistré" : "Aperçu"} ·{" "}
              {collection[frame].name}
              {frame === banner ? "" : " / " + collection[banner].name}
            </Text>
          </View>
        </View>
      </View>
      {choice > 0 && (
        <ShopButton
          label={
            classic ? "Revoir " + selected.name : "Voir le style classique"
          }
          press={() => compare(!classic)}
        />
      )}
      <View style={s.selector}>
        {slots.map((part, i) => (
          <Pressable
            key={part}
            accessibilityRole="button"
            accessibilityState={{ selected: part === slot }}
            onPress={() => {
              place(part);
              compare(false);
            }}
            style={[s.segment, slot === part && s.segmentSelected]}
          >
            <Text style={s.buttonText}>{["Duo", "Cadre", "Bannière"][i]}</Text>
          </Pressable>
        ))}
      </View>
      <View style={s.grid}>
        {collection.slice(1).map((offer, i) => {
          const n = i + 1;
          return (
            <Pressable
              key={n}
              accessibilityRole="button"
              accessibilityState={{ selected: !classic && choice === n }}
              style={[
                s.tile,
                {
                  borderColor:
                    !classic && choice === n ? colors[n] : theme.colors.border,
                },
              ]}
              onPress={() => {
                compare(false);
                choose(n);
                tell("");
              }}
            >
              <View style={s.mini}>
                <Scene n={n} compact />
                <Portrait
                  n={n}
                  name={view?.name || "HB"}
                  url={view?.avatar}
                  size={60}
                />
                {!classic && choice === n && (
                  <View style={s.tick}>
                    <Ionicons
                      name="checkmark-circle"
                      size={20}
                      color={colors[n]}
                    />
                  </View>
                )}
              </View>
              <View style={s.details}>
                <Text style={s.title}>{offer.name}</Text>
                <Text style={[s.price, { color: colors[n] }]}>
                  {owns(n)
                    ? "Débloqué"
                    : choice === n && !classic
                      ? "En aperçu"
                      : "Essayer"}
                </Text>
                <Text style={s.micro}>{offer.detail}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
      <View style={s.panel}>
        <Text style={s.title}>
          {classic ? "Style classique" : selected.name}
        </Text>
        <Text style={s.body}>
          {classic
            ? "Compare avec ton avatar sans cadre ni bannière."
            : owns(choice) && view
              ? worn
                ? "Ce style est enregistré dans ta boutique."
                : "Tu peux garder ce style dans la boutique. Ton profil public reste inchangé."
              : "Essaie le cadre, la bannière ou le duo sur ton avatar. Ton profil public reste inchangé."}
        </Text>
        {!classic && owns(choice) && view && (
          <ShopButton
            primary
            label={worn ? "Enregistré" : "Garder ce style"}
            press={() => void request("equip", choice, slot)}
            disabled={busy || worn}
          />
        )}
      </View>
      {(busy || !!message) && (
        <Text accessibilityLiveRegion="polite" style={s.body}>
          {busy ? "Vérification…" : message}
        </Text>
      )}
      {view?.pending && !view.pending.processing && (
        <View style={s.panel}>
          <Text style={s.body}>
            Un ancien essai est en attente. Tu peux le fermer sans perdre tes
            objets.
          </Text>
          <ShopButton
            label="Fermer l’essai"
            press={() => void request("cancel")}
            disabled={busy}
          />
        </View>
      )}
      <ShopButton
        label="Actualiser"
        press={() => void request("refresh")}
        disabled={busy}
      />
      <ShopButton
        label="Réinitialiser l’aperçu"
        press={() => {
          compare(false);
          choose(0);
          tell("");
        }}
      />
      <Text style={s.micro}>
        Retrouve tes objets gratuits dans l’onglet Récompenses.
      </Text>
    </>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  status: { flexDirection: "row", alignItems: "center", gap: 6 },
  statusText: { fontWeight: "800", color: theme.colors.success, fontSize: 13 },
  feature: {
    borderRadius: 18,
    overflow: "hidden",
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  panorama: { aspectRatio: 3.3, overflow: "hidden" },
  identity: {
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 6,
    alignItems: "center",
    paddingVertical: 8,
    minHeight: 70,
  },
  portrait: { marginTop: -54 },
  halo: {
    position: "absolute",
    inset: 15,
    borderRadius: 44,
    borderColor: "#e7c7ff",
    borderWidth: 2,
    shadowColor: "#c086ff",
    shadowRadius: 8,
    shadowOpacity: 1,
    shadowOffset: { width: 0, height: 0 },
  },
  name: { color: "white", fontSize: 18, fontWeight: "800" },
  motion: {
    position: "absolute",
    top: 6,
    right: 6,
    padding: 10,
    backgroundColor: "#10091adb",
    borderRadius: 12,
  },
  selector: {
    flexDirection: "row",
    padding: 4,
    borderRadius: 15,
    backgroundColor: theme.colors.surface,
  },
  segment: {
    flex: 1,
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 2,
    borderRadius: 11,
  },
  segmentSelected: { backgroundColor: "#462e66" },
  grid: {
    flexDirection: "row",
    justifyContent: "space-between",
    rowGap: 10,
    flexWrap: "wrap",
  },
  tile: {
    backgroundColor: theme.colors.surface,
    width: "48.5%",
    borderWidth: 1.5,
    borderRadius: 16,
    overflow: "hidden",
  },
  mini: { minHeight: 68, justifyContent: "center", paddingLeft: 4 },
  tick: {
    position: "absolute",
    right: 5,
    top: 6,
    borderRadius: 14,
    backgroundColor: "#120f1c",
  },
  details: { padding: 11, gap: 3 },
  title: {
    fontFamily: "Anton",
    fontSize: 21,
    color: "white",
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  price: { fontWeight: "800", fontSize: 14 },
  micro: { fontSize: 12, lineHeight: 17, color: theme.colors.textSoft },
  body: { fontSize: 14, lineHeight: 20, color: theme.colors.textSoft },
  button: {
    minHeight: 46,
    padding: 10,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 13,
    backgroundColor: theme.colors.surfaceSoft,
  },
  primary: { backgroundColor: "#8129c9" },
  buttonText: {
    fontSize: 14,
    fontWeight: "800",
    textAlign: "center",
    color: "white",
  },
  dim: { opacity: 0.56 },
  panel: {
    padding: 15,
    gap: 10,
    backgroundColor: theme.colors.surface,
    borderRadius: 17,
  },
});
