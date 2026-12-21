import { useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

// Capture `beforeinstallprompt` globally before React mounts so it is never missed.
let globalDeferredPrompt: BeforeInstallPromptEvent | null = null;
let globalInstalled = false;
const promptSubscribers = new Set<() => void>();

function notifySubscribers() {
  promptSubscribers.forEach((cb) => cb());
}

if (typeof window !== "undefined") {
  globalInstalled =
    window.matchMedia?.("(display-mode: standalone)").matches ||
    window.matchMedia?.("(display-mode: window-controls-overlay)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true;

  window.addEventListener("beforeinstallprompt", (e: Event) => {
    e.preventDefault();
    globalDeferredPrompt = e as BeforeInstallPromptEvent;
    notifySubscribers();
  });

  window.addEventListener("appinstalled", () => {
    globalInstalled = true;
    globalDeferredPrompt = null;
    notifySubscribers();
  });
}

export interface PWAInstallState {
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  isFirefox: boolean;
  isSafari: boolean;
  promptInstall: () => Promise<"accepted" | "dismissed" | "ios" | "unavailable">;
}

export function usePWAInstall(): PWAInstallState {
  const [, setTick] = useState(0);
  const [isIOS, setIsIOS] = useState(false);
  const [isFirefox, setIsFirefox] = useState(false);
  const [isSafari, setIsSafari] = useState(false);

  useEffect(() => {
    const bump = () => setTick((t) => t + 1);
    promptSubscribers.add(bump);

    const ua = window.navigator.userAgent;
    const ios =
      /iPad|iPhone|iPod/.test(ua) && !(window as Window & { MSStream?: unknown }).MSStream;
    const firefox = /Firefox\//i.test(ua);
    const safari = /Safari\//i.test(ua) && !/Chrome|Chromium|Edg\//i.test(ua);
    setIsIOS(ios);
    setIsFirefox(firefox);
    setIsSafari(safari);

    const checkStandalone = () => {
      const standaloneNow =
        window.matchMedia?.("(display-mode: standalone)").matches ||
        window.matchMedia?.("(display-mode: window-controls-overlay)").matches ||
        (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
      if (standaloneNow && !globalInstalled) {
        globalInstalled = true;
        bump();
      }
    };
    checkStandalone();

    const mq = window.matchMedia?.("(display-mode: standalone)");
    mq?.addEventListener?.("change", checkStandalone);

    return () => {
      promptSubscribers.delete(bump);
      mq?.removeEventListener?.("change", checkStandalone);
    };
  }, []);

  const promptInstall = async (): Promise<"accepted" | "dismissed" | "ios" | "unavailable"> => {
    if (globalDeferredPrompt) {
      await globalDeferredPrompt.prompt();
      const { outcome } = await globalDeferredPrompt.userChoice;
      globalDeferredPrompt = null;
      if (outcome === "accepted") {
        globalInstalled = true;
      }
      notifySubscribers();
      return outcome;
    }
    if (isIOS && !globalInstalled) return "ios";
    return "unavailable";
  };

  return {
    isInstallable: Boolean(globalDeferredPrompt),
    isInstalled: globalInstalled,
    isIOS,
    isFirefox,
    isSafari,
    promptInstall,
  };
}

export function useOnlineStatus(): boolean {
  const [online, setOnline] = useState(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  return online;
}

export function useSWUpdate(): { updateReady: boolean; applyUpdate: () => void } {
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
    let activeReg: ServiceWorkerRegistration | null = null;
    let reloading = false;

    const onControllerChange = () => {
      if (reloading) return;
      reloading = true;
      window.location.reload();
    };

    const watchInstalling = (reg: ServiceWorkerRegistration) => {
      if (reg.waiting && navigator.serviceWorker.controller) {
        setWaitingWorker(reg.waiting);
      }
      reg.addEventListener("updatefound", () => {
        const installing = reg.installing;
        if (!installing) return;
        installing.addEventListener("statechange", () => {
          if (installing.state === "installed" && navigator.serviceWorker.controller) {
            setWaitingWorker(installing);
          }
        });
      });
    };

    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
    navigator.serviceWorker
      .getRegistration()
      .then((reg) => {
        if (reg) {
          activeReg = reg;
          watchInstalling(reg);
        }
      })
      .catch(() => undefined);

    return () => {
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
      void activeReg;
    };
  }, []);

  const applyUpdate = () => {
    if (waitingWorker) {
      waitingWorker.postMessage({ type: "SKIP_WAITING" });
    } else {
      window.location.reload();
    }
  };

  return { updateReady: Boolean(waitingWorker), applyUpdate };
}

const OFFLINE_READY_KEY = "cp_offline_ready_shown_v1";

export function useOfflineReadyToast(): {
  showOfflineReady: boolean;
  dismissOfflineReady: () => void;
} {
  const [showOfflineReady, setShowOfflineReady] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

    const alreadyShown = () => {
      try {
        return localStorage.getItem(OFFLINE_READY_KEY) === "1";
      } catch {
        return false;
      }
    };

    let timer: number | null = null;
    const triggerToast = () => {
      if (alreadyShown()) return;
      try {
        localStorage.setItem(OFFLINE_READY_KEY, "1");
      } catch {
        // Ignore storage restrictions
      }
      setShowOfflineReady(true);
      timer = window.setTimeout(() => {
        setShowOfflineReady(false);
      }, 6500);
    };

    const onMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === "OFFLINE_READY") {
        triggerToast();
      }
    };

    navigator.serviceWorker.addEventListener("message", onMessage);

    // Also handle the case where the SW already activated and cached before the listener attached
    navigator.serviceWorker
      .getRegistration()
      .then((reg) => {
        if (reg?.active && !alreadyShown()) {
          triggerToast();
        }
      })
      .catch(() => undefined);

    return () => {
      navigator.serviceWorker.removeEventListener("message", onMessage);
      if (timer !== null) window.clearTimeout(timer);
    };
  }, []);

  return {
    showOfflineReady,
    dismissOfflineReady: () => setShowOfflineReady(false),
  };
}
