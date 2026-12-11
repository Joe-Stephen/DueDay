import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  Canvas,
  FillType,
  Group,
  Image as SkiaCanvasImage,
  Skia,
  type SkImage,
} from "@shopify/react-native-skia";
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
  Dimensions,
  Platform,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from "react-native";
import {
  Easing,
  runOnJS,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import ViewShot, {
  captureRef,
  captureScreen,
  releaseCapture,
  type ViewShotRef,
} from "react-native-view-shot";
import {
  DEFAULT_THEME_MODE,
  getThemeTokens,
  parseThemeMode,
  resolveTheme,
  THEME_STORAGE_KEY,
  type ResolvedTheme,
  type SystemColorScheme,
  type ThemeMode,
} from "./theme-resolution";
import { Radius, Spacing, Typography, type AppColors } from "./tokens";

const CIRCLE_REVEAL_DURATION_MS = 700;
const OS_CROSSFADE_DURATION_MS = 280;
const EVEN_ODD_FILL_TYPE = FillType.EvenOdd;

export interface MeasureInWindowTarget {
  measureInWindow: (
    callback: (x: number, y: number, width: number, height: number) => void,
  ) => void;
}

export type ThemeTransitionOrigin =
  { x: number; y: number } | React.RefObject<MeasureInWindowTarget | null>;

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
  setThemeMode: (nextMode: ThemeMode, origin?: ThemeTransitionOrigin) => Promise<void>;
}

export const ThemeContext = createContext<ThemeContextValue | null>(null);

interface OverlaySnapshot {
  image: SkImage;
  uri: string;
  width: number;
  height: number;
  kind: "circle" | "fade";
}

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

function measureTargetCenter(
  target: MeasureInWindowTarget | null | undefined,
): Promise<{ x: number; y: number } | null> {
  if (!target || typeof target.measureInWindow !== "function") {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      target.measureInWindow((x, y, width, height) => {
        if (!Number.isFinite(x) || !Number.isFinite(y) || width <= 0 || height <= 0) {
          resolve(null);
          return;
        }
        resolve({ x: x + width / 2, y: y + height / 2 });
      });
    } catch {
      resolve(null);
    }
  });
}

function measureWindowOffset(
  target: MeasureInWindowTarget | null | undefined,
): Promise<{ x: number; y: number; width: number; height: number } | null> {
  if (!target || typeof target.measureInWindow !== "function") {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      target.measureInWindow((x, y, width, height) => {
        if (!Number.isFinite(x) || !Number.isFinite(y) || width <= 0 || height <= 0) {
          resolve(null);
          return;
        }
        resolve({ x, y, width, height });
      });
    } catch {
      resolve(null);
    }
  });
}

function waitAnimationFrames(count: number): Promise<void> {
  return new Promise((resolve) => {
    const step = (remaining: number) => {
      if (remaining <= 0) {
        resolve();
        return;
      }
      requestAnimationFrame(() => step(remaining - 1));
    };
    step(count);
  });
}

export function ThemeProvider({
  children,
  onReady,
}: {
  children: React.ReactNode;
  onReady?: () => void;
}) {
  const reanimatedReducedMotion = useReducedMotion();

  const [mode, setMode] = useState<ThemeMode>(DEFAULT_THEME_MODE);
  const [osScheme, setOsScheme] = useState<SystemColorScheme>(() => Appearance.getColorScheme());
  const [isReady, setIsReady] = useState(false);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [overlaySnapshot, setOverlaySnapshot] = useState<OverlaySnapshot | null>(null);
  const [accessibilityReducedMotion, setAccessibilityReducedMotion] = useState(false);

  const overlayHostRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const viewShotRef = useRef<ViewShotRef | null>(null);
  const initialWindow = Dimensions.get("window");
  const layoutSizeRef = useRef<{ width: number; height: number }>({
    width: initialWindow.width,
    height: initialWindow.height,
  });

  const isTransitioningRef = useRef(false);
  const hasNotifiedReadyRef = useRef(false);
  const isReadyRef = useRef(false);
  const reduceMotionRef = useRef(false);
  const modeRef = useRef<ThemeMode>(mode);
  const osSchemeRef = useRef<SystemColorScheme>(osScheme);
  const activeCaptureUriRef = useRef<string | null>(null);

  const revealRadius = useSharedValue(0);
  const overlayOpacity = useSharedValue(1);
  const originX = useSharedValue(0);
  const originY = useSharedValue(0);
  const canvasWidth = useSharedValue(initialWindow.width);
  const canvasHeight = useSharedValue(initialWindow.height);

  const reduceMotion = accessibilityReducedMotion || reanimatedReducedMotion;

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    osSchemeRef.current = osScheme;
  }, [osScheme]);

  useEffect(() => {
    isReadyRef.current = isReady;
  }, [isReady]);

  useEffect(() => {
    reduceMotionRef.current = reduceMotion;
  }, [reduceMotion]);

  // Load persisted theme mode before rendering children.
  useEffect(() => {
    let active = true;
    const loadTheme = async () => {
      try {
        const stored = await AsyncStorage.getItem(THEME_STORAGE_KEY);
        const parsed = parseThemeMode(stored);
        if (active) {
          applyNativeColorSchemeOverride(parsed);
          const initialScheme = Appearance.getColorScheme();
          osSchemeRef.current = initialScheme;
          modeRef.current = parsed;
          setOsScheme(initialScheme);
          setMode(parsed);
        }
      } catch {
        // Fall back to default "system" mode if AsyncStorage read fails.
      } finally {
        if (active) {
          isReadyRef.current = true;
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

  // Release any leftover snapshot file on unmount.
  useEffect(() => {
    return () => {
      const uri = activeCaptureUriRef.current;
      if (uri) {
        try {
          releaseCapture(uri);
        } catch {
          // Ignore cleanup errors.
        }
      }
    };
  }, []);

  const finishTransition = useCallback((uri: string | null) => {
    setOverlaySnapshot(null);
    activeCaptureUriRef.current = null;
    isTransitioningRef.current = false;
    setIsTransitioning(false);
    if (uri) {
      try {
        releaseCapture(uri);
      } catch {
        // Ignore release errors.
      }
    }
  }, []);

  const captureWindowSnapshot = useCallback(async (): Promise<{
    image: SkImage;
    uri: string;
  } | null> => {
    const options = {
      format: "png" as const,
      quality: 1,
      result: "tmpfile" as const,
    };

    let uri: string | null = null;
    try {
      uri = await captureScreen(options);
    } catch {
      try {
        if (viewShotRef.current) {
          uri = await captureRef(viewShotRef, options);
        }
      } catch {
        uri = null;
      }
    }

    if (!uri) {
      return null;
    }

    try {
      const data = await Skia.Data.fromURI(uri);
      const image = Skia.Image.MakeImageFromEncoded(data);
      if (!image) {
        releaseCapture(uri);
        return null;
      }
      return { image, uri };
    } catch {
      try {
        releaseCapture(uri);
      } catch {
        // Ignore release errors.
      }
      return null;
    }
  }, []);

  // Track live OS theme changes when in System mode (short cross-fade, no circle).
  useEffect(() => {
    const subscription = Appearance.addChangeListener(({ colorScheme }) => {
      if (modeRef.current !== "system") {
        return;
      }
      const prevResolved = resolveTheme("system", osSchemeRef.current);
      const nextResolved = resolveTheme("system", colorScheme);

      if (!isReadyRef.current || prevResolved === nextResolved) {
        osSchemeRef.current = colorScheme;
        setOsScheme(colorScheme);
        return;
      }

      if (reduceMotionRef.current || Platform.OS === "web" || isTransitioningRef.current) {
        osSchemeRef.current = colorScheme;
        setOsScheme(colorScheme);
        return;
      }

      isTransitioningRef.current = true;
      setIsTransitioning(true);

      void (async () => {
        const snapshot = await captureWindowSnapshot();
        if (!snapshot) {
          osSchemeRef.current = colorScheme;
          setOsScheme(colorScheme);
          isTransitioningRef.current = false;
          setIsTransitioning(false);
          return;
        }

        const hostBounds = await measureWindowOffset(overlayHostRef.current);
        const width = hostBounds?.width ?? layoutSizeRef.current.width;
        const height = hostBounds?.height ?? layoutSizeRef.current.height;

        activeCaptureUriRef.current = snapshot.uri;
        canvasWidth.set(width);
        canvasHeight.set(height);
        revealRadius.set(0);
        overlayOpacity.set(1);

        setOverlaySnapshot({
          image: snapshot.image,
          uri: snapshot.uri,
          width,
          height,
          kind: "fade",
        });

        await waitAnimationFrames(2);

        osSchemeRef.current = colorScheme;
        setOsScheme(colorScheme);

        await waitAnimationFrames(1);

        overlayOpacity.set(
          withTiming(
            0,
            {
              duration: OS_CROSSFADE_DURATION_MS,
              easing: Easing.out(Easing.quad),
            },
            () => {
              "worklet";
              runOnJS(finishTransition)(snapshot.uri);
            },
          ),
        );
      })();
    });

    return () => {
      subscription.remove();
    };
  }, [
    canvasHeight,
    canvasWidth,
    captureWindowSnapshot,
    finishTransition,
    overlayOpacity,
    revealRadius,
  ]);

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

  const applyThemeImmediate = useCallback(async (nextMode: ThemeMode) => {
    applyNativeColorSchemeOverride(nextMode);
    const updatedScheme = Appearance.getColorScheme();
    osSchemeRef.current = updatedScheme;
    modeRef.current = nextMode;
    setOsScheme(updatedScheme);
    setMode(nextMode);
    await AsyncStorage.setItem(THEME_STORAGE_KEY, nextMode).catch(() => undefined);
  }, []);

  const setThemeMode = useCallback(
    async (nextMode: ThemeMode, origin?: ThemeTransitionOrigin) => {
      if (isTransitioningRef.current || nextMode === modeRef.current) {
        return;
      }

      const currentResolved = resolveTheme(modeRef.current, osSchemeRef.current);
      const isDirectSameTheme =
        nextMode !== "system" && resolveTheme(nextMode, osSchemeRef.current) === currentResolved;

      if (reduceMotionRef.current || isDirectSameTheme || Platform.OS === "web") {
        await applyThemeImmediate(nextMode);
        return;
      }

      isTransitioningRef.current = true;
      setIsTransitioning(true);

      try {
        const [snapshot, hostBounds, measuredOrigin] = await Promise.all([
          captureWindowSnapshot(),
          measureWindowOffset(overlayHostRef.current),
          origin
            ? "current" in origin
              ? measureTargetCenter(origin.current)
              : Promise.resolve(origin)
            : Promise.resolve(null),
        ]);

        if (!snapshot) {
          await applyThemeImmediate(nextMode);
          isTransitioningRef.current = false;
          setIsTransitioning(false);
          return;
        }

        const width = hostBounds?.width ?? layoutSizeRef.current.width;
        const height = hostBounds?.height ?? layoutSizeRef.current.height;
        const offsetX = hostBounds?.x ?? 0;
        const offsetY = hostBounds?.y ?? 0;

        const cx = measuredOrigin ? measuredOrigin.x - offsetX : width / 2;
        const cy = measuredOrigin ? measuredOrigin.y - offsetY : height / 2;
        const maxRadius = Math.hypot(Math.max(cx, width - cx), Math.max(cy, height - cy));

        activeCaptureUriRef.current = snapshot.uri;
        canvasWidth.set(width);
        canvasHeight.set(height);
        originX.set(cx);
        originY.set(cy);
        revealRadius.set(0);
        overlayOpacity.set(1);

        setOverlaySnapshot({
          image: snapshot.image,
          uri: snapshot.uri,
          width,
          height,
          kind: "circle",
        });

        // Wait until Skia renders the opaque snapshot before switching the theme underneath.
        await waitAnimationFrames(2);

        applyNativeColorSchemeOverride(nextMode);
        const updatedScheme = Appearance.getColorScheme();
        osSchemeRef.current = updatedScheme;
        modeRef.current = nextMode;
        setOsScheme(updatedScheme);
        setMode(nextMode);
        void AsyncStorage.setItem(THEME_STORAGE_KEY, nextMode).catch(() => undefined);

        // Wait one frame for the new theme to commit underneath before expanding the hole.
        await waitAnimationFrames(1);

        revealRadius.set(
          withTiming(
            maxRadius,
            {
              duration: CIRCLE_REVEAL_DURATION_MS,
              easing: Easing.out(Easing.cubic),
            },
            () => {
              "worklet";
              runOnJS(finishTransition)(snapshot.uri);
            },
          ),
        );
      } catch {
        await applyThemeImmediate(nextMode);
        finishTransition(activeCaptureUriRef.current);
      }
    },
    [
      applyThemeImmediate,
      canvasHeight,
      canvasWidth,
      captureWindowSnapshot,
      finishTransition,
      originX,
      originY,
      overlayOpacity,
      revealRadius,
    ],
  );

  const clipPath = useDerivedValue(() => {
    "worklet";
    const builder = Skia.PathBuilder.Make();
    builder.addRect(Skia.XYWHRect(0, 0, canvasWidth.value, canvasHeight.value));
    if (revealRadius.value > 0) {
      builder.addCircle(originX.value, originY.value, revealRadius.value);
    }
    builder.setFillType(EVEN_ODD_FILL_TYPE);
    return builder.detach();
  });

  const handleRootLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const { width, height } = event.nativeEvent.layout;
      if (width > 0 && height > 0) {
        layoutSizeRef.current = { width, height };
      }
      if (!hasNotifiedReadyRef.current) {
        hasNotifiedReadyRef.current = true;
        onReady?.();
      }
    },
    [onReady],
  );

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
          ref={overlayHostRef}
          collapsable={false}
          style={[styles.root, { backgroundColor: colors.background }]}
          onLayout={handleRootLayout}
        >
          <StatusBar style={isDark ? "light" : "dark"} />
          {Platform.OS === "android" ? <NavigationBar style={isDark ? "light" : "dark"} /> : null}

          <ViewShot ref={viewShotRef} style={[styles.root, { backgroundColor: colors.background }]}>
            {children}
          </ViewShot>

          {overlaySnapshot ? (
            <View pointerEvents="box-only" style={[StyleSheet.absoluteFill, styles.overlay]}>
              <Canvas style={StyleSheet.absoluteFill}>
                <Group
                  clip={overlaySnapshot.kind === "circle" ? clipPath : undefined}
                  opacity={overlayOpacity}
                >
                  <SkiaCanvasImage
                    image={overlaySnapshot.image}
                    x={0}
                    y={0}
                    width={overlaySnapshot.width}
                    height={overlaySnapshot.height}
                    fit="fill"
                  />
                </Group>
              </Canvas>
            </View>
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
});
