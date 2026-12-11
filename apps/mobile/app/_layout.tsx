import * as Sentry from "@sentry/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useEffect } from "react";
import { initialWindowMetrics, SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider, useAuth } from "@/api/auth-context";
import { LoadingState } from "@/components/StateViews";
import { initMobileSentry } from "@/lib/sentry";
import { useAppTheme } from "@/theme/useAppTheme";

initMobileSentry();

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
  const { colors, isDark } = useAppTheme();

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
    return <LoadingState message="Restoring session..." />;
  }

  return (
    <>
      <StatusBar style={isDark ? "light" : "dark"} />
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
    </>
  );
}

function RootLayout() {
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <AuthNavigator />
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

export default Sentry.wrap(RootLayout);
