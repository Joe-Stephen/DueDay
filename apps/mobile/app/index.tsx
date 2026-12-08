import { Redirect } from "expo-router";
import React from "react";
import { useAuth } from "@/api/auth-context";
import { LoadingState } from "@/components/StateViews";

export default function IndexScreen() {
  const { status } = useAuth();

  if (status === "loading") {
    return <LoadingState message="Starting EMI Tracker..." />;
  }

  if (status === "authenticated") {
    return <Redirect href="/(tabs)/dashboard" />;
  }

  return <Redirect href="/(auth)/login" />;
}
