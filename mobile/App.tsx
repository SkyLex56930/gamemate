import "react-native-gesture-handler";

import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Platform,
  StatusBar,
  StyleSheet,
  View,
} from "react-native";

import type { Session } from "@supabase/supabase-js";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { NavigationBar } from "expo-navigation-bar";

import { supabase } from "./src/lib/supabase";
import { startMobilePresence, stopMobilePresence } from "./src/lib/presence";
import { AppNavigator } from "./src/navigation/AppNavigator";
import { MobilePreferencesProvider } from "./src/lib/mobilePreferences";
import { useFonts } from "expo-font";
import { BrandLogo } from "./src/components/BrandLogo";
import { LoginScreen } from "./src/screens/LoginScreen";
import { theme } from "./src/theme/theme";
import { DirectCallsProvider } from "./src/lib/directCalls";

export default function App() {
  const [fontsLoaded, fontError] = useFonts({ Anton: require("./assets/hushback/Anton.ttf") });
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    let observed = false;
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      observed = true;
      setSession(nextSession);
      setLoading(false);
    });
    // Never let an older async read override a sign-in or sign-out event.
    void supabase.auth.getSession().then(({ data, error }) => {
      if (mounted && !observed && !error) setSession(data.session);
    }).catch(() => {
      // The form remains available when the stored session cannot be read.
    }).finally(() => {
      if (mounted) setLoading(false);
    });
    return () => {
      mounted = false;
      data.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (AppState.currentState === "active") supabase.auth.startAutoRefresh();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") supabase.auth.startAutoRefresh();
      else supabase.auth.stopAutoRefresh();
    });
    return () => {
      subscription.remove();
      supabase.auth.stopAutoRefresh();
    };
  }, []);

  useEffect(() => {
    if (!session?.user.id) {
      stopMobilePresence();
      return;
    }

    void startMobilePresence();

    return () => {
      stopMobilePresence();
    };
  }, [session?.user.id]);

  return (
    <SafeAreaProvider>
      <StatusBar
        barStyle="light-content"
        backgroundColor={theme.colors.background}
        hidden={Platform.OS === "android"}
      />
      {Platform.OS === "android" && <NavigationBar hidden />}
      <MobilePreferencesProvider>
        <SafeAreaView style={styles.root} edges={["top"]}>
          {loading || (!fontsLoaded && !fontError) ? (
            <View style={styles.loading}>
              <BrandLogo style={{ width: 244, height: 90 }} />
              <ActivityIndicator color={theme.colors.cyan} style={{ marginTop: 16 }} />
            </View>
          ) : session ? (
            <DirectCallsProvider key={session.user.id} session={session}>
              <AppNavigator session={session} />
            </DirectCallsProvider>
          ) : (
            <SafeAreaView style={styles.root} edges={["bottom"]}>
              <LoginScreen />
            </SafeAreaView>
          )}
        </SafeAreaView>
      </MobilePreferencesProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.colors.background },
  loading: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: theme.colors.background,
  },
});
