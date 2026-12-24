import { useCallback, useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Alert,
  Animated,
  AppState,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useIsFocused } from "@react-navigation/native";
import { LinearGradient } from "expo-linear-gradient";
import { theme } from "../theme/theme";
import {
  collection,
  money,
  type Slot,
  type Snapshot,
} from "../lib/shopCatalog";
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
  const pending = useRef<number | null>(null);
  const [glow] = useState(() => new Animated.Value(0));
  const tier = view?.tier ?? 0;
  const selected = collection[choice];
  const recurring = choice === 4;
  const owns = (n: number) => (n === 4 ? !!view?.plus : n <= tier);
  const cost = (n: number) =>
    collection[n].cents - (n === 4 ? 0 : collection[tier].cents);
  const locked =
    !!view?.pending || (recurring ? view?.portal && !view.plus : view?.review);
  const banner = slot === "frame" ? (view?.banner ?? 0) : choice;
  const frame = slot === "banner" ? (view?.frame ?? 0) : choice;
  const worn = view?.frame === frame && view?.banner === banner;
  const eclipse = frame === 4 || banner === 4;

  const request = useCallback(
    async (action: Action, target?: number, cents?: number, part?: Slot) => {
      if (gate.current) return;
      gate.current = true;
      working(true);
      tell("");
      try {
        let result = await shopRequest(userId, action, target, cents, part);
        if ("url" in result) {
          if (action === "checkout") pending.current = target ?? null;
          try {
            await Linking.openURL(result.url);
          } catch {
            throw new Error(
              "Impossible d’ouvrir Stripe. Actualise la boutique pour reprendre la tentative.",
            );
          }
          result = await shopRequest(userId, "refresh");
          if ("url" in result) throw new Error("Inventaire indisponible.");
        }
        setView(result);
        const n = pending.current;
        if (
          n !== null &&
          !result.pending &&
          (n === 4 ? result.plus : result.tier >= n)
        ) {
          choose(n);
          tell(
            collection[n].name + " est disponible dans ta collection de test.",
          );
        }
        pending.current = result.pending?.target ?? null;
        if (action === "equip") tell("Style équipé sur ton profil de test.");
        if (action === "cancel")
          tell(
            result.pending
              ? "Vérification en cours."
              : "Tentative annulée. Ferme aussi l’onglet Stripe.",
          );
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

  function checkout(n: number) {
    const amount = cost(n);
    const description =
      n === 4
        ? "Abonnement mensuel simulé. Éclipse reste disponible jusqu’à la fin de la période payée. Résiliation dans le portail Stripe."
        : "Paiement unique simulé. Inclus à vie dans la collection de test — " +
          collection
            .slice(1, n + 1)
            .map((p) => p.name)
            .join(", ") +
          ".";
    Alert.alert(
      "Stripe Test · " +
        collection[n].name +
        " · " +
        money(amount) +
        (n === 4 ? "/mois" : ""),
      description +
        "\n\nAucun débit réel. Utilise uniquement la carte fictive 4242 4242 4242 4242, une date future et trois chiffres fictifs.\n\nReviens dans l’appli après le test pour vérifier tes objets.",
      [
        { text: "Retour", style: "cancel" },
        {
          text: "Ouvrir Stripe",
          onPress: () => void request("checkout", n, amount),
        },
      ],
    );
  }

  return (
    <>
      <View style={s.status}>
        <Ionicons name="flask-outline" size={16} color={theme.colors.success} />
        <Text style={s.statusText}>Stripe Test · Aucun débit réel</Text>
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
              {worn ? "Équipé" : "Aperçu"} · {collection[frame].name}
              {frame === banner ? "" : " / " + collection[banner].name}
            </Text>
          </View>
        </View>
      </View>
      <View style={s.selector}>
        {slots.map((part, i) => (
          <Pressable
            key={part}
            accessibilityRole="button"
            accessibilityState={{ selected: part === slot }}
            onPress={() => place(part)}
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
              accessibilityState={{ selected: choice === n }}
              style={[
                s.tile,
                { borderColor: choice === n ? colors[n] : theme.colors.border },
              ]}
              onPress={() => {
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
                {choice === n && (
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
                    : money(cost(n)) + (n === 4 ? "/mois" : "")}
                </Text>
                <Text style={s.micro}>{offer.detail}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
      <View style={s.panel}>
        <Text style={s.title}>
          {recurring ? "HUSHBACK+ · " : ""}
          {selected.name}
        </Text>
        <Text style={s.body}>
          {owns(choice)
            ? worn
              ? "Ce style est équipé sur ton profil de test."
              : "Équipe le cadre, la bannière ou les deux sur ton profil de test."
            : recurring
              ? "Cadre et bannière animés pendant l’abonnement. Renouvellement chaque mois."
              : tier > 0
                ? money(selected.cents) +
                  " − " +
                  money(collection[tier].cents) +
                  " déjà payés. Tu testes uniquement la différence."
                : "Paiement unique pour ce duo et tous les paliers précédents."}
        </Text>
        {owns(choice) ? (
          <ShopButton
            primary
            label={worn ? "Équipé" : "Équiper"}
            press={() => void request("equip", choice, undefined, slot)}
            disabled={busy || worn || !view}
          />
        ) : (
          <ShopButton
            primary
            label={
              recurring
                ? "Tester l’abonnement"
                : "Tester pour " + money(cost(choice))
            }
            press={() => checkout(choice)}
            disabled={busy || !view || !!locked}
          />
        )}
      </View>
      {(busy || !!message) && (
        <Text accessibilityLiveRegion="polite" style={s.body}>
          {busy ? "Vérification…" : message}
        </Text>
      )}
      {view?.pending && (
        <View style={s.panel}>
          <Text style={s.body}>
            {collection[view.pending.target].name} ·{" "}
            {view.pending.processing
              ? "Confirmation en cours. Les objets resteront verrouillés jusqu’à validation."
              : "Tentative de test ouverte. La confirmation peut prendre quelques secondes."}
          </Text>
          {!view.pending.processing && (
            <>
              <ShopButton
                label="Reprendre"
                press={() => view.pending && checkout(view.pending.target)}
                disabled={busy}
              />
              <ShopButton
                label="Annuler la tentative"
                press={() => void request("cancel")}
                disabled={busy}
              />
            </>
          )}
        </View>
      )}
      {view?.review && (
        <Text style={s.body}>
          Palier remboursé. Les nouveaux soutiens sont suspendus pour
          vérification.
        </Text>
      )}
      {view?.portal && (
        <View style={s.panel}>
          <Text style={s.body}>
            {view.plus
              ? (view.renewal
                  ? "Renouvellement prévu le "
                  : "Éclipse reste accessible jusqu’au ") +
                new Date(view.ends * 1000).toLocaleDateString("fr-FR")
              : "Accès HUSHBACK+ suspendu. Vérifie ton abonnement sur Stripe."}
          </Text>
          <ShopButton
            label="Gérer mon abonnement"
            press={() => void request("portal")}
            disabled={busy}
          />
        </View>
      )}
      <ShopButton
        label="Actualiser mes droits"
        press={() => void request("refresh")}
        disabled={busy}
      />
      <ShopButton
        label="Style classique"
        press={() => choose(0)}
        disabled={busy || !view}
      />
      <Text style={s.micro}>
        Inventaire de test partagé avec le site et le Companion. Ton profil
        public et tes récompenses gratuites restent inchangés.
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
