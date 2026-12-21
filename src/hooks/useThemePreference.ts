import { useEffect, useState } from "react";
import { ThemePreference } from "../types";

const THEME_KEY = "cp_theme_preference_v1";
const LEGACY_THEME_KEY = "cp_theme_preference";

function getSystemIsDark(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return true;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function useThemePreference() {
  const [preference, setPreference] = useState<ThemePreference>(() => {
    try {
      const raw =
        localStorage.getItem(THEME_KEY) ?? localStorage.getItem(LEGACY_THEME_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed === "dark" || parsed === "light" || parsed === "system") {
          return parsed;
        }
      }
    } catch {
      // Fallback to system
    }
    return "system";
  });

  const [systemDark, setSystemDark] = useState<boolean>(() => getSystemIsDark());

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    setSystemDark(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const resolvedTheme: "dark" | "light" =
    preference === "system" ? (systemDark ? "dark" : "light") : preference;

  useEffect(() => {
    try {
      localStorage.setItem(THEME_KEY, JSON.stringify(preference));
    } catch {
      // Ignore storage quota errors
    }
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", resolvedTheme === "dark");
    }
  }, [preference, resolvedTheme]);

  return {
    preference,
    setPreference,
    resolvedTheme,
    systemLabel: systemDark ? "Dark" : "Light",
  };
}
