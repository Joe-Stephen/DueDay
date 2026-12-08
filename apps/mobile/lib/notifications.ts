import Constants from "expo-constants";
import * as Device from "expo-device";
import {
  AndroidImportance,
  getExpoPushTokenAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from "expo-notifications";
import { Platform } from "react-native";

setNotificationHandler({
  handleNotification: () =>
    Promise.resolve({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
});

export async function getNotificationPermissionState(): Promise<
  "granted" | "denied" | "undetermined"
> {
  if (Platform.OS === "web") {
    return "denied";
  }
  const settings = await getPermissionsAsync();
  if (settings.granted) {
    return "granted";
  }
  return settings.canAskAgain ? "undetermined" : "denied";
}

export async function requestAndGetPushToken(): Promise<string | null> {
  if (Platform.OS === "web" || !Device.isDevice) {
    return null;
  }

  if (Platform.OS === "android") {
    await setNotificationChannelAsync("emi-reminders", {
      name: "EMI Reminders",
      importance: AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
    });
  }

  const existing = await getPermissionsAsync();
  let isGranted = existing.granted;

  if (!isGranted) {
    const requested = await requestPermissionsAsync();
    isGranted = requested.granted;
  }

  if (!isGranted) {
    return null;
  }

  const easExtra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  const projectId = easExtra?.eas?.projectId ?? Constants.easConfig?.projectId;

  const tokenResult = projectId
    ? await getExpoPushTokenAsync({ projectId })
    : await getExpoPushTokenAsync();

  return tokenResult.data;
}
