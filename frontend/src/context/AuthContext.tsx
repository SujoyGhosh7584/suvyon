import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { isAxiosError } from "axios";
import { useQueryClient } from "@tanstack/react-query";
import { clearTokens, getAccessToken, getRefreshToken, setTokens } from "@/lib/api";
import { useWorkspace } from "@/context/WorkspaceContext";
import { authApi, usersApi } from "@/lib/services";
import type { User } from "@/types/api";

type AuthContextValue = {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (
    fullName: string,
    email: string,
    password: string,
    emailVerificationRequired: boolean,
  ) => Promise<User>;
  beginGuestTrial: () => Promise<void>;
  logout: () => Promise<void>;
  acceptOAuth: (accessToken: string, refreshToken: string) => Promise<void>;
  deleteAccount: () => Promise<void>;
  refreshUser: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const queryClient = useQueryClient();
  const { setWorkspaceId } = useWorkspace();

  const refreshUser = useCallback(async () => {
    if (!getAccessToken()) {
      setUser(null);
      return;
    }
    const me = await usersApi.me();
    if (me.is_guest) {
      const accessToken = getAccessToken();
      const refreshToken = getRefreshToken();
      if (accessToken && refreshToken) setTokens(accessToken, refreshToken, true);
    }
    setUser(me);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        await refreshUser();
      } catch {
        clearTokens();
        setUser(null);
        setWorkspaceId(null);
        queryClient.clear();
      } finally {
        setLoading(false);
      }
    })();
  }, [refreshUser]);

  useEffect(() => {
    if (!user?.is_guest) return;

    const heartbeat = () => {
      void authApi.guestHeartbeat().catch((error: unknown) => {
        if (
          isAxiosError(error) &&
          (error.response?.status === 401 || error.response?.status === 403)
        ) {
          clearTokens();
          setUser(null);
          setWorkspaceId(null);
          queryClient.clear();
          return;
        }
        console.warn("Guest session heartbeat failed; inactivity cleanup may end this session.");
      });
    };
    heartbeat();
    const interval = window.setInterval(heartbeat, 2 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, [queryClient, setWorkspaceId, user?.id, user?.is_guest]);

  const login = useCallback(async (email: string, password: string) => {
    const tokens = await authApi.login(email, password);
    setTokens(tokens.access_token, tokens.refresh_token);
    setWorkspaceId(null);
    queryClient.clear();
    await refreshUser();
  }, [queryClient, refreshUser, setWorkspaceId]);

  const register = useCallback(
    async (
      fullName: string,
      email: string,
      password: string,
      emailVerificationRequired: boolean,
    ) => {
      const created = await authApi.register({
        full_name: fullName,
        email,
        password,
        email_verification_required: emailVerificationRequired,
      });
      await login(email, password);
      return created;
    },
    [login],
  );

  const beginGuestTrial = useCallback(async () => {
    const tokens = await authApi.guestTrial();
    setTokens(tokens.access_token, tokens.refresh_token, true);
    setWorkspaceId(null);
    queryClient.clear();
    await refreshUser();
  }, [queryClient, refreshUser, setWorkspaceId]);

  const logout = useCallback(async () => {
    if (user?.is_guest) {
      await authApi.endGuestTrial();
    } else {
      try {
        await authApi.logout();
      } catch {
        // ignore network logout failures for regular accounts
      }
    }
    clearTokens();
    setUser(null);
    setWorkspaceId(null);
    queryClient.clear();
  }, [queryClient, setWorkspaceId, user]);

  const acceptOAuth = useCallback(async (accessToken: string, refreshToken: string) => {
    setTokens(accessToken, refreshToken);
    setWorkspaceId(null);
    queryClient.clear();
    await refreshUser();
  }, [queryClient, refreshUser, setWorkspaceId]);

  const deleteAccount = useCallback(async () => {
    await usersApi.deleteMe();
    clearTokens();
    setUser(null);
    setWorkspaceId(null);
    queryClient.clear();
  }, [queryClient, setWorkspaceId]);

  const value = useMemo(
    () => ({
      user,
      loading,
      login,
      register,
      beginGuestTrial,
      logout,
      acceptOAuth,
      deleteAccount,
      refreshUser,
    }),
    [user, loading, login, register, beginGuestTrial, logout, acceptOAuth, deleteAccount, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
