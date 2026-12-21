import { BlockedSiteItem } from "../types";

export interface GeneratedExtensionFile {
  name: string;
  label: string;
  language: "json" | "javascript" | "html" | "text";
  content: string;
}

export function generateExtensionFiles(
  sites: BlockedSiteItem[],
  commandPlanUrl: string
): GeneratedExtensionFile[] {
  const enabledDomains = sites.filter((s) => s.enabled).map((s) => s.domain);
  const safeAppUrl = commandPlanUrl.replace(/["<>\\]/g, "");

  const manifestJson = JSON.stringify(
    {
      manifest_version: 3,
      name: "CommandPlan Focus Shield",
      description:
        "Blocks distracting websites synced from your CommandPlan Focus Shield blocklist.",
      version: "1.0.0",
      permissions: [
        "declarativeNetRequest",
        "declarativeNetRequestWithHostAccess",
        "storage",
        "tabs",
      ],
      host_permissions: ["<all_urls>"],
      background: {
        service_worker: "background.js",
      },
      action: {
        default_popup: "popup.html",
        default_title: "CommandPlan Focus Shield",
      },
      web_accessible_resources: [
        {
          resources: ["blocked.html"],
          matches: ["<all_urls>"],
        },
      ],
    },
    null,
    2
  );

  const backgroundJs = `// CommandPlan Focus Shield — Manifest V3 Background Service Worker
// Pre-configured with your CommandPlan blocklist (${enabledDomains.length} active domains).

const INITIAL_DOMAINS = ${JSON.stringify(enabledDomains, null, 2)};
const COMMANDPLAN_URL = ${JSON.stringify(safeAppUrl)};

async function syncBlockingRules() {
  const stored = await chrome.storage.local.get({
    shieldEnabled: true,
    domains: INITIAL_DOMAINS
  });

  const existingRules = await chrome.declarativeNetRequest.getDynamicRules();
  const removeRuleIds = existingRules.map((r) => r.id);

  if (!stored.shieldEnabled) {
    if (removeRuleIds.length > 0) {
      await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds });
    }
    await chrome.action.setBadgeText({ text: "OFF" });
    await chrome.action.setBadgeBackgroundColor({ color: "#475569" });
    return;
  }

  const domains = Array.isArray(stored.domains) && stored.domains.length > 0
    ? stored.domains
    : INITIAL_DOMAINS;

  const addRules = domains.map((domain, index) => ({
    id: index + 1,
    priority: 1,
    action: {
      type: "redirect",
      redirect: {
        url: chrome.runtime.getURL("blocked.html") + "?site=" + encodeURIComponent(domain)
      }
    },
    condition: {
      urlFilter: "||" + domain + "^",
      resourceTypes: ["main_frame"]
    }
  }));

  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds,
    addRules
  });

  await chrome.action.setBadgeText({ text: "ON" });
  await chrome.action.setBadgeBackgroundColor({ color: "#16a34a" });
}

chrome.runtime.onInstalled.addListener(async () => {
  const current = await chrome.storage.local.get(["domains", "shieldEnabled"]);
  await chrome.storage.local.set({
    domains: INITIAL_DOMAINS,
    shieldEnabled: current.shieldEnabled !== undefined ? current.shieldEnabled : true,
    commandPlanUrl: COMMANDPLAN_URL
  });
  await syncBlockingRules();
});

chrome.runtime.onStartup.addListener(() => {
  void syncBlockingRules();
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "local" && (changes.shieldEnabled || changes.domains)) {
    void syncBlockingRules();
  }
});

// Fallback check for cached or single-page tab navigations
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  const targetUrl = changeInfo.url || tab.url;
  if (!targetUrl || !targetUrl.startsWith("http")) return;

  const stored = await chrome.storage.local.get({
    shieldEnabled: true,
    domains: INITIAL_DOMAINS
  });
  if (!stored.shieldEnabled) return;

  try {
    const hostname = new URL(targetUrl).hostname.toLowerCase().replace(/^www\\./, "");
    const matched = (stored.domains || INITIAL_DOMAINS).find(
      (d) => hostname === d || hostname.endsWith("." + d)
    );
    if (matched) {
      const blockedPage =
        chrome.runtime.getURL("blocked.html") + "?site=" + encodeURIComponent(matched);
      await chrome.tabs.update(tabId, { url: blockedPage });
    }
  } catch {
    // Ignore malformed URLs
  }
});
`;

  const blockedHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Blocked by CommandPlan Focus Shield</title>
    <style>
      :root {
        color-scheme: dark;
      }
      * {
        box-sizing: border-box;
      }
      body {
        margin: 0;
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 24px;
        background: #090d16;
        background-image: radial-gradient(ellipse 65% 45% at 50% 0%, rgba(244, 63, 94, 0.16), transparent 72%);
        color: #f8fafc;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      }
      .card {
        width: 100%;
        max-width: 520px;
        background: #111827;
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 16px;
        padding: 36px 32px;
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
      }
      .icon {
        width: 48px;
        height: 48px;
        border-radius: 12px;
        background: rgba(244, 63, 94, 0.14);
        border: 1px solid rgba(244, 63, 94, 0.35);
        display: flex;
        align-items: center;
        justify-content: center;
        margin-bottom: 20px;
        color: #fb7185;
      }
      h1 {
        margin: 0 0 10px 0;
        font-size: 22px;
        line-height: 1.3;
        font-weight: 700;
        letter-spacing: -0.015em;
      }
      .sub {
        margin: 0 0 20px 0;
        color: #94a3b8;
        font-size: 14px;
        line-height: 1.6;
      }
      .site-box {
        padding: 12px 14px;
        border-radius: 10px;
        background: #090d16;
        border: 1px solid rgba(255, 255, 255, 0.08);
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 13px;
        color: #e2e8f0;
        margin-bottom: 24px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }
      .site-label {
        color: #94a3b8;
        font-family: inherit;
        font-size: 12px;
      }
      .btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 100%;
        padding: 12px 18px;
        border-radius: 10px;
        background: #f43f5e;
        color: #090d16;
        font-weight: 700;
        font-size: 14px;
        text-decoration: none;
        transition: filter 150ms ease;
      }
      .btn:hover {
        filter: brightness(1.08);
      }
      .foot {
        margin-top: 18px;
        font-size: 12px;
        color: #64748b;
        text-align: center;
      }
    </style>
  </head>
  <body>
    <main class="card">
      <div class="icon" aria-hidden="true">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
          <path d="m9 12 2 2 4-4"/>
        </svg>
      </div>
      <h1>Blocked by CommandPlan Focus Shield — Stay locked in.</h1>
      <p class="sub">
        You added this domain to your CommandPlan Focus Shield blocklist to protect your study hours and focus sprints.
      </p>
      <div class="site-box">
        <span class="site-label">Intercepted site</span>
        <strong id="blocked-site">Distracting website</strong>
      </div>
      <a class="btn" href="${safeAppUrl}">Return to CommandPlan</a>
      <p class="foot">Protect your deep work · ${enabledDomains.length} distracting sites blocked</p>
    </main>
    <script>
      (function () {
        var params = new URLSearchParams(window.location.search);
        var site = params.get("site");
        if (site) {
          document.getElementById("blocked-site").textContent = site;
        }
      })();
    </script>
  </body>
</html>
`;

  const popupHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>CommandPlan Focus Shield</title>
    <style>
      body {
        width: 280px;
        margin: 0;
        padding: 16px;
        background: #090d16;
        color: #f8fafc;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      }
      h2 { margin: 0 0 6px 0; font-size: 14px; font-weight: 700; }
      p { margin: 0 0 12px 0; font-size: 12px; color: #94a3b8; line-height: 1.45; }
      button, a {
        display: block;
        width: 100%;
        box-sizing: border-box;
        text-align: center;
        padding: 9px 12px;
        border-radius: 8px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        text-decoration: none;
        border: none;
      }
      #toggle-btn {
        background: #22c55e;
        color: #090d16;
        margin-bottom: 8px;
      }
      #toggle-btn.paused {
        background: #f59e0b;
      }
      .open-app {
        background: #111827;
        color: #e2e8f0;
        border: 1px solid rgba(255,255,255,0.12);
      }
    </style>
  </head>
  <body>
    <h2>CommandPlan Focus Shield</h2>
    <p id="status-line">Checking shield status...</p>
    <button id="toggle-btn" type="button">Pause Shield</button>
    <a class="open-app" href="${safeAppUrl}" target="_blank" rel="noreferrer">Open CommandPlan</a>
    <script src="popup.js"></script>
  </body>
</html>
`;

  const popupJs = `const btn = document.getElementById("toggle-btn");
const statusLine = document.getElementById("status-line");

async function refresh() {
  const { shieldEnabled = true, domains = [] } = await chrome.storage.local.get([
    "shieldEnabled",
    "domains"
  ]);
  statusLine.textContent = shieldEnabled
    ? "Active — blocking " + domains.length + " distracting sites."
    : "Paused — distracting sites are temporarily allowed.";
  btn.textContent = shieldEnabled ? "Pause Shield" : "Activate Shield";
  btn.classList.toggle("paused", !shieldEnabled);
}

btn.addEventListener("click", async () => {
  const { shieldEnabled = true } = await chrome.storage.local.get(["shieldEnabled"]);
  await chrome.storage.local.set({ shieldEnabled: !shieldEnabled });
  await refresh();
});

void refresh();
`;

  const readmeTxt = `CommandPlan Focus Shield — Browser Extension Setup
====================================================

1. Extract / save all files from this package into a single folder on your computer
   (for example: Desktop/CommandPlan-Focus-Shield).
   Important: manifest.json must be directly inside that folder.

2. Open Google Chrome or Microsoft Edge and go to:
   chrome://extensions  (or edge://extensions)
   Turn ON "Developer mode" in the top-right corner.

3. Click "Load unpacked" and select the folder containing manifest.json.

Blocked sites included in this build (${enabledDomains.length}):
${enabledDomains.map((d) => "- " + d).join("\n")}

Whenever you update your blocklist in CommandPlan, download a fresh extension zip
and click the Reload icon on the extension card in chrome://extensions.
`;

  return [
    { name: "manifest.json", label: "manifest.json", language: "json", content: manifestJson },
    { name: "background.js", label: "background.js", language: "javascript", content: backgroundJs },
    { name: "blocked.html", label: "blocked.html", language: "html", content: blockedHtml },
    { name: "popup.html", label: "popup.html", language: "html", content: popupHtml },
    { name: "popup.js", label: "popup.js", language: "javascript", content: popupJs },
    { name: "README.txt", label: "README.txt", language: "text", content: readmeTxt },
  ];
}
