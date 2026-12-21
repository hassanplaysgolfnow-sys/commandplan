import { CheckCircle2, Download, Monitor, Share, WifiOff, X } from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import { PWAInstallState } from "../hooks/usePWAInstall";

interface DesktopInstallButtonProps {
  pwa: PWAInstallState;
  accentColor?: string;
  variant?: "default" | "compact";
  onOpenWindowsGuide?: () => void;
  className?: string;
}

/**
 * Custom "Download for Windows / Desktop" button:
 * - Triggers native `beforeinstallprompt` when supported
 * - Shows "Installed ✓" once installed / running standalone
 * - Shows a helpful 2-step tooltip when `beforeinstallprompt` isn't supported (e.g. Firefox / Safari)
 */
export const DesktopInstallButton: React.FC<DesktopInstallButtonProps> = ({
  pwa,
  accentColor,
  variant = "default",
  onOpenWindowsGuide,
  className = "",
}) => {
  const [tooltipOpen, setTooltipOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!tooltipOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setTooltipOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTooltipOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    window.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      window.removeEventListener("keydown", onEsc);
    };
  }, [tooltipOpen]);

  if (pwa.isInstalled) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-medium whitespace-nowrap ${
          variant === "compact" ? "px-2.5 py-1.5 text-[11px]" : "px-3.5 py-2 text-xs"
        } ${className}`}
      >
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>Installed ✓</span>
      </span>
    );
  }

  const handleClick = async () => {
    if (pwa.isInstallable) {
      const outcome = await pwa.promptInstall();
      if (outcome === "unavailable") {
        setTooltipOpen(true);
      }
      return;
    }
    setTooltipOpen((prev) => !prev);
  };

  const twoStepGuide: { title: string; step1: string; step2: string } = pwa.isIOS
    ? {
        title: "Install on iPhone / iPad",
        step1: "1. Tap the Share button in Safari.",
        step2: "2. Tap Add to Home Screen, then Add.",
      }
    : pwa.isSafari
      ? {
          title: "Install on Safari (Mac)",
          step1: "1. Open File → Add to Dock in Safari's menu bar.",
          step2: "2. Click Add to launch CommandPlan as a desktop app.",
        }
      : pwa.isFirefox
        ? {
            title: "Install from Firefox",
            step1: "1. Firefox doesn't support automatic web-app installs.",
            step2: "2. Open this page in Edge or Chrome and click the install icon in the address bar.",
          }
        : {
            title: "Install on Windows / Desktop",
            step1: "1. Click the install icon (computer + arrow) on the right side of your address bar.",
            step2: "2. Click Install to pin CommandPlan to your taskbar with quick shortcuts.",
          };

  return (
    <div ref={wrapRef} className={`relative inline-block ${className}`}>
      <button
        type="button"
        onClick={() => void handleClick()}
        aria-expanded={!pwa.isInstallable ? tooltipOpen : undefined}
        className={`inline-flex items-center justify-center gap-1.5 rounded-lg border font-medium transition-colors whitespace-nowrap ${
          pwa.isInstallable && accentColor
            ? "border-transparent text-slate-950 font-semibold hover:brightness-105"
            : "border-slate-300 dark:border-white/[0.14] bg-white/80 dark:bg-white/[0.04] text-slate-800 dark:text-slate-100 hover:border-slate-400 dark:hover:border-white/25"
        } ${variant === "compact" ? "px-3 py-1.5 text-[11px]" : "px-3.5 py-2 text-xs"}`}
        style={pwa.isInstallable && accentColor ? { backgroundColor: accentColor } : undefined}
      >
        <Monitor className="w-3.5 h-3.5 shrink-0" />
        <span>Download for Windows / Desktop</span>
      </button>

      {tooltipOpen && (
        <div
          role="tooltip"
          className="absolute bottom-full mb-2 right-0 sm:left-0 sm:right-auto z-50 w-72 rounded-xl border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#0d1321] p-3.5 shadow-2xl text-left animate-panel-enter"
        >
          <div className="flex items-start justify-between gap-2 mb-1.5">
            <p className="text-xs font-semibold text-slate-900 dark:text-white">
              {twoStepGuide.title}
            </p>
            <button
              type="button"
              onClick={() => setTooltipOpen(false)}
              aria-label="Close install instructions"
              className="text-slate-400 hover:text-slate-700 dark:hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
            {twoStepGuide.step1}
          </p>
          <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed mt-1">
            {twoStepGuide.step2}
          </p>
          {onOpenWindowsGuide && (
            <button
              type="button"
              onClick={() => {
                setTooltipOpen(false);
                onOpenWindowsGuide();
              }}
              className="mt-2.5 text-[11px] font-medium text-sky-600 dark:text-sky-400 hover:underline"
            >
              More Windows install options →
            </button>
          )}
        </div>
      )}
    </div>
  );
};

interface PWAInstallBannerProps {
  pwa: PWAInstallState;
  accentColor: string;
  onOpenWindowsDownload?: () => void;
}

const DISMISS_KEY = "cp_pwa_banner_dismissed_v1";

export const PWAInstallBanner: React.FC<PWAInstallBannerProps> = ({
  pwa,
  accentColor,
  onOpenWindowsDownload,
}) => {
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      return false;
    }
  });

  if (dismissed || pwa.isInstalled || !pwa.isInstallable) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed bottom-4 right-4 z-40 max-w-xs cp-glass-card rounded-xl p-4 shadow-xl border border-slate-200 dark:border-white/[0.1] no-print animate-panel-enter">
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-slate-900 dark:text-white">
            Install CommandPlan
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
            Launch faster in its own window with offline support and taskbar shortcuts.
          </p>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss install banner"
          className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="flex items-center gap-2 mt-3">
        <button
          type="button"
          onClick={() => void pwa.promptInstall()}
          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-950"
          style={{ backgroundColor: accentColor }}
        >
          <Download className="w-3.5 h-3.5" />
          <span>Install App</span>
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          className="px-2.5 py-1.5 rounded-lg text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white"
        >
          Later
        </button>
      </div>
      {onOpenWindowsDownload && (
        <button
          type="button"
          onClick={onOpenWindowsDownload}
          className="mt-2 w-full text-center text-[11px] text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
        >
          Windows desktop download options
        </button>
      )}
    </div>
  );
};

export const OfflineIndicator: React.FC<{ isOnline: boolean }> = ({ isOnline }) => {
  if (isOnline) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-40 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900/95 text-amber-300 border border-amber-500/30 text-[11px] font-medium shadow-lg no-print"
    >
      <WifiOff className="w-3.5 h-3.5" />
      <span>Offline mode — local changes saved</span>
    </div>
  );
};

export const OfflineReadyToast: React.FC<{
  show: boolean;
  onDismiss: () => void;
}> = ({ show, onDismiss }) => {
  if (!show) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-50 max-w-xs cp-glass-card rounded-xl px-3.5 py-3 shadow-xl border border-emerald-500/30 bg-white/95 dark:bg-[#0d1321]/95 flex items-center gap-2.5 no-print animate-panel-enter"
    >
      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
      <p className="text-xs font-medium text-slate-900 dark:text-white">
        CommandPlan is ready for offline use.
      </p>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss offline ready notice"
        className="text-slate-400 hover:text-slate-700 dark:hover:text-white shrink-0 ml-1"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};

export const IOSInstallGuideModal: React.FC<{ open: boolean; onClose: () => void }> = ({
  open,
  onClose,
}) => {
  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Install CommandPlan on iOS"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-sm cp-glass-card rounded-xl p-6 space-y-4 shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Install on iPhone / iPad
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <ol className="text-xs text-slate-600 dark:text-slate-300 space-y-2 list-decimal list-inside">
          <li>
            Tap the <Share className="w-3.5 h-3.5 inline mx-0.5 text-sky-400" /> Share button in
            Safari.
          </li>
          <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
          <li>Tap <strong>Add</strong> to launch CommandPlan like a native app.</li>
        </ol>
        <button
          type="button"
          onClick={onClose}
          className="w-full py-2 rounded-lg text-xs font-medium bg-slate-900 text-white dark:bg-white dark:text-slate-950"
        >
          Got it
        </button>
      </div>
    </div>
  );
};

export const PWAUpdateToast: React.FC<{
  updateReady: boolean;
  onReload: () => void;
  accentColor: string;
}> = ({ updateReady, onReload, accentColor }) => {
  if (!updateReady) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 max-w-xs cp-glass-card rounded-xl p-3.5 shadow-xl border border-slate-200 dark:border-white/[0.12] flex items-center justify-between gap-3 no-print animate-panel-enter"
    >
      <div className="min-w-0">
        <p className="text-xs font-semibold text-slate-900 dark:text-white">
          Update available
        </p>
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Reload to apply the latest version.
        </p>
      </div>
      <button
        type="button"
        onClick={onReload}
        className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-950 shrink-0"
        style={{ backgroundColor: accentColor }}
      >
        Reload
      </button>
    </div>
  );
};
