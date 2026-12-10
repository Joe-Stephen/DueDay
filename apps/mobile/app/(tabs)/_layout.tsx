import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import React from "react";
import { StyleSheet, View } from "react-native";
import { Radius } from "@/theme/tokens";
import { useAppTheme } from "@/theme/useAppTheme";

type TabIconName = keyof typeof Ionicons.glyphMap;

function TabBarIcon({
  focused,
  activeIcon,
  inactiveIcon,
  color,
  softBg,
  size,
}: {
  focused: boolean;
  activeIcon: TabIconName;
  inactiveIcon: TabIconName;
  color: string;
  softBg: string;
  size: number;
}) {
  return (
    <View style={[styles.iconPill, focused ? { backgroundColor: softBg } : undefined]}>
      <Ionicons name={focused ? activeIcon : inactiveIcon} size={size - 2} color={color} />
    </View>
  );
}

export default function TabsLayout() {
  const { colors } = useAppTheme();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.tabInactive,
        tabBarStyle: {
          backgroundColor: colors.tabBarBg,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          paddingTop: 4,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "700",
          marginTop: 2,
        },
      }}
    >
      <Tabs.Screen
        name="dashboard"
        options={{
          title: "Dashboard",
          tabBarIcon: ({ focused, size }) => (
            <TabBarIcon
              focused={focused}
              activeIcon="grid"
              inactiveIcon="grid-outline"
              color={focused ? colors.primary : colors.tabInactive}
              softBg={colors.primarySoft}
              size={size}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="loans"
        options={{
          title: "Loans",
          tabBarIcon: ({ focused, size }) => (
            <TabBarIcon
              focused={focused}
              activeIcon="card"
              inactiveIcon="card-outline"
              color={focused ? colors.primary : colors.tabInactive}
              softBg={colors.primarySoft}
              size={size}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="money"
        options={{
          title: "Money",
          tabBarIcon: ({ focused, size }) => (
            <TabBarIcon
              focused={focused}
              activeIcon="wallet"
              inactiveIcon="wallet-outline"
              color={focused ? colors.primary : colors.tabInactive}
              softBg={colors.primarySoft}
              size={size}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: "Settings",
          tabBarIcon: ({ focused, size }) => (
            <TabBarIcon
              focused={focused}
              activeIcon="settings"
              inactiveIcon="settings-outline"
              color={focused ? colors.primary : colors.tabInactive}
              softBg={colors.primarySoft}
              size={size}
            />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  iconPill: {
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: Radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
});
