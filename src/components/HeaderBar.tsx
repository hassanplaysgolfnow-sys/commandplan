import {
  Bell,
  BellOff,
  BellRing,
  Crown,
  Download,
  LogOut,
  Menu,
  Monitor,
  Moon,
  Search,
  Settings,
  Shield,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
} from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import { ActiveSession, MODES, ModeId, ThemePreference } from "../types";

interface HeaderBarProps {
  accentColor: string;
  textAccentColor: string;
  activeMode: ModeId;
  onSelectMode: (mode: ModeId) => void;
  session: ActiveSession;
  onSignOut: () => void;
  muted: boolean;
  onToggleMute: () => void;
  notificationPermission: NotificationPermission | "unsupported";
  onRequestNotifications: () => void;
  onTestAlert: () => void;
  aiPanelOpen: boolean;
  onToggleAiPanel: () => void;
  onOpenCommandPalette: () => void;
  onOpenMobileMenu: () => void;
  onOpenSoundSettings: () => void;
  onOpenExportSchedule: () => void;
  onOpenShield: () => void;
  onOpenPerks: () => void;
  onGoHome: () => void;
  shieldActive: boolean;
  themePreference: ThemePreference;
  onChangeTheme: (pref: ThemePreference) => void;
  showInstallButton?: boolean;
  onInstallApp?: () => void;
  onOpenWindowsDownload?: () => void;
  onOpenRoleSetup?: () => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  accentColor,
  textAccentColor,
  activeMode,
  onSelectMode,
  session,
  onSignOut,
  muted,
  onToggleMute,
  notificationPermission,
  onRequestNotifications,
  onTestAlert,
  aiPanelOpen,
  onToggleAiPanel,
  onOpenCommandPalette,
  onOpenMobileMenu,
  onOpenSoundSettings,
  onOpenExportSchedule,
  onOpenShield,
  onOpenPerks,
  onGoHome,
  shieldActive,
  themePreference,
  onChangeTheme,
  showInstallButton = false,
  onInstallApp,
  onOpenWindowsDownload,
  onOpenRoleSetup,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, [menuOpen]);

  const initials = (session.displayName || "U")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");

  const notifTitle =
    notificationPermission === "granted"
      ? "Notifications active — click to send test alert"
      : notificationPermission === "denied"
        ? "Notifications blocked in browser settings"
        : notificationPermission === "unsupported"
          ? "In-app alerts active"
          : "Enable desktop notifications";

  return (
    <header className="h-14 border-b border-slate-200/80 dark:border-white/[0.06] bg-white/85 dark:bg-[#090d16]/85 backdrop-blur-md sticky top-0 z-30 no-print">
      <div className="h-full max-w-[1440px] mx-auto px-4 sm:px-6 flex items-center justify-between gap-4">
        {/* Zone 1: Logo */}
        <div className="flex items-center gap-2.5 min-w-0 shrink-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors shrink-0"
          >
            <Menu className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onGoHome}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-none"
          >
            <span
              className="w-5 h-5 rounded-md flex items-center justify-center bg-slate-900 dark:bg-white/[0.06] border border-slate-200 dark:border-white/[0.1] shrink-0"
              aria-hidden="true"
            >
              <span
                className="w-2 h-2 rounded-xs"
                style={{ backgroundColor: accentColor }}
              />
            </span>
            <span className="text-sm font-semibold tracking-tight text-slate-900 dark:text-white">
              CommandPlan
            </span>
          </button>
        </div>

        {/* Zone 2: Active Mode Switcher pill */}
        <nav
          aria-label="Active mode switcher"
          className="hidden md:inline-flex items-center p-0.5 rounded-full bg-slate-100 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.06] shrink-0"
        >
          {MODES.map((m) => {
            const active = m.id === activeMode;
            const label =
              m.id === "daily"
                ? "Daily"
                : m.id === "school"
                  ? "School"
                  : m.id === "fitness"
                    ? "Fitness"
                    : m.id === "projects"
                      ? "Projects"
                      : "Focus";
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelectMode(m.id)}
                className={`px-3 py-1 text-xs font-medium rounded-full transition-colors duration-150 whitespace-nowrap shrink-0 ${
                  active
                    ? "text-slate-950 font-semibold"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
                style={active ? { backgroundColor: accentColor } : undefined}
              >
                {label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Ctrl+K + Notification icon + Profile Avatar dropdown */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenCommandPalette}
            aria-label="Open Command Palette"
            className="inline-flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200/80 dark:border-white/[0.06] bg-transparent hover:bg-slate-100 dark:hover:bg-white/[0.05] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Search className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Search</span>
            <kbd className="font-mono-tabular text-[10px] text-slate-400 dark:text-slate-500">
              Ctrl+K
            </kbd>
          </button>

          <button
            type="button"
            onClick={
              notificationPermission === "granted" ? onTestAlert : onRequestNotifications
            }
            disabled={notificationPermission === "unsupported"}
            aria-label={notifTitle}
            title={notifTitle}
            className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.05] transition-colors disabled:opacity-40 shrink-0"
          >
            {notificationPermission === "granted" ? (
              <BellRing className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            ) : notificationPermission === "denied" ? (
              <BellOff className="w-4 h-4 text-rose-500" />
            ) : (
              <Bell className="w-4 h-4" />
            )}
          </button>

          {/* Profile Avatar & Settings Dropdown */}
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label="Open profile and settings menu"
              className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold border border-slate-200 dark:border-white/[0.1] bg-slate-100 dark:bg-white/[0.06] text-slate-800 dark:text-slate-100 hover:border-slate-300 dark:hover:border-white/20 transition-colors shrink-0"
            >
              {initials || "U"}
            </button>

            {menuOpen && (
              <div
                role="menu"
                aria-label="Profile and settings"
                className="absolute right-0 mt-2 w-64 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0f1523] shadow-xl py-1.5 z-50 animate-panel-enter"
              >
                {/* Profile summary */}
                <div className="px-3.5 py-2.5 border-b border-slate-200/80 dark:border-white/[0.06]">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {session.displayName}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {session.isGuest ? "Guest workspace" : session.email || "Signed-in member"}
                  </p>
                </div>

                {/* Quick mode switcher for small mobile screens */}
                <div className="md:hidden px-3 py-2 border-b border-slate-200/80 dark:border-white/[0.06]">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-1.5">Mode</p>
                  <div className="flex flex-wrap gap-1">
                    {MODES.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          onSelectMode(m.id);
                          setMenuOpen(false);
                        }}
                        className={`px-2 py-1 text-[11px] rounded-md font-medium ${
                          m.id === activeMode
                            ? "text-slate-950 font-semibold"
                            : "bg-slate-100 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300"
                        }`}
                        style={m.id === activeMode ? { backgroundColor: accentColor } : undefined}
                      >
                        {m.label.split(" ")[0]}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Primary workspace shortcuts */}
                <div className="py-1 border-b border-slate-200/80 dark:border-white/[0.06]">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onToggleAiPanel();
                      setMenuOpen(false);
                    }}
                    className="w-full px-3.5 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.05] flex items-center justify-between gap-2 transition-colors"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Sparkles className="w-3.5 h-3.5" style={{ color: textAccentColor }} />
                      <span>{aiPanelOpen ? "Hide AI Assistant" : "Open AI Assistant"}</span>
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onOpenShield();
                      setMenuOpen(false);
                    }}
                    className="w-full px-3.5 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.05] flex items-center justify-between gap-2 transition-colors"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Shield className="w-3.5 h-3.5 text-slate-400" />
                      <span>Focus Shield</span>
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {shieldActive ? "On" : "Standby"}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onOpenPerks();
                      setMenuOpen(false);
                    }}
                    className="w-full px-3.5 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.05] flex items-center justify-between gap-2 transition-colors"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Crown className="w-3.5 h-3.5 text-slate-400" />
                      <span>{session.isGuest ? "Member Perks" : "Themes & Perks"}</span>
                    </span>
                  </button>
                </div>

                {/* Audio, Alerts, Backup, Export */}
                <div className="py-1 border-b border-slate-200/80 dark:border-white/[0.06]">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onToggleMute();
                    }}
                    className="w-full px-3.5 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.05] flex items-center justify-between gap-2 transition-colors"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      {muted ? (
                        <VolumeX className="w-3.5 h-3.5 text-rose-500" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5 text-slate-400" />
                      )}
                      <span>{muted ? "Unmute Sounds" : "Mute Sounds"}</span>
                    </span>
                    <span className="text-[11px] text-slate-400">{muted ? "Muted" : "On"}</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onTestAlert();
                      setMenuOpen(false);
                    }}
                    className="w-full px-3.5 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.05] flex items-center gap-2.5 transition-colors"
                  >
                    <BellRing className="w-3.5 h-3.5 text-slate-400" />
                    <span>Test Alert</span>
                  </button>

                  {onOpenRoleSetup && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onOpenRoleSetup();
                        setMenuOpen(false);
                      }}
                      className="w-full px-3.5 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.05] flex items-center gap-2.5 transition-colors"
                    >
                      <Sparkles className="w-3.5 h-3.5" style={{ color: textAccentColor }} />
                      <span>Role &amp; Theme Setup</span>
                    </button>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onOpenSoundSettings();
                      setMenuOpen(false);
                    }}
                    className="w-full px-3.5 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.05] flex items-center gap-2.5 transition-colors"
                  >
                    <Settings className="w-3.5 h-3.5 text-slate-400" />
                    <span>Sound &amp; Backup</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onOpenExportSchedule();
                      setMenuOpen(false);
                    }}
                    className="w-full px-3.5 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.05] flex items-center gap-2.5 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5 text-slate-400" />
                    <span>Export PDF / Calendar</span>
                  </button>

                  {onOpenWindowsDownload && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onOpenWindowsDownload();
                        setMenuOpen(false);
                      }}
                      className="w-full px-3.5 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.05] flex items-center gap-2.5 transition-colors"
                    >
                      <Monitor className="w-3.5 h-3.5" style={{ color: textAccentColor }} />
                      <span>Download for Windows</span>
                    </button>
                  )}

                  {showInstallButton && onInstallApp && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onInstallApp();
                        setMenuOpen(false);
                      }}
                      className="w-full px-3.5 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.05] flex items-center gap-2.5 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" style={{ color: textAccentColor }} />
                      <span>Download for Windows / Desktop</span>
                    </button>
                  )}
                </div>

                {/* Appearance toggle */}
                <div className="px-3.5 py-2 border-b border-slate-200/80 dark:border-white/[0.06]">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-1.5">Appearance</p>
                  <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-white/[0.04]">
                    {(
                      [
                        { id: "light", label: "Light", icon: Sun },
                        { id: "dark", label: "Dark", icon: Moon },
                        { id: "system", label: "Auto", icon: Monitor },
                      ] as const
                    ).map((opt) => {
                      const Icon = opt.icon;
                      const active = themePreference === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChangeTheme(opt.id)}
                          className={`inline-flex items-center justify-center gap-1 py-1 text-[11px] font-medium rounded-md transition-colors ${
                            active
                              ? "bg-white dark:bg-white/[0.1] text-slate-900 dark:text-white shadow-xs"
                              : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                          }`}
                        >
                          <Icon className="w-3 h-3" />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Sign In / Sign Out */}
                <div className="pt-1">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onSignOut();
                    }}
                    className="w-full px-3.5 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.05] flex items-center gap-2.5 transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5 text-slate-400" />
                    <span>{session.isGuest ? "Sign In" : "Sign Out"}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
