import * as Sentry from "@sentry/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack, useRouter, useSegments } from "expo-router";
import {
  hideAsync as hideSplashScreenAsync,
  preventAutoHideAsync as preventSplashScreenAutoHideAsync,
} from "expo-splash-screen";
import React, { useCallback, useEffect } from "react";
import { StyleSheet, View } from "react-native";
import { initialWindowMetrics, SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider, useAuth } from "@/api/auth-context";
import { LoadingState } from "@/components/StateViews";
import { initMobileSentry } from "@/lib/sentry";
import { ThemeProvider } from "@/theme/ThemeProvider";
import { useTheme } from "@/theme/useTheme";

initMobileSentry();
void preventSplashScreenAutoHideAsync().catch(() => undefined);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
    },
  },
});

function AuthNavigator() {
  const { status } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const { colors } = useTheme();

  useEffect(() => {
    if (status === "loading") {
      return;
    }

    const inAuthGroup = segments[0] === "(auth)";
    if (status === "unauthenticated" && !inAuthGroup) {
      router.replace("/(auth)/login");
    } else if (status === "authenticated" && inAuthGroup) {
      router.replace("/(tabs)/dashboard");
    }
  }, [status, segments, router]);

  if (status === "loading") {
    return (
      <View style={[styles.loadingWrap, { backgroundColor: colors.background }]}>
        <LoadingState message="Restoring session..." />
      </View>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.text,
        headerShadowVisible: false,
        headerTitleStyle: {
          fontWeight: "700",
          fontSize: 17,
        },
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="loans/form" options={{ title: "Loan Details" }} />
      <Stack.Screen name="loans/[id]" options={{ title: "Loan Schedule" }} />
      <Stack.Screen name="reports" options={{ title: "Financial Reports" }} />
      <Stack.Screen name="legal" options={{ title: "Privacy & Terms" }} />
    </Stack>
  );
}

function RootLayout() {
  const handleThemeReady = useCallback(() => {
    void hideSplashScreenAsync().catch(() => undefined);
  }, []);

  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <ThemeProvider onReady={handleThemeReady}>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <AuthNavigator />
          </AuthProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loadingWrap: {
    flex: 1,
  },
});

export default Sentry.wrap(RootLayout);
