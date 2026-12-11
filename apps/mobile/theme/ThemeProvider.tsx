import AsyncStorage from "@react-native-async-storage/async-storage";
import { NavigationBar } from "expo-navigation-bar";
import {
  DarkTheme as NavigationDarkTheme,
  DefaultTheme as NavigationLightTheme,
  ThemeProvider as NavigationThemeProvider,
  type Theme as NavigationTheme,
} from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import React, { createContext, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Appearance,
  Image,
  Platform,
  StyleSheet,
  useColorScheme,
  View,
} from "react-native";
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import ViewShot, { captureRef, releaseCapture, type ViewShotRef } from "react-native-view-shot";
import {
  DEFAULT_THEME_MODE,
  getThemeTokens,
  parseThemeMode,
  resolveTheme,
  THEME_STORAGE_KEY,
  type ResolvedTheme,
  type ThemeMode,
} from "./theme-resolution";
import { Radius, Spacing, Typography, type AppColors } from "./tokens";

const TRANSITION_DURATION_MS = 350;
const SNAPSHOT_PAINT_TIMEOUT_MS = 120;

export interface ThemeContextValue {
  mode: ThemeMode;
  resolvedTheme: ResolvedTheme;
  isDark: boolean;
  isReady: boolean;
  isTransitioning: boolean;
  colors: AppColors;
  spacing: typeof Spacing;
  radius: typeof Radius;
  typography: typeof Typography;
  setThemeMode: (nextMode: ThemeMode) => Promise<void>;
}

export const ThemeContext = createContext<ThemeContextValue | null>(null);

function buildNavigationTheme(colors: AppColors, isDark: boolean): NavigationTheme {
  const base = isDark ? NavigationDarkTheme : NavigationLightTheme;
  return {
    ...base,
    dark: isDark,
    colors: {
      ...base.colors,
      primary: colors.primary,
      background: colors.background,
      card: colors.surface,
      text: colors.text,
      border: colors.border,
      notification: colors.danger,
    },
  };
}

function applyNativeColorSchemeOverride(mode: ThemeMode): void {
  if (Platform.OS === "web" || typeof Appearance.setColorScheme !== "function") {
    return;
  }
  try {
    Appearance.setColorScheme(mode === "system" ? "auto" : mode);
  } catch {
    // Ignore on platforms or test environments that do not support overrides.
  }
}

export function ThemeProvider({
  children,
  onReady,
}: {
  children: React.ReactNode;
  onReady?: () => void;
}) {
  const hookSystemScheme = useColorScheme();
  const reanimatedReducedMotion = useReducedMotion();

  const [mode, setMode] = useState<ThemeMode>(DEFAULT_THEME_MODE);
  const [appearanceScheme, setAppearanceScheme] = useState<"light" | "dark" | null | undefined>(
    () => Appearance.getColorScheme(),
  );
  const [isReady, setIsReady] = useState(false);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [snapshotUri, setSnapshotUri] = useState<string | null>(null);
  const [accessibilityReducedMotion, setAccessibilityReducedMotion] = useState(false);

  const viewShotRef = useRef<ViewShotRef | null>(null);
  const isTransitioningRef = useRef(false);
  const hasNotifiedReadyRef = useRef(false);
  const modeRef = useRef<ThemeMode>(mode);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const pendingTransitionRef = useRef<{
    nextMode: ThemeMode;
    uri: string;
    timeoutId: ReturnType<typeof setTimeout> | null;
    started: boolean;
  } | null>(null);

  const overlayOpacity = useSharedValue(0);

  // Track live OS scheme changes via Appearance listener.
  useEffect(() => {
    const subscription = Appearance.addChangeListener(({ colorScheme }) => {
      setAppearanceScheme(colorScheme);
    });
    return () => {
      subscription.remove();
    };
  }, []);

  // Load persisted theme mode before rendering children.
  useEffect(() => {
    let active = true;
    const loadTheme = async () => {
      try {
        const stored = await AsyncStorage.getItem(THEME_STORAGE_KEY);
        const parsed = parseThemeMode(stored);
        if (active) {
          applyNativeColorSchemeOverride(parsed);
          setAppearanceScheme(Appearance.getColorScheme());
          setMode(parsed);
        }
      } catch {
        // Fall back to default "system" mode if AsyncStorage read fails.
      } finally {
        if (active) {
          setIsReady(true);
        }
      }
    };
    void loadTheme();
    return () => {
      active = false;
    };
  }, []);

  // Track OS "reduce motion" accessibility setting.
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (active) {
          setAccessibilityReducedMotion(enabled);
        }
      })
      .catch(() => undefined);

    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", (enabled) => {
      setAccessibilityReducedMotion(enabled);
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  const osScheme = mode === "system" ? (hookSystemScheme ?? appearanceScheme) : appearanceScheme;
  const reduceMotion = accessibilityReducedMotion || reanimatedReducedMotion;
  const resolvedTheme = resolveTheme(mode, osScheme);
  const { colors, isDark } = useMemo(() => getThemeTokens(resolvedTheme), [resolvedTheme]);
  const navigationTheme = useMemo(() => buildNavigationTheme(colors, isDark), [colors, isDark]);

  // Keep native root background and Android navigation bar in sync with active theme.
  useEffect(() => {
    if (!isReady) {
      return;
    }
    void SystemUI.setBackgroundColorAsync(colors.background).catch(() => undefined);
    if (Platform.OS === "android") {
      NavigationBar.setStyle(isDark ? "light" : "dark");
    }
  }, [colors.background, isDark, isReady]);

  // Cleanup any pending snapshot timer/file on unmount.
  useEffect(() => {
    return () => {
      const pending = pendingTransitionRef.current;
      if (pending?.timeoutId) {
        clearTimeout(pending.timeoutId);
      }
      if (pending?.uri) {
        try {
          releaseCapture(pending.uri);
        } catch {
          // Ignore cleanup errors.
        }
      }
    };
  }, []);

  const finishTransition = useCallback((uri: string | null) => {
    setSnapshotUri(null);
    isTransitioningRef.current = false;
    setIsTransitioning(false);
    pendingTransitionRef.current = null;
    if (uri) {
      try {
        releaseCapture(uri);
      } catch {
        // Ignore release errors.
      }
    }
  }, []);

  const applyThemeImmediate = useCallback(async (nextMode: ThemeMode) => {
    applyNativeColorSchemeOverride(nextMode);
    setAppearanceScheme(Appearance.getColorScheme());
    setMode(nextMode);
    await AsyncStorage.setItem(THEME_STORAGE_KEY, nextMode).catch(() => undefined);
  }, []);

  const beginFadeOut = useCallback(
    (uri: string, nextMode: ThemeMode) => {
      const pending = pendingTransitionRef.current;
      if (!pending || pending.started || pending.uri !== uri) {
        return;
      }
      pending.started = true;
      if (pending.timeoutId) {
        clearTimeout(pending.timeoutId);
        pending.timeoutId = null;
      }

      // Apply the new theme underneath the opaque snapshot overlay.
      applyNativeColorSchemeOverride(nextMode);
      setAppearanceScheme(Appearance.getColorScheme());
      setMode(nextMode);
      void AsyncStorage.setItem(THEME_STORAGE_KEY, nextMode).catch(() => undefined);

      // Start the fade-out on the next frame so the new theme has committed underneath.
      requestAnimationFrame(() => {
        overlayOpacity.set(
          withTiming(
            0,
            {
              duration: TRANSITION_DURATION_MS,
              easing: Easing.out(Easing.cubic),
            },
            () => {
              "worklet";
              runOnJS(finishTransition)(uri);
            },
          ),
        );
      });
    },
    [finishTransition, overlayOpacity],
  );

  const setThemeMode = useCallback(
    async (nextMode: ThemeMode) => {
      if (isTransitioningRef.current || nextMode === modeRef.current) {
        return;
      }

      const currentResolved = resolveTheme(modeRef.current, osScheme);
      const isDirectSameTheme =
        nextMode !== "system" && resolveTheme(nextMode, osScheme) === currentResolved;

      if (reduceMotion || isDirectSameTheme || Platform.OS === "web") {
        await applyThemeImmediate(nextMode);
        return;
      }

      isTransitioningRef.current = true;
      setIsTransitioning(true);

      try {
        const uri = await captureRef(viewShotRef, {
          format: "png",
          quality: 1,
          result: "tmpfile",
        });

        overlayOpacity.set(1);
        const timeoutId = setTimeout(() => {
          beginFadeOut(uri, nextMode);
        }, SNAPSHOT_PAINT_TIMEOUT_MS);

        pendingTransitionRef.current = {
          nextMode,
          uri,
          timeoutId,
          started: false,
        };
        setSnapshotUri(uri);
      } catch {
        // Graceful fallback if view-shot capture fails on a device/emulator.
        await applyThemeImmediate(nextMode);
        isTransitioningRef.current = false;
        setIsTransitioning(false);
      }
    },
    [applyThemeImmediate, beginFadeOut, osScheme, overlayOpacity, reduceMotion],
  );

  const handleRootLayout = useCallback(() => {
    if (!hasNotifiedReadyRef.current) {
      hasNotifiedReadyRef.current = true;
      onReady?.();
    }
  }, [onReady]);

  const overlayAnimatedStyle = useAnimatedStyle(() => ({
    opacity: overlayOpacity.value,
  }));

  const contextValue = useMemo<ThemeContextValue>(
    () => ({
      mode,
      resolvedTheme,
      isDark,
      isReady,
      isTransitioning,
      colors,
      spacing: Spacing,
      radius: Radius,
      typography: Typography,
      setThemeMode,
    }),
    [mode, resolvedTheme, isDark, isReady, isTransitioning, colors, setThemeMode],
  );

  if (!isReady) {
    return null;
  }

  return (
    <ThemeContext.Provider value={contextValue}>
      <NavigationThemeProvider value={navigationTheme}>
        <View
          style={[styles.root, { backgroundColor: colors.background }]}
          onLayout={handleRootLayout}
        >
          <StatusBar style={isDark ? "light" : "dark"} />
          {Platform.OS === "android" ? <NavigationBar style={isDark ? "light" : "dark"} /> : null}

          <ViewShot ref={viewShotRef} style={[styles.root, { backgroundColor: colors.background }]}>
            {children}
          </ViewShot>

          {snapshotUri ? (
            <Animated.View
              pointerEvents="box-only"
              style={[StyleSheet.absoluteFill, styles.overlay, overlayAnimatedStyle]}
            >
              <Image
                source={{ uri: snapshotUri }}
                fadeDuration={0}
                resizeMode="stretch"
                style={styles.overlayImage}
                onLoad={() => {
                  const pending = pendingTransitionRef.current;
                  if (pending && pending.uri === snapshotUri) {
                    beginFadeOut(pending.uri, pending.nextMode);
                  }
                }}
              />
            </Animated.View>
          ) : null}
        </View>
      </NavigationThemeProvider>
    </ThemeContext.Provider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  overlay: {
    zIndex: 9999,
    elevation: 9999,
  },
  overlayImage: {
    width: "100%",
    height: "100%",
  },
});
