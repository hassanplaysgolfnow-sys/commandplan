import {
  Check,
  CheckCircle2,
  Download,
  ExternalLink,
  FolderArchive,
  Laptop,
  Monitor,
  Pin,
  X,
} from "lucide-react";
import React, { useState } from "react";
import { PWAInstallState } from "../hooks/usePWAInstall";
import { buildZipBlob } from "../utils/zipBuilder";

interface WindowsDownloadModalProps {
  open: boolean;
  onClose: () => void;
  accentColor: string;
  textAccentColor: string;
  pwa: PWAInstallState;
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function buildWindowsFiles(appUrl: string) {
  const safeUrl = appUrl.endsWith("/") ? appUrl : `${appUrl}/`;

  const urlShortcut = [
    "[InternetShortcut]",
    `URL=${safeUrl}`,
    "IconIndex=0",
    "",
  ].join("\r\n");

  const launchCmd = [
    "@echo off",
    "setlocal",
    `set "APP_URL=${safeUrl}"`,
    "",
    "REM Try Microsoft Edge in standalone app window mode",
    'if exist "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" (',
    '  start "" "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" --app="%APP_URL%"',
    "  exit /b 0",
    ")",
    'if exist "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" (',
    '  start "" "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" --app="%APP_URL%"',
    "  exit /b 0",
    ")",
    "",
    "REM Fallback to Google Chrome in standalone app window mode",
    'if exist "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" (',
    '  start "" "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" --app="%APP_URL%"',
    "  exit /b 0",
    ")",
    'if exist "%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe" (',
    '  start "" "%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe" --app="%APP_URL%"',
    "  exit /b 0",
    ")",
    'if exist "%LocalAppData%\\Google\\Chrome\\Application\\chrome.exe" (',
    '  start "" "%LocalAppData%\\Google\\Chrome\\Application\\chrome.exe" --app="%APP_URL%"',
    "  exit /b 0",
    ")",
    "",
    "REM Final fallback: open in default Windows browser",
    'start "" "%APP_URL%"',
    "exit /b 0",
    "",
  ].join("\r\n");

  const installPs1 = [
    "# Creates a CommandPlan desktop shortcut using Windows Script Host",
    `$AppUrl = "${safeUrl}"`,
    "$Desktop = [Environment]::GetFolderPath('Desktop')",
    "$WshShell = New-Object -ComObject WScript.Shell",
    "",
    '$EdgePaths = @(',
    '  "$env:ProgramFiles(x86)\\Microsoft\\Edge\\Application\\msedge.exe",',
    '  "$env:ProgramFiles\\Microsoft\\Edge\\Application\\msedge.exe"',
    ")",
    '$ChromePaths = @(',
    '  "$env:ProgramFiles\\Google\\Chrome\\Application\\chrome.exe",',
    '  "$env:ProgramFiles(x86)\\Google\\Chrome\\Application\\chrome.exe",',
    '  "$env:LocalAppData\\Google\\Chrome\\Application\\chrome.exe"',
    ")",
    "",
    "$Browser = ($EdgePaths + $ChromePaths) | Where-Object { Test-Path $_ } | Select-Object -First 1",
    "",
    "if ($Browser) {",
    '  $Shortcut = $WshShell.CreateShortcut((Join-Path $Desktop "CommandPlan.lnk"))',
    "  $Shortcut.TargetPath = $Browser",
    '  $Shortcut.Arguments = "--app=$AppUrl"',
    '  $Shortcut.Description = "Launch CommandPlan as a standalone desktop app"',
    "  $Shortcut.Save()",
    '  Write-Host "Created Desktop app shortcut: CommandPlan.lnk" -ForegroundColor Green',
    "} else {",
    '  $UrlFile = Join-Path $Desktop "CommandPlan.url"',
    '  "[InternetShortcut]`r`nURL=$AppUrl`r`n" | Set-Content -Path $UrlFile -Encoding ASCII',
    '  Write-Host "Created Desktop shortcut: CommandPlan.url" -ForegroundColor Yellow',
    "}",
    "",
  ].join("\r\n");

  const readmeTxt = [
    "CommandPlan for Windows 10 / 11",
    "================================",
    "",
    `App URL: ${safeUrl}`,
    "",
    "OPTION A — Best Experience (Full Desktop App + Start Menu + Taskbar)",
    "1. Open the URL above in Microsoft Edge or Google Chrome.",
    "2. Click the Install icon on the right side of the address bar",
    "   (or open Menu -> Apps -> Install this site as an app).",
    "3. Check 'Pin to taskbar' or 'Create Desktop shortcut'.",
    "",
    "OPTION B — Included Launcher Files",
    "- CommandPlan.url",
    "  Double-click to open CommandPlan directly (no SmartScreen warning).",
    "  You can drag it to your Desktop or Start Menu folder.",
    "",
    "- Launch-CommandPlan-App.cmd",
    "  Double-click to open CommandPlan in a borderless standalone window",
    "  using Microsoft Edge or Google Chrome (no tabs or address bar).",
    "  Tip: If Windows SmartScreen appears for a downloaded .cmd file,",
    "  click 'More info' -> 'Run anyway', or use CommandPlan.url instead.",
    "",
    "- Install-Desktop-Shortcut.ps1",
    "  Right-click -> 'Run with PowerShell' to place a standalone app",
    "  shortcut directly on your Desktop.",
    "",
    "Offline Support",
    "Once opened online in Edge or Chrome, CommandPlan caches its app",
    "shell so your local tasks, flashcards, and schedules stay accessible",
    "even without an internet connection.",
    "",
  ].join("\r\n");

  return { urlShortcut, launchCmd, installPs1, readmeTxt };
}

export const WindowsDownloadModal: React.FC<WindowsDownloadModalProps> = ({
  open,
  onClose,
  accentColor,
  textAccentColor,
  pwa,
}) => {
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);
  const [installing, setInstalling] = useState(false);

  if (!open) return null;

  const appUrl =
    typeof window !== "undefined" ? `${window.location.origin}/` : "https://commandplan.app/";

  const handleInstallPWA = async () => {
    setInstalling(true);
    try {
      const outcome = await pwa.promptInstall();
      if (outcome === "accepted") {
        setDownloadNotice("CommandPlan is installed! Check your Start Menu or Desktop.");
      } else if (outcome === "unavailable") {
        setDownloadNotice(
          "Use Edge or Chrome's address-bar Install icon, or download the Windows package below."
        );
      }
    } finally {
      setInstalling(false);
    }
  };

  const handleDownloadZip = () => {
    const files = buildWindowsFiles(appUrl);
    const blob = buildZipBlob([
      { name: "CommandPlan-Windows/CommandPlan.url", content: files.urlShortcut },
      { name: "CommandPlan-Windows/Launch-CommandPlan-App.cmd", content: files.launchCmd },
      { name: "CommandPlan-Windows/Install-Desktop-Shortcut.ps1", content: files.installPs1 },
      { name: "CommandPlan-Windows/README-Windows.txt", content: files.readmeTxt },
    ]);
    triggerBlobDownload(blob, "CommandPlan-Windows.zip");
    setDownloadNotice(
      "Downloaded CommandPlan-Windows.zip. Unzip it and double-click Launch-CommandPlan-App.cmd or CommandPlan.url."
    );
  };

  const handleDownloadUrlShortcut = () => {
    const files = buildWindowsFiles(appUrl);
    const blob = new Blob([files.urlShortcut], { type: "application/internet-shortcut" });
    triggerBlobDownload(blob, "CommandPlan.url");
    setDownloadNotice("Downloaded CommandPlan.url. Drag it to your Desktop or taskbar folder.");
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Download CommandPlan for Windows"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4 no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg cp-glass-card rounded-2xl p-6 shadow-2xl border border-slate-200/80 dark:border-white/[0.08] space-y-5 animate-panel-enter">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center border border-slate-200/80 dark:border-white/[0.08] bg-slate-100/80 dark:bg-white/[0.04]"
              style={{ color: textAccentColor }}
            >
              <Monitor className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white tracking-tight">
                Download for Windows
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Windows 10 &amp; 11 — standalone window, Start Menu &amp; offline support
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Option 1: Standalone PWA Install */}
        <div className="rounded-xl p-4 bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.06] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Laptop className="w-4 h-4" style={{ color: textAccentColor }} />
              <h3 className="text-sm font-medium text-slate-900 dark:text-white">
                1. Install as Windows Desktop App
              </h3>
            </div>
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-200/70 dark:bg-white/[0.07] text-slate-700 dark:text-slate-300">
              {pwa.isInstalled ? "Installed" : "Recommended"}
            </span>
          </div>

          {pwa.isInstalled ? (
            <div className="flex items-center gap-2 text-xs text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>CommandPlan is already running as an installed app on this device.</span>
            </div>
          ) : pwa.isInstallable ? (
            <>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Installs directly to your Start Menu and Taskbar with its own window and offline
                shell — no ZIP needed.
              </p>
              <button
                type="button"
                disabled={installing}
                onClick={() => void handleInstallPWA()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-950 transition-opacity hover:opacity-90 disabled:opacity-60"
                style={{ backgroundColor: accentColor }}
              >
                <Download className="w-4 h-4" />
                <span>{installing ? "Opening installer..." : "Install CommandPlan on Windows"}</span>
              </button>
            </>
          ) : (
            <ol className="text-xs text-slate-600 dark:text-slate-400 space-y-1.5 list-decimal list-inside leading-relaxed">
              <li>
                Open this page in <strong className="text-slate-900 dark:text-slate-200">Microsoft Edge</strong> or{" "}
                <strong className="text-slate-900 dark:text-slate-200">Google Chrome</strong>.
              </li>
              <li>
                Click the <strong className="text-slate-900 dark:text-slate-200">Install</strong> icon in the address bar (or{" "}
                <span className="text-slate-800 dark:text-slate-200">Menu &rarr; Apps &rarr; Install this site as an app</span>).
              </li>
              <li className="inline-flex items-center gap-1 flex-wrap">
                <span>Choose</span>
                <Pin className="w-3 h-3 inline text-slate-400" />
                <strong className="text-slate-900 dark:text-slate-200">Pin to taskbar</strong>
                <span>or Desktop shortcut.</span>
              </li>
            </ol>
          )}
        </div>

        {/* Option 2: Downloadable Windows Files */}
        <div className="rounded-xl p-4 bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.06] space-y-3">
          <div className="flex items-center gap-2">
            <FolderArchive className="w-4 h-4 text-slate-400" />
            <h3 className="text-sm font-medium text-slate-900 dark:text-white">
              2. Download Windows Launcher Files
            </h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Grab a ready-to-use Windows ZIP with a borderless Edge/Chrome app launcher, PowerShell
            desktop shortcut creator, and guide — or download a simple <code className="text-[11px]">.url</code> shortcut.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleDownloadZip}
              className={`inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all border ${
                !pwa.isInstallable && !pwa.isInstalled
                  ? "border-transparent text-slate-950 hover:opacity-90"
                  : "text-slate-800 dark:text-slate-100 border-slate-200 dark:border-white/[0.12] hover:bg-slate-100 dark:hover:bg-white/[0.06]"
              }`}
              style={
                !pwa.isInstallable && !pwa.isInstalled
                  ? { backgroundColor: accentColor }
                  : undefined
              }
            >
              <FolderArchive className="w-3.5 h-3.5" />
              <span>Windows Package (.zip)</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadUrlShortcut}
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/[0.1] hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Direct Shortcut (.url)</span>
            </button>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-500 leading-snug">
            This is a live web desktop app (not a binary <code className="text-[10px]">.exe</code>).{" "}
            <code className="text-[10px]">.url</code> opens with zero SmartScreen prompt;{" "}
            <code className="text-[10px]">.cmd</code> / <code className="text-[10px]">.ps1</code> launch it in its own borderless window.
          </p>
        </div>

        {/* Feedback */}
        {downloadNotice && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-xs bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300"
          >
            <Check className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{downloadNotice}</span>
          </div>
        )}
      </div>
    </div>
  );
};
