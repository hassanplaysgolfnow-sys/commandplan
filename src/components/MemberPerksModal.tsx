import {
  Check,
  Cloud,
  Crown,
  Gift,
  Lock,
  Palette,
  Shield,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import React from "react";
import { ActiveSession, MemberAccentId, MomentumState } from "../types";
import {
  hasMonthlyStreakFreezeAvailable,
  MEMBER_ACCENT_THEMES,
  MEMBER_WELCOME_XP,
  MEMBER_XP_MULTIPLIER,
} from "../utils/memberPerks";

interface MemberPerksModalProps {
  open: boolean;
  onClose: () => void;
  session: ActiveSession;
  momentum: MomentumState;
  memberAccentId: MemberAccentId;
  onSelectAccent: (accentId: MemberAccentId) => void;
  onClaimWelcomeBonus: () => void;
  onGoToSignIn: () => void;
  accentColor: string;
  textAccentColor: string;
  resolvedTheme: "dark" | "light";
}

export const MemberPerksModal: React.FC<MemberPerksModalProps> = ({
  open,
  onClose,
  session,
  momentum,
  memberAccentId,
  onSelectAccent,
  onClaimWelcomeBonus,
  onGoToSignIn,
  accentColor,
  textAccentColor,
  resolvedTheme,
}) => {
  if (!open) return null;

  const isMember = !session.isGuest;
  const freezeReady = hasMonthlyStreakFreezeAvailable(momentum, isMember);
  const bonusClaimed = Boolean(momentum.welcomeBonusClaimed);

  const perkRows = [
    {
      icon: Cloud,
      title: "Cloud Sync Across Devices",
      detail: "Tasks, schedules, exams, alarms, flashcards, and notes stay synced securely.",
      status: isMember ? "Active" : "Sign in to unlock",
      active: isMember,
    },
    {
      icon: Zap,
      title: `${MEMBER_XP_MULTIPLIER}× Member XP Boost`,
      detail: "Earn 25% bonus XP on every completed task and Focus Sprint to level up faster.",
      status: isMember ? "Active" : "Guest rate: 1.0×",
      active: isMember,
    },
    {
      icon: Shield,
      title: "1 Free Monthly Streak Freeze",
      detail: "Miss a single day without losing your streak — automatically refills every month.",
      status: !isMember
        ? "Sign in to unlock"
        : freezeReady
          ? "1/1 Ready"
          : "Used · Refills next month",
      active: isMember && freezeReady,
    },
    {
      icon: Gift,
      title: `+${MEMBER_WELCOME_XP} Welcome Bonus XP`,
      detail: "Instant one-time XP boost to jumpstart Level 2 on your signed-in account.",
      status: !isMember
        ? "Sign in to claim"
        : bonusClaimed
          ? "Claimed"
          : "Ready to claim",
      active: isMember,
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Member Perks"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs no-print"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto cp-glass-card rounded-2xl border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#0c121e] shadow-2xl animate-panel-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-200 dark:border-white/[0.08] flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Crown className="w-4 h-4 shrink-0" style={{ color: textAccentColor }} />
              <span
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: textAccentColor }}
              >
                {isMember ? "Signed-In Member Perks" : "Unlock Member Perks"}
              </span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {isMember ? `Welcome, ${session.displayName}` : "Get more when you sign in"}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {isMember
                ? `${session.authProvider === "google" ? "Google" : "Email"} account${
                    session.emailVerified ? " · Verified" : ""
                  } · All member perks are unlocked on this profile.`
                : "Signing in is free and immediately unlocks cloud sync, XP boosts, streak protection, and custom themes."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Member Perks"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.08] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Perks List */}
        <div className="p-6 space-y-5">
          <div className="divide-y divide-slate-200 dark:divide-white/[0.08] border border-slate-200 dark:border-white/[0.08] rounded-xl overflow-hidden bg-slate-50/70 dark:bg-[#090d16]/60">
            {perkRows.map((perk) => {
              const Icon = perk.icon;
              return (
                <div
                  key={perk.title}
                  className="px-4 py-3.5 flex items-start justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#111827] shrink-0 mt-0.5"
                    >
                      <Icon
                        className="w-4 h-4"
                        style={{ color: perk.active ? textAccentColor : undefined }}
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">
                        {perk.title}
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                        {perk.detail}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right pt-0.5">
                    {isMember && perk.title.includes("Welcome Bonus") && !bonusClaimed ? (
                      <button
                        type="button"
                        onClick={onClaimWelcomeBonus}
                        className="px-2.5 py-1 text-[11px] font-semibold rounded-md text-slate-950 transition-all hover:brightness-105"
                        style={{ backgroundColor: accentColor }}
                      >
                        Claim +{MEMBER_WELCOME_XP} XP
                      </button>
                    ) : (
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-medium font-mono-tabular ${
                          perk.active
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        {perk.active && <Check className="w-3 h-3" />}
                        <span>{perk.status}</span>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Exclusive Accent Themes Picker */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Palette className="w-4 h-4" style={{ color: textAccentColor }} />
                <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                  Exclusive Member Accent Themes
                </h3>
              </div>
              {!isMember && (
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                  <Lock className="w-3 h-3" />
                  <span>Locked in Guest mode</span>
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {MEMBER_ACCENT_THEMES.map((theme) => {
                const selected = (isMember ? memberAccentId : "default") === theme.id;
                const locked = !isMember && theme.id !== "default";
                const swatch = resolvedTheme === "dark" ? theme.accent : theme.lightAccent;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    disabled={locked}
                    onClick={() => onSelectAccent(theme.id)}
                    className={`p-3 rounded-xl border text-left transition-all flex items-start gap-2.5 ${
                      selected
                        ? "bg-slate-100 dark:bg-white/[0.08] border-slate-400 dark:border-white/30"
                        : locked
                          ? "bg-slate-50/50 dark:bg-[#090d16]/40 border-slate-200 dark:border-white/[0.06] opacity-65 cursor-not-allowed"
                          : "bg-slate-50 dark:bg-[#090d16]/70 border-slate-200 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/20"
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-full mt-0.5 shrink-0 ring-2 ring-white/20"
                      style={{ backgroundColor: swatch }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {theme.label}
                        </span>
                        {selected && (
                          <Check className="w-3.5 h-3.5 shrink-0" style={{ color: textAccentColor }} />
                        )}
                        {locked && <Lock className="w-3 h-3 shrink-0 text-slate-400" />}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {theme.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Footer Action */}
          <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-white/[0.08]">
            {isMember ? (
              <>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" style={{ color: textAccentColor }} />
                  <span>Total XP: <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">{momentum.xp}</span></span>
                </p>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-semibold rounded-lg text-slate-950 transition-all hover:brightness-105"
                  style={{ backgroundColor: accentColor }}
                >
                  Done
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                >
                  Stay as Guest
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onGoToSignIn();
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg text-slate-950 transition-all hover:brightness-105"
                  style={{ backgroundColor: accentColor }}
                >
                  <Crown className="w-3.5 h-3.5" />
                  <span>Sign In to Unlock All Perks</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
