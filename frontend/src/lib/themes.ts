export const THEMES = [
  { id: "midnight", label: "Midnight", hint: "Deep indigo night" },
  { id: "dawn", label: "Dawn", hint: "Soft lavender light" },
  { id: "ocean", label: "Ocean", hint: "Teal and cyan" },
  { id: "forest", label: "Forest", hint: "Moss and pine" },
  { id: "ember", label: "Ember", hint: "Warm amber glow" },
  { id: "aurora", label: "Aurora", hint: "Arctic blue and violet" },
  { id: "orchid", label: "Orchid", hint: "Electric lilac and rose" },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];

export const DEFAULT_THEME: ThemeId = "midnight";

export function normalizeFontScale(value: number): number {
  return Math.min(1.3, Math.max(0.85, Math.round(value * 20) / 20));
}

export function isThemeId(value: string | null): value is ThemeId {
  return THEMES.some((theme) => theme.id === value);
}

export function applyTheme(theme: ThemeId) {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme === "dawn" ? "light" : "dark";
  document.querySelector('meta[name="theme-color"]')?.setAttribute(
    "content",
    getComputedStyle(document.documentElement).getPropertyValue("--app-chrome").trim() || "#101629",
  );
}

export function applyAppearance(fontScale: number, textColor: string) {
  document.documentElement.style.fontSize = `${normalizeFontScale(fontScale) * 100}%`;
  if (textColor) {
    document.documentElement.dataset.customTextColor = "true";
    document.documentElement.style.setProperty("--user-text-color", textColor);
  } else {
    delete document.documentElement.dataset.customTextColor;
    document.documentElement.style.removeProperty("--user-text-color");
  }
}
