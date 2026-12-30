import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useAuth } from "@/context/AuthContext";
import { getErrorMessage } from "@/lib/api";
import { usersApi } from "@/lib/services";
import {
  applyTheme,
  applyAppearance,
  DEFAULT_THEME,
  isThemeId,
  normalizeFontScale,
  type ThemeId,
} from "@/lib/themes";

type ThemeContextValue = {
  theme: ThemeId;
  setTheme: (theme: ThemeId) => void;
  fontScale: number;
  setFontScale: (fontScale: number) => void;
  textColor: string;
  setTextColor: (textColor: string) => void;
  appearanceReady: boolean;
  appearanceLoading: boolean;
  appearanceSaving: boolean;
  appearanceError: string;
  retryAppearance: () => void;
};

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const [themeState, setThemeState] = useState<ThemeId>(DEFAULT_THEME);
  const [fontScaleState, setFontScaleState] = useState(1);
  const [textColorState, setTextColorState] = useState("");
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  const [appearanceLoading, setAppearanceLoading] = useState(false);
  const [appearanceSaving, setAppearanceSaving] = useState(false);
  const [appearanceError, setAppearanceError] = useState("");
  const [dirty, setDirty] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saveAttempt, setSaveAttempt] = useState(0);
  const revision = useRef(0);
  const activeUserId = useRef<string | null>(null);
  const pendingSaves = useRef(0);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    if (authLoading) return;

    const userId = user?.id ?? null;
    activeUserId.current = userId;
    revision.current += 1;
    setLoadedUserId(null);
    setDirty(false);
    setAppearanceError("");

    if (!userId) {
      setAppearanceLoading(false);
      setAppearanceSaving(false);
      setThemeState(DEFAULT_THEME);
      setFontScaleState(1);
      setTextColorState("");
      return;
    }

    let cancelled = false;
    setAppearanceLoading(true);
    setAppearanceSaving(false);
    setThemeState(DEFAULT_THEME);
    setFontScaleState(1);
    setTextColorState("");

    usersApi
      .appearance()
      .then((settings) => {
        if (cancelled) return;
        setThemeState(isThemeId(settings.theme) ? settings.theme : DEFAULT_THEME);
        setFontScaleState(normalizeFontScale(settings.font_scale));
        setTextColorState(
          settings.text_color && /^#[0-9a-f]{6}$/i.test(settings.text_color)
            ? settings.text_color
            : "",
        );
        setLoadedUserId(userId);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setAppearanceError(
          getErrorMessage(error, "Your appearance preferences could not be loaded."),
        );
      })
      .finally(() => {
        if (!cancelled) setAppearanceLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authLoading, user?.id, loadAttempt]);

  useEffect(() => {
    if (
      !user ||
      loadedUserId !== user.id ||
      appearanceLoading ||
      !dirty
    ) {
      return;
    }

    const userId = user.id;
    const savedRevision = revision.current;
    const settings = {
      theme: themeState,
      font_scale: fontScaleState,
      text_color: textColorState || null,
    };

    const timer = window.setTimeout(() => {
      pendingSaves.current += 1;
      setAppearanceSaving(true);

      const save = saveQueue.current.then(() => usersApi.updateAppearance(settings));
      saveQueue.current = save.then(
        () => undefined,
        () => undefined,
      );

      save
        .then(() => {
          if (
            activeUserId.current === userId &&
            revision.current === savedRevision
          ) {
            setDirty(false);
            setAppearanceError("");
          }
        })
        .catch((error: unknown) => {
          if (
            activeUserId.current === userId &&
            revision.current === savedRevision
          ) {
            setAppearanceError(
              getErrorMessage(error, "Your appearance preferences could not be saved."),
            );
          }
        })
        .finally(() => {
          pendingSaves.current -= 1;
          if (activeUserId.current === userId) {
            setAppearanceSaving(pendingSaves.current > 0);
          }
        });
    }, 400);

    return () => window.clearTimeout(timer);
  }, [
    user?.id,
    loadedUserId,
    appearanceLoading,
    dirty,
    themeState,
    fontScaleState,
    textColorState,
    saveAttempt,
  ]);

  const activeTheme =
    user && loadedUserId === user.id ? themeState : DEFAULT_THEME;
  const activeFontScale =
    user && loadedUserId === user.id ? fontScaleState : 1;
  const activeTextColor =
    user && loadedUserId === user.id ? textColorState : "";
  const appearanceReady = !user || loadedUserId === user.id;

  useEffect(() => {
    applyTheme(activeTheme);
  }, [activeTheme]);

  useEffect(() => {
    applyAppearance(activeFontScale, activeTextColor);
  }, [activeFontScale, activeTextColor]);

  const markDirty = useCallback(() => {
    revision.current += 1;
    setDirty(true);
    setAppearanceError("");
  }, []);

  const setTheme = useCallback(
    (next: ThemeId) => {
      setThemeState(next);
      markDirty();
    },
    [markDirty],
  );

  const setFontScale = useCallback(
    (next: number) => {
      setFontScaleState(normalizeFontScale(next));
      markDirty();
    },
    [markDirty],
  );

  const setTextColor = useCallback(
    (next: string) => {
      setTextColorState(/^#[0-9a-f]{6}$/i.test(next) ? next : "");
      markDirty();
    },
    [markDirty],
  );

  const retryAppearance = useCallback(() => {
    if (user && loadedUserId === user.id) setSaveAttempt((attempt) => attempt + 1);
    else setLoadAttempt((attempt) => attempt + 1);
  }, [loadedUserId, user?.id]);

  const value = useMemo(
    () => ({
      theme: activeTheme,
      setTheme,
      fontScale: activeFontScale,
      setFontScale,
      textColor: activeTextColor,
      setTextColor,
      appearanceReady,
      appearanceLoading,
      appearanceSaving: appearanceSaving || dirty,
      appearanceError,
      retryAppearance,
    }),
    [
      activeTheme,
      setTheme,
      activeFontScale,
      setFontScale,
      activeTextColor,
      setTextColor,
      appearanceReady,
      appearanceLoading,
      appearanceSaving,
      dirty,
      appearanceError,
      retryAppearance,
    ],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    return {
      theme: DEFAULT_THEME,
      setTheme: () => undefined,
      fontScale: 1,
      setFontScale: () => undefined,
      textColor: "",
      setTextColor: () => undefined,
      appearanceReady: true,
      appearanceLoading: false,
      appearanceSaving: false,
      appearanceError: "",
      retryAppearance: () => undefined,
    };
  }
  return ctx;
}
