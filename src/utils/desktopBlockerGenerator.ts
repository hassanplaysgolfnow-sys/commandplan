import { BlockedAppItem, BlockedSiteItem } from "../types";

export interface GeneratedDesktopFile {
  name: string;
  content: string;
}

function sanitizeDomain(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split(/[/?#:\s]/)[0]
    .replace(/[^a-z0-9.-]/g, "");
}

function sanitizeExeName(raw: string): string {
  return raw.trim().replace(/[^a-zA-Z0-9._-]/g, "");
}

function escapePsSingle(s: string): string {
  return s.replace(/'/g, "''");
}

/**
 * Generates a real, safe, reversible Desktop Focus Shield kit:
 * - Windows PowerShell + .bat double-click launchers (modifies Windows hosts + closes blocked desktop apps + toast notifications)
 * - macOS / Linux shell script (--start / --stop)
 * - Plain-text blocked domains list
 */
export function generateDesktopBlockerFiles(
  sites: BlockedSiteItem[],
  apps: BlockedAppItem[],
  autoUnlockMinutes: number
): GeneratedDesktopFile[] {
  const uniqueDomains = Array.from(
    new Set(sites.filter((s) => s.enabled).map((s) => sanitizeDomain(s.domain)).filter(Boolean))
  );
  const uniqueApps = Array.from(
    new Set(apps.filter((a) => a.enabled).map((a) => sanitizeExeName(a.processName)).filter(Boolean))
  );
  const safeMinutes = Math.max(0, Math.min(720, Math.round(autoUnlockMinutes)));

  const psDomainArray = uniqueDomains.map((d) => `'${escapePsSingle(d)}'`).join(", ");
  const psAppArray = uniqueApps
    .map((a) => `'${escapePsSingle(a.replace(/\.exe$/i, ""))}'`)
    .join(", ");

  const startPs1 = `# CommandPlan Focus Shield — Windows Desktop Blocker
# Auto-generated from your Focus Shield blocklist.
# Requires Administrator to update the Windows hosts file and close distracting apps.
param(
  [int]$Minutes = ${safeMinutes}
)

$ErrorActionPreference = "Stop"
$hostsPath = "$env:SystemRoot\\System32\\drivers\\etc\\hosts"
$backupPath = "$env:TEMP\\commandplan_hosts_backup.txt"
$markerStart = "# >>> COMMANDPLAN FOCUS SHIELD START >>>"
$markerEnd   = "# <<< COMMANDPLAN FOCUS SHIELD END <<<"

$domains = @(${psDomainArray})
$blockedApps = @(${psAppArray})

function Send-Toast([string]$title, [string]$body) {
  try {
    [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] > $null
    $template = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02)
    $textNodes = $template.GetElementsByTagName("text")
    $textNodes.Item(0).AppendChild($template.CreateTextNode($title)) > $null
    $textNodes.Item(1).AppendChild($template.CreateTextNode($body)) > $null
    $toast = [Windows.UI.Notifications.ToastNotification]::new($template)
    $notifier = [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier("CommandPlan Focus Shield")
    $notifier.Show($toast)
  } catch {
    # Ignore if WinRT toast is unavailable on older systems
  }
}

function Remove-ShieldEntries {
  if (-not (Test-Path $hostsPath)) { return }
  $raw = Get-Content -Path $hostsPath -Raw
  if ($null -eq $raw) { return }
  $pattern = "(?s)\\r?\\n?$([regex]::Escape($markerStart)).*?$([regex]::Escape($markerEnd))\\r?\\n?"
  $cleaned = [regex]::Replace($raw, $pattern, "")
  Set-Content -Path $hostsPath -Value $cleaned.TrimEnd() -Encoding ASCII
  ipconfig /flushdns | Out-Null
}

# Verify Administrator
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
  Write-Host "Please run Start-Focus-Shield-Windows.bat (right-click -> Run as administrator)." -ForegroundColor Yellow
  Pause
  exit 1
}

# Back up hosts once
if (-not (Test-Path $backupPath)) {
  Copy-Item -Path $hostsPath -Destination $backupPath -Force
}

# Refresh block section cleanly
Remove-ShieldEntries
if ($domains.Count -gt 0) {
  $blockLines = @("", $markerStart)
  foreach ($d in $domains) {
    $blockLines += "127.0.0.1 $d"
    $blockLines += "127.0.0.1 www.$d"
  }
  $blockLines += $markerEnd
  Add-Content -Path $hostsPath -Value ($blockLines -join [Environment]::NewLine) -Encoding ASCII
  ipconfig /flushdns | Out-Null
}

Write-Host "CommandPlan Focus Shield is ACTIVE." -ForegroundColor Cyan
Write-Host "Blocked websites: $($domains.Count) | Guarded apps: $($blockedApps.Count)" -ForegroundColor Gray
if ($Minutes -gt 0) {
  Write-Host "Auto-unblock scheduled in $Minutes minute(s). Keep this window open or run Stop-Focus-Shield-Windows.bat to exit early." -ForegroundColor Green
  Send-Toast "CommandPlan Focus Shield Active" "Blocking $($domains.Count) sites & $($blockedApps.Count) apps for $Minutes min."
} else {
  Write-Host "Running until you press Ctrl+C or run Stop-Focus-Shield-Windows.bat." -ForegroundColor Green
  Send-Toast "CommandPlan Focus Shield Active" "Blocking $($domains.Count) sites & $($blockedApps.Count) apps."
}

$endTime = if ($Minutes -gt 0) { (Get-Date).AddMinutes($Minutes) } else { $null }
try {
  while ($true) {
    foreach ($procName in $blockedApps) {
      $running = Get-Process -Name $procName -ErrorAction SilentlyContinue
      if ($running) {
        $running | Stop-Process -Force -ErrorAction SilentlyContinue
        Write-Host "[$(Get-Date -Format 'HH:mm:ss')] Closed distracting app: $procName" -ForegroundColor Yellow
        Send-Toast "Focus Shield Blocked $procName" "Stay locked in! $procName was closed during your focus session."
      }
    }
    if ($null -ne $endTime -and (Get-Date) -ge $endTime) {
      Write-Host "Focus sprint timer finished! Restoring access..." -ForegroundColor Green
      break
    }
    Start-Sleep -Seconds 3
  }
} finally {
  Remove-ShieldEntries
  Send-Toast "CommandPlan Focus Shield Ended" "Blocked websites & apps have been restored."
  Write-Host "Focus Shield stopped. Websites and DNS restored." -ForegroundColor Cyan
}
`;

  const stopPs1 = `# CommandPlan Focus Shield — Instant Restore (Windows)
$hostsPath = "$env:SystemRoot\\System32\\drivers\\etc\\hosts"
$markerStart = "# >>> COMMANDPLAN FOCUS SHIELD START >>>"
$markerEnd   = "# <<< COMMANDPLAN FOCUS SHIELD END <<<"

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
  Write-Host "Please run Stop-Focus-Shield-Windows.bat as Administrator." -ForegroundColor Yellow
  Pause
  exit 1
}

if (Test-Path $hostsPath) {
  $raw = Get-Content -Path $hostsPath -Raw
  if ($null -ne $raw) {
    $pattern = "(?s)\\r?\\n?$([regex]::Escape($markerStart)).*?$([regex]::Escape($markerEnd))\\r?\\n?"
    $cleaned = [regex]::Replace($raw, $pattern, "")
    Set-Content -Path $hostsPath -Value $cleaned.TrimEnd() -Encoding ASCII
  }
}
ipconfig /flushdns | Out-Null
Write-Host "CommandPlan Focus Shield entries removed and DNS flushed." -ForegroundColor Green
Start-Sleep -Seconds 2
`;

  const startBat = `@echo off
:: Double-click to launch CommandPlan Focus Shield on Windows (requests Admin automatically)
net session >nul 2>&1
if %errorlevel% neq 0 (
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Start-Focus-Shield-Windows.ps1" -Minutes ${safeMinutes}
pause
`;

  const stopBat = `@echo off
:: Double-click to stop CommandPlan Focus Shield and unblock all websites
net session >nul 2>&1
if %errorlevel% neq 0 (
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Stop-Focus-Shield-Windows.ps1"
`;

  const macLinuxNames = uniqueApps.map((a) => a.replace(/\.exe$/i, ""));
  const unixSh = `#!/usr/bin/env bash
# CommandPlan Focus Shield — macOS / Linux Helper
# Usage:
#   sudo bash focus-shield-macos-linux.sh --start
#   sudo bash focus-shield-macos-linux.sh --stop

set -euo pipefail
HOSTS="/etc/hosts"
START_MARK="# >>> COMMANDPLAN FOCUS SHIELD START >>>"
END_MARK="# <<< COMMANDPLAN FOCUS SHIELD END <<<"
DOMAINS=(${uniqueDomains.map((d) => `"${d}"`).join(" ")})
APPS=(${macLinuxNames.map((a) => `"${a}"`).join(" ")})

stop_shield() {
  if [ -f "$HOSTS" ]; then
    tmp="$(mktemp)"
    awk -v s="$START_MARK" -v e="$END_MARK" '
      $0 == s { skip=1; next }
      $0 == e { skip=0; next }
      !skip { print }
    ' "$HOSTS" > "$tmp"
    cp "$tmp" "$HOSTS"
    rm -f "$tmp"
  fi
  if command -v dscacheutil >/dev/null 2>&1; then dscacheutil -flushcache || true; fi
  echo "CommandPlan Focus Shield disabled and hosts restored."
}

start_shield() {
  stop_shield >/dev/null 2>&1 || true
  {
    echo ""
    echo "$START_MARK"
    for d in "\${DOMAINS[@]}"; do
      echo "127.0.0.1 $d"
      echo "127.0.0.1 www.$d"
    done
    echo "$END_MARK"
  } >> "$HOSTS"
  if command -v dscacheutil >/dev/null 2>&1; then dscacheutil -flushcache || true; fi
  echo "CommandPlan Focus Shield active (\${#DOMAINS[@]} sites, \${#APPS[@]} apps)."
  echo "Press Ctrl+C to stop and restore access."
  trap stop_shield EXIT INT TERM
  while true; do
    for app in "\${APPS[@]}"; do
      pkill -ix "$app" >/dev/null 2>&1 || true
    done
    sleep 3
  done
}

case "\${1:-}" in
  --start) start_shield ;;
  --stop) stop_shield ;;
  *) echo "Usage: sudo bash $0 --start | --stop"; exit 1 ;;
esac
`;

  const readme = `CommandPlan Desktop Focus Shield Kit
====================================
Because web browsers cannot modify your operating system or close desktop apps directly,
this kit gives you real OS-level blocking on your laptop, pre-loaded with your exact list:

- Blocked websites (${uniqueDomains.length}): ${uniqueDomains.join(", ") || "none"}
- Blocked desktop apps (${uniqueApps.length}): ${uniqueApps.join(", ") || "none"}
- Auto-unlock timer: ${safeMinutes > 0 ? `${safeMinutes} minutes` : "Manual stop (Ctrl+C or Stop script)"}

WINDOWS (3 Steps):
1. Extract this ZIP folder somewhere convenient (e.g. Desktop\\CommandPlan-Shield).
2. Double-click Start-Focus-Shield-Windows.bat and click Yes on the Admin prompt.
   - It blocks the websites above across ALL browsers, closes listed apps during your sprint,
     sends native Windows toast notifications, and automatically unblocks when the timer ends.
3. To unblock early at any time, press Ctrl+C in the window or double-click Stop-Focus-Shield-Windows.bat.

MACOS / LINUX:
  Start: sudo bash focus-shield-macos-linux.sh --start
  Stop:  sudo bash focus-shield-macos-linux.sh --stop

NOTE: A backup of your original Windows hosts file is saved to %TEMP%\\commandplan_hosts_backup.txt.
`;

  return [
    { name: "Start-Focus-Shield-Windows.bat", content: startBat },
    { name: "Start-Focus-Shield-Windows.ps1", content: startPs1 },
    { name: "Stop-Focus-Shield-Windows.bat", content: stopBat },
    { name: "Stop-Focus-Shield-Windows.ps1", content: stopPs1 },
    { name: "focus-shield-macos-linux.sh", content: unixSh },
    { name: "blocked-domains.txt", content: uniqueDomains.join("\n") + "\n" },
    { name: "README.txt", content: readme },
  ];
}
