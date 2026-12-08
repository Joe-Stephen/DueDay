import type { AuthTokensResponse, UserProfile } from "@emi-tracker/shared";
import { useQueryClient } from "@tanstack/react-query";
import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiClient } from "@/api/client";
import {
  clearAuthTokens,
  clearPushToken,
  getAuthTokens,
  getPushToken,
  saveAuthTokens,
} from "@/lib/storage";

interface AuthContextValue {
  status: "loading" | "authenticated" | "unauthenticated";
  user: UserProfile | null;
  signInWithAuthResponse: (response: AuthTokensResponse) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<"loading" | "authenticated" | "unauthenticated">("loading");
  const [user, setUser] = useState<UserProfile | null>(null);

  const clearLocalSession = useCallback(async () => {
    await clearAuthTokens();
    await clearPushToken();
    queryClient.clear();
    setUser(null);
    setStatus("unauthenticated");
  }, [queryClient]);

  useEffect(() => {
    const unsubscribe = apiClient.subscribeAuthExpired(() => {
      void clearLocalSession();
    });
    return unsubscribe;
  }, [clearLocalSession]);

  useEffect(() => {
    let active = true;
    const restore = async () => {
      const tokens = await getAuthTokens();
      if (!tokens) {
        if (active) {
          setStatus("unauthenticated");
        }
        return;
      }

      try {
        const profile = await apiClient.getMe();
        if (active) {
          setUser(profile);
          setStatus("authenticated");
        }
      } catch {
        await clearAuthTokens();
        if (active) {
          setUser(null);
          setStatus("unauthenticated");
        }
      }
    };

    void restore();
    return () => {
      active = false;
    };
  }, []);

  const signInWithAuthResponse = useCallback(async (response: AuthTokensResponse) => {
    await saveAuthTokens({
      accessToken: response.accessToken,
      refreshToken: response.refreshToken,
    });
    setUser(response.user);
    setStatus("authenticated");
  }, []);

  const refreshProfile = useCallback(async () => {
    const profile = await apiClient.getMe();
    setUser(profile);
  }, []);

  const signOut = useCallback(async () => {
    try {
      const tokens = await getAuthTokens();
      const pushToken = await getPushToken();
      if (pushToken) {
        await apiClient.unregisterDevice(pushToken).catch(() => undefined);
      }
      if (tokens?.refreshToken) {
        await apiClient.logout(tokens.refreshToken).catch(() => undefined);
      }
    } finally {
      await clearLocalSession();
    }
  }, [clearLocalSession]);

  return (
    <AuthContext.Provider
      value={{
        status,
        user,
        signInWithAuthResponse,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
