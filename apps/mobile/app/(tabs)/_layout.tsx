import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import React from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Radius, TabBarTokens, Typography } from "@/theme/tokens";
import { useTheme } from "@/theme/useTheme";

type TabIconName = keyof typeof Ionicons.glyphMap;

function TabBarIcon({
  focused,
  activeIcon,
  inactiveIcon,
  color,
  softBg,
}: {
  focused: boolean;
  activeIcon: TabIconName;
  inactiveIcon: TabIconName;
  color: string;
  softBg: string;
}) {
  return (
    <View style={[styles.iconPill, focused ? { backgroundColor: softBg } : undefined]}>
      <Ionicons
        name={focused ? activeIcon : inactiveIcon}
        size={TabBarTokens.iconSize}
        color={color}
      />
    </View>
  );
}

export default function TabsLayout() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.background },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.tabInactive,
        tabBarAllowFontScaling: true,
        tabBarStyle: {
          backgroundColor: colors.tabBar,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: TabBarTokens.baseHeight + insets.bottom,
          paddingTop: TabBarTokens.paddingTop,
          paddingBottom: insets.bottom,
        },
        tabBarItemStyle: {
          justifyContent: "center",
          alignItems: "center",
          paddingVertical: TabBarTokens.itemPaddingVertical,
          paddingHorizontal: TabBarTokens.itemPaddingHorizontal,
        },
        tabBarIconStyle: {
          width: TabBarTokens.iconPillWidth,
          height: TabBarTokens.iconPillHeight,
          marginBottom: TabBarTokens.iconLabelGap,
        },
        tabBarLabelStyle: Typography.tabLabel,
      }}
    >
      <Tabs.Screen
        name="dashboard"
        options={{
          title: "Dashboard",
          tabBarIcon: ({ focused }) => (
            <TabBarIcon
              focused={focused}
              activeIcon="grid"
              inactiveIcon="grid-outline"
              color={focused ? colors.primary : colors.tabInactive}
              softBg={colors.primarySoft}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="loans"
        options={{
          title: "Loans",
          tabBarIcon: ({ focused }) => (
            <TabBarIcon
              focused={focused}
              activeIcon="card"
              inactiveIcon="card-outline"
              color={focused ? colors.primary : colors.tabInactive}
              softBg={colors.primarySoft}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="money"
        options={{
          title: "Money",
          tabBarIcon: ({ focused }) => (
            <TabBarIcon
              focused={focused}
              activeIcon="wallet"
              inactiveIcon="wallet-outline"
              color={focused ? colors.primary : colors.tabInactive}
              softBg={colors.primarySoft}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: "Settings",
          tabBarIcon: ({ focused }) => (
            <TabBarIcon
              focused={focused}
              activeIcon="settings"
              inactiveIcon="settings-outline"
              color={focused ? colors.primary : colors.tabInactive}
              softBg={colors.primarySoft}
            />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  iconPill: {
    width: TabBarTokens.iconPillWidth,
    height: TabBarTokens.iconPillHeight,
    borderRadius: Radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
});
