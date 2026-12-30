import axios, { type AxiosError, type InternalAxiosRequestConfig } from "axios";

const API_BASE =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, "") || "/api/v1";

export function apiUrl(path: string) {
  return `${API_BASE}${path.startsWith("/") ? path : `/${path}`}`;
}

export const TOKEN_KEYS = {
  access: "suvyon_access_token",
  refresh: "suvyon_refresh_token",
} as const;

export function getAccessToken() {
  return sessionStorage.getItem(TOKEN_KEYS.access) || localStorage.getItem(TOKEN_KEYS.access);
}

export function getRefreshToken() {
  return sessionStorage.getItem(TOKEN_KEYS.refresh) || localStorage.getItem(TOKEN_KEYS.refresh);
}

export function setTokens(access: string, refresh: string, sessionOnly = false) {
  clearTokens();
  const storage = sessionOnly ? sessionStorage : localStorage;
  storage.setItem(TOKEN_KEYS.access, access);
  storage.setItem(TOKEN_KEYS.refresh, refresh);
}

export function clearTokens() {
  localStorage.removeItem(TOKEN_KEYS.access);
  localStorage.removeItem(TOKEN_KEYS.refresh);
  sessionStorage.removeItem(TOKEN_KEYS.access);
  sessionStorage.removeItem(TOKEN_KEYS.refresh);
}

export const api = axios.create({
  baseURL: API_BASE,
  timeout: 120_000,
});

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = getAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let refreshing: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  const sessionOnly = sessionStorage.getItem(TOKEN_KEYS.refresh) !== null;
  const refresh = getRefreshToken();
  if (!refresh) return null;
  try {
    const { data } = await axios.post(`${API_BASE}/auth/refresh`, {
      refresh_token: refresh,
    });
    setTokens(data.access_token, data.refresh_token, sessionOnly);
    return data.access_token as string;
  } catch {
    clearTokens();
    return null;
  }
}

export async function authenticatedFetch(
  input: RequestInfo | URL,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  const token = getAccessToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  let response = await fetch(input, { ...init, headers });
  if (response.status !== 401) return response;

  const refreshed = await refreshAccessToken();
  if (!refreshed) {
    if (window.location.pathname !== "/login") window.location.href = "/login";
    throw new Error("Your session has expired. Please sign in again.");
  }

  headers.set("Authorization", `Bearer ${refreshed}`);
  response = await fetch(input, { ...init, headers });
  return response;
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as InternalAxiosRequestConfig & {
      _retry?: boolean;
    };
    if (error.response?.status === 401 && original && !original._retry) {
      original._retry = true;
      refreshing ??= refreshAccessToken().finally(() => {
        refreshing = null;
      });
      const token = await refreshing;
      if (token) {
        original.headers.Authorization = `Bearer ${token}`;
        return api(original);
      }
      if (window.location.pathname !== "/login") {
        window.location.href = "/login";
      }
    }
    return Promise.reject(error);
  },
);

export function getErrorMessage(error: unknown, fallback = "Something went wrong.") {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail)) {
      return detail.map((d) => d.msg || JSON.stringify(d)).join(", ");
    }
    const message = error.message || fallback;
    if (!error.response && /network error/i.test(message)) {
      return "The API request did not finish (timeout or connection dropped). Please retry.";
    }
    return message;
  }
  if (error instanceof Error) return error.message;
  return fallback;
}
