import {
  Briefcase,
  Check,
  CheckSquare,
  Crown,
  Flame,
  GraduationCap,
  Lock,
  Palette,
  Sparkles,
  Timer,
  X,
} from "lucide-react";
import React, { useEffect, useState } from "react";
import {
  AI_PERSONA_PRESETS,
  AIPersonaPresetId,
  getRoleDefinition,
  getRoleVersionPreset,
  MEMBER_THEME_PACKS,
  resolveEffectiveRoleTheme,
  RoleId,
  RoleProfileState,
  RoleVersionId,
  ThemePackId,
} from "../utils/roleProfiles";
import { PWAInstallState } from "../hooks/usePWAInstall";
import { DesktopInstallButton } from "./PWAControls";

interface RoleOnboardingGateProps {
  open: boolean;
  isFirstLaunch: boolean;
  isSignedInMember: boolean;
  currentProfile: RoleProfileState;
  resolvedTheme: "dark" | "light";
  onApply: (next: RoleProfileState) => void;
  onClose?: () => void;
  onSignInToUnlock: () => void;
  pwa?: PWAInstallState;
  onOpenWindowsGuide?: () => void;
}

const ROLE_ICONS: Record<RoleId, React.ElementType> = {
  student: GraduationCap,
  worker: Briefcase,
};

export const RoleOnboardingGate: React.FC<RoleOnboardingGateProps> = ({
  open,
  isFirstLaunch,
  isSignedInMember,
  currentProfile,
  resolvedTheme,
  onApply,
  onClose,
  onSignInToUnlock,
  pwa,
  onOpenWindowsGuide,
}) => {
  const [role, setRole] = useState<RoleId>(currentProfile.role);
  const [version, setVersion] = useState<RoleVersionId>(currentProfile.version);
  const [themePack, setThemePack] = useState<ThemePackId>(
    isSignedInMember ? currentProfile.themePack : "role-basic"
  );
  const [aiExpandedContext, setAiExpandedContext] = useState<boolean>(
    currentProfile.aiExpandedContext
  );
  const [aiPersonaPreset, setAiPersonaPreset] = useState<AIPersonaPresetId>(
    currentProfile.aiPersonaPreset
  );

  useEffect(() => {
    if (!open) return;
    setRole(currentProfile.role);
    setVersion(currentProfile.version);
    setThemePack(isSignedInMember ? currentProfile.themePack : "role-basic");
    setAiExpandedContext(currentProfile.aiExpandedContext);
    setAiPersonaPreset(currentProfile.aiPersonaPreset);
  }, [open, currentProfile, isSignedInMember]);

  if (!open) return null;

  const roleDef = getRoleDefinition(role);
  const versionDef = getRoleVersionPreset(role, version);
  const previewProfile: RoleProfileState = {
    onboardingCompleted: true,
    role,
    version: versionDef.id,
    themePack: isSignedInMember ? themePack : "role-basic",
    aiExpandedContext: isSignedInMember ? aiExpandedContext : false,
    aiPersonaPreset: isSignedInMember ? aiPersonaPreset : "default",
    updatedAt: Date.now(),
  };

  // For the live preview, let guests preview locked themes visually ONLY inside the mini-card
  const visualTheme = resolveEffectiveRoleTheme(
    { ...previewProfile, themePack },
    true
  );
  const isPreviewingLockedPack = !isSignedInMember && themePack !== "role-basic";
  const previewAccent = resolvedTheme === "dark" ? visualTheme.accent : visualTheme.lightAccent;
  const previewSurfaceTint =
    resolvedTheme === "dark" ? visualTheme.surfaceTintDark : visualTheme.surfaceTintLight;

  const handleSelectRole = (nextRole: RoleId) => {
    setRole(nextRole);
    const nextDef = getRoleDefinition(nextRole);
    setVersion(nextDef.versions[0].id);
    if (!isSignedInMember) setThemePack("role-basic");
  };

  const handleConfirm = () => {
    onApply({
      onboardingCompleted: true,
      role,
      version: versionDef.id,
      themePack: isSignedInMember ? themePack : "role-basic",
      aiExpandedContext: isSignedInMember ? aiExpandedContext : false,
      aiPersonaPreset: isSignedInMember ? aiPersonaPreset : "default",
      updatedAt: Date.now(),
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="CommandPlan Role and Theme Setup"
      className={`${
        isFirstLaunch
          ? "fixed inset-0 z-50 bg-slate-50 dark:bg-[#090d16] overflow-y-auto"
          : "fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-3 sm:p-5"
      } no-print`}
      onClick={
        !isFirstLaunch && onClose
          ? (e) => {
              if (e.target === e.currentTarget) onClose();
            }
          : undefined
      }
    >
      <div
        className={`w-full ${
          isFirstLaunch
            ? "min-h-screen max-w-6xl mx-auto px-4 sm:px-8 py-8 sm:py-12 flex flex-col justify-center"
            : "max-w-5xl max-h-[92vh] overflow-y-auto cp-glass-card rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#0b101b] p-5 sm:p-7 shadow-2xl animate-panel-enter"
        }`}
      >
        {/* Top Header */}
        <div className="flex items-start justify-between gap-4 mb-6">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <Sparkles className="w-3.5 h-3.5" style={{ color: previewAccent }} />
              <span>
                {isFirstLaunch ? "Welcome to CommandPlan" : "Role & Workspace Setup"}
              </span>
              {!isSignedInMember && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-200/70 dark:bg-white/[0.06] text-[10px] text-slate-600 dark:text-slate-300">
                  <Lock className="w-2.5 h-2.5" />
                  Guest · Basic defaults
                </span>
              )}
              {isSignedInMember && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 text-[10px] text-emerald-700 dark:text-emerald-300">
                  <Crown className="w-2.5 h-2.5" />
                  Signed-In Perks Unlocked
                </span>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Tailor your workspace in 10 seconds
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              All tools, tabs, timers, flashcards, and printable tests stay available — this only sets your defaults and look.
            </p>
          </div>
          {!isFirstLaunch && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close setup"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Main 2-Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Selectors */}
          <div className="lg:col-span-7 space-y-6">
            {/* 1. Student-First Track Header + Optional Worker Toggle */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                  {React.createElement(ROLE_ICONS[role], {
                    className: "w-3.5 h-3.5",
                    style: { color: previewAccent },
                  })}
                  <span>
                    {role === "student"
                      ? "1. Choose Your Student Setup"
                      : "1. Worker Workspace (Optional)"}
                  </span>
                </p>
                <button
                  type="button"
                  onClick={() => handleSelectRole(role === "student" ? "worker" : "student")}
                  className="text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white underline-offset-2 hover:underline"
                >
                  {role === "student"
                    ? "Not a student? Switch to Worker"
                    : "← Back to Student setup"}
                </button>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {role === "student"
                  ? "CommandPlan is built student-first: exam countdowns, flashcards, Focus Shield app/site blocking, laptop alerts, and AI Tutor / Teacher."
                  : "Optional productivity setup with Top-3 non-negotiables, deep work blocks, SOP checklists, and AI Coach."}
              </p>
            </div>

            {/* 2. 3 Selectable Versions */}
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                2. Pick {roleDef.label} Version
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {roleDef.versions.map((v) => {
                  const active = versionDef.id === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setVersion(v.id)}
                      className={`p-3.5 rounded-xl border text-left transition-all flex flex-col justify-between gap-2 ${
                        active
                          ? "bg-slate-900/[0.05] dark:bg-white/[0.07] border-slate-500 dark:border-white/30"
                          : "bg-slate-50/70 dark:bg-white/[0.02] border-slate-200 dark:border-white/[0.07] hover:border-slate-300 dark:hover:border-white/15"
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-semibold text-slate-900 dark:text-white">
                            {v.label}
                          </span>
                          {active && (
                            <Check className="w-3.5 h-3.5 shrink-0" style={{ color: previewAccent }} />
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                          {v.description}
                        </p>
                      </div>
                      <span className="text-[10px] font-mono-tabular text-slate-500 dark:text-slate-400">
                        {v.badge} · {v.defaultMode} mode
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Theme Packs */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                  <Palette className="w-3.5 h-3.5" />
                  <span>3. Theme Pack</span>
                </p>
                {!isSignedInMember && (
                  <button
                    type="button"
                    onClick={onSignInToUnlock}
                    className="inline-flex items-center gap-1 text-[11px] font-medium hover:underline"
                    style={{ color: previewAccent }}
                  >
                    <Lock className="w-3 h-3" />
                    <span>Sign In to Unlock all 6 packs</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {/* Basic Role Default (Always Unlocked) */}
                <button
                  type="button"
                  onClick={() => setThemePack("role-basic")}
                  className={`p-2.5 rounded-xl border text-left transition-all ${
                    themePack === "role-basic"
                      ? "border-slate-500 dark:border-white/35 bg-slate-900/[0.04] dark:bg-white/[0.07]"
                      : "border-slate-200 dark:border-white/[0.07] bg-slate-50/70 dark:bg-white/[0.02]"
                  }`}
                >
                  <span
                    className="w-4 h-4 rounded-full block mb-1.5"
                    style={{ backgroundColor: roleDef.basicAccent }}
                  />
                  <p className="text-[11px] font-semibold text-slate-900 dark:text-white leading-tight">
                    Basic {roleDef.label}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">Free default</p>
                </button>

                {/* 6 Rich Member Theme Packs */}
                {MEMBER_THEME_PACKS.map((pack) => {
                  const active = themePack === pack.id;
                  const locked = !isSignedInMember;
                  return (
                    <button
                      key={pack.id}
                      type="button"
                      onClick={() => setThemePack(pack.id)}
                      className={`p-2.5 rounded-xl border text-left transition-all relative ${
                        active
                          ? "border-slate-500 dark:border-white/35 bg-slate-900/[0.04] dark:bg-white/[0.07]"
                          : "border-slate-200 dark:border-white/[0.07] bg-slate-50/70 dark:bg-white/[0.02] hover:border-slate-300 dark:hover:border-white/15"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span
                          className="w-4 h-4 rounded-full block"
                          style={{ backgroundColor: pack.accent }}
                        />
                        {locked && (
                          <Lock className="w-3 h-3 text-slate-400" aria-label="Locked member perk" />
                        )}
                      </div>
                      <p className="text-[11px] font-semibold text-slate-900 dark:text-white leading-tight truncate">
                        {pack.label}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">
                        {locked ? "Member perk" : "Unlocked"}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4. AI Tutor / Teacher & Coach Perks */}
            <div className="p-4 rounded-xl bg-slate-50/80 dark:bg-white/[0.025] border border-slate-200 dark:border-white/[0.07] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" style={{ color: previewAccent }} />
                  <span>AI Tutor / Teacher &amp; Coach Perks</span>
                </p>
                {!isSignedInMember && (
                  <button
                    type="button"
                    onClick={onSignInToUnlock}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold text-slate-950"
                    style={{ backgroundColor: roleDef.basicAccent }}
                  >
                    <Lock className="w-3 h-3" />
                    <span>Sign In to Unlock</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label
                  className={`flex items-start gap-2 ${
                    isSignedInMember ? "cursor-pointer text-slate-700 dark:text-slate-200" : "opacity-60 text-slate-500"
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={!isSignedInMember}
                    checked={isSignedInMember ? aiExpandedContext : false}
                    onChange={(e) => setAiExpandedContext(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    <strong className="font-medium block">Expanded Live Context</strong>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Deeper exam, flashcard, homework, schedule, and streak injection in every AI prompt.
                    </span>
                  </span>
                </label>

                <div className={isSignedInMember ? "" : "opacity-60"}>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Custom Persona Preset {isSignedInMember ? "" : "(Locked)"}
                  </label>
                  <select
                    disabled={!isSignedInMember}
                    value={isSignedInMember ? aiPersonaPreset : "default"}
                    onChange={(e) => setAiPersonaPreset(e.target.value as AIPersonaPresetId)}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-[#090d16] border border-slate-300 dark:border-white/[0.1] text-slate-900 dark:text-white disabled:opacity-70"
                  >
                    {AI_PERSONA_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {!isSignedInMember && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Guests get standard AI responses, 1 basic {roleDef.label} theme, and local-only storage. Saved study/coaching prompts unlock when signed in.
                </p>
              )}
            </div>
          </div>

          {/* Right: Live Mini-Preview Card */}
          <div className="lg:col-span-5 lg:sticky lg:top-6 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Live Workspace Preview
            </p>

            <div
              className="rounded-2xl border border-slate-200 dark:border-white/[0.1] overflow-hidden shadow-xl transition-colors"
              style={{
                backgroundColor:
                  resolvedTheme === "dark" ? "#0d1321" : "#ffffff",
                backgroundImage:
                  previewSurfaceTint && previewSurfaceTint !== "transparent"
                    ? `radial-gradient(circle at top right, ${previewSurfaceTint}, transparent 68%)`
                    : undefined,
              }}
            >
              {/* Mini header */}
              <div className="px-4 py-3 border-b border-slate-200/80 dark:border-white/[0.06] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: previewAccent }}
                  />
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    CommandPlan
                  </span>
                </div>
                <span
                  className="text-[10px] font-medium px-2 py-0.5 rounded-md text-slate-950"
                  style={{ backgroundColor: previewAccent }}
                >
                  {roleDef.shortLabel} · {versionDef.label}
                </span>
              </div>

              {/* Mini greeting */}
              <div className="p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {versionDef.tagline}
                    </p>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                      Ready to execute
                    </h3>
                  </div>
                  <div className="flex items-center gap-1 text-[11px] font-mono-tabular text-amber-500 shrink-0">
                    <Flame className="w-3.5 h-3.5" />
                    <span>{isSignedInMember ? "1.25× XP" : "1.0× XP"}</span>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Timer className="w-3 h-3" />
                      Default Sprint: {versionDef.defaultFocusMinutes} min
                    </span>
                    <span className="font-mono-tabular">67%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-white/[0.08] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: "67%", backgroundColor: previewAccent }}
                    />
                  </div>
                </div>

                {/* Sample Checklist */}
                <div className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-white/[0.06]">
                  <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5">
                    <CheckSquare className="w-3 h-3" style={{ color: previewAccent }} />
                    <span>{versionDef.checklistHeading}</span>
                  </p>
                  <ul className="space-y-1.5">
                    {versionDef.sampleTasks.map((task, idx) => (
                      <li
                        key={task}
                        className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300"
                      >
                        <span
                          className={`w-3.5 h-3.5 rounded border shrink-0 flex items-center justify-center ${
                            idx === 0 ? "border-transparent text-slate-950" : "border-slate-400/60"
                          }`}
                          style={idx === 0 ? { backgroundColor: previewAccent } : undefined}
                        >
                          {idx === 0 && <Check className="w-2.5 h-2.5" />}
                        </span>
                        <span className={idx === 0 ? "line-through opacity-60" : ""}>{task}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Power Widgets Preview */}
                <div className="pt-2.5 border-t border-slate-200/70 dark:border-white/[0.06] space-y-1.5">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Power widgets · Default AI: {roleDef.aiLabel}
                  </p>
                  <p className="text-[11px] text-slate-800 dark:text-slate-200 leading-relaxed">
                    {versionDef.powerWidgets.join(" · ")}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">
                    Quick-add tags: {versionDef.quickAddTags.join(" / ")}
                  </p>
                </div>

                {/* Theme & Perk Summary Footer */}
                <div className="pt-3 border-t border-slate-200/70 dark:border-white/[0.06] flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Theme: {visualTheme.label}</span>
                  <span>
                    AI:{" "}
                    {isSignedInMember
                      ? AI_PERSONA_PRESETS.find((p) => p.id === aiPersonaPreset)?.label
                      : "Standard"}
                  </span>
                </div>

                {isPreviewingLockedPack && (
                  <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/25 flex items-center justify-between gap-2 text-[11px] text-amber-700 dark:text-amber-300">
                    <span className="inline-flex items-center gap-1.5">
                      <Lock className="w-3 h-3 shrink-0" />
                      <span>Previewing member theme — Guests use Basic {roleDef.label}.</span>
                    </span>
                    <button
                      type="button"
                      onClick={onSignInToUnlock}
                      className="font-semibold underline shrink-0"
                    >
                      Sign In
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Actions */}
        <div className="mt-7 pt-5 border-t border-slate-200 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {isSignedInMember
              ? "Your role, version, rich CSS theme, and AI perks save automatically without wiping any data."
              : "Guest mode keeps 1 basic default theme per role, standard AI, and local-only storage."}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {pwa && (
              <DesktopInstallButton
                pwa={pwa}
                onOpenWindowsGuide={onOpenWindowsGuide}
              />
            )}
            {!isSignedInMember && (
              <button
                type="button"
                onClick={onSignInToUnlock}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-medium border border-slate-300 dark:border-white/[0.15] text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
              >
                <Crown className="w-3.5 h-3.5 text-amber-500" />
                <span>Sign In to Unlock</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleConfirm}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold text-slate-950 hover:opacity-90 transition-opacity"
              style={{
                backgroundColor: isSignedInMember
                  ? previewAccent
                  : resolvedTheme === "dark"
                    ? roleDef.basicAccent
                    : roleDef.basicLightAccent,
              }}
            >
              <span>
                {isSignedInMember
                  ? isFirstLaunch
                    ? "Enter CommandPlan"
                    : "Save Workspace Setup"
                  : isFirstLaunch
                    ? "Continue without signing in"
                    : "Apply Guest Defaults"}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
