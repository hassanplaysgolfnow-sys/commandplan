import { BuiltInSoundId } from "../types";
import { getCustomAudioUrl } from "./soundStorage";

let sharedAudioCtx: AudioContext | null = null;
let activeAudioEl: HTMLAudioElement | null = null;
let activeObjectUrl: string | null = null;
let alarmInterval: number | null = null;

function releaseActiveAudio() {
  if (activeAudioEl) {
    activeAudioEl.pause();
    activeAudioEl.currentTime = 0;
    activeAudioEl = null;
  }
  if (activeObjectUrl) {
    URL.revokeObjectURL(activeObjectUrl);
    activeObjectUrl = null;
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === "suspended") {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function playBuiltInTone(soundId: BuiltInSoundId, volume: number) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const vol = Math.max(0.01, Math.min(1, volume)) * 0.28;
  const now = ctx.currentTime;

  if (soundId === "soft-chime") {
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(vol, now + idx * 0.11 + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.11 + 0.48);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.52);
    });
  } else if (soundId === "digital-beep") {
    [987.77, 1318.51].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(freq, now + idx * 0.13);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.13);
      gain.gain.exponentialRampToValueAtTime(vol * 0.55, now + idx * 0.13 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.13 + 0.11);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.13);
      osc.stop(now + idx * 0.13 + 0.12);
    });
  } else if (soundId === "urgent-alarm") {
    [880, 1046.5, 880, 1046.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(vol * 1.1, now + idx * 0.14 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.13);
    });
  } else if (soundId === "zen-bell") {
    [392.0, 783.99].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(idx === 0 ? vol * 1.1 : vol * 0.4, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 1.4);
    });
  } else {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(vol, now + idx * 0.09 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.09 + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.38);
    });
  }
}

export async function playAlertSound(
  soundId: string,
  muted: boolean,
  volume = 0.8
): Promise<void> {
  if (muted || volume <= 0) return;

  if (soundId.startsWith("custom:")) {
    const trackId = soundId.slice("custom:".length);
    const loaded = await getCustomAudioUrl(trackId);
    if (loaded) {
      try {
        releaseActiveAudio();
        const audio = new Audio(loaded.url);
        audio.volume = Math.max(0, Math.min(1, volume));
        activeAudioEl = audio;
        if (loaded.revoke) {
          activeObjectUrl = loaded.url;
          audio.addEventListener("ended", () => {
            if (activeObjectUrl === loaded.url) {
              URL.revokeObjectURL(loaded.url);
              activeObjectUrl = null;
            }
          });
        }
        await audio.play();
        return;
      } catch {
        if (loaded.revoke) URL.revokeObjectURL(loaded.url);
      }
    }
  }

  const builtIn: BuiltInSoundId =
    soundId === "digital-beep" ||
    soundId === "urgent-alarm" ||
    soundId === "zen-bell" ||
    soundId === "upbeat-arpeggio"
      ? soundId
      : "soft-chime";

  playBuiltInTone(builtIn, volume);
}

export async function startAlarmLoop(
  soundId: string,
  muted: boolean,
  volume = 0.8
): Promise<void> {
  stopAlarmLoop();
  if (muted || volume <= 0) return;

  if (soundId.startsWith("custom:")) {
    const trackId = soundId.slice("custom:".length);
    const loaded = await getCustomAudioUrl(trackId);
    if (loaded) {
      try {
        const audio = new Audio(loaded.url);
        audio.loop = true;
        audio.volume = Math.max(0, Math.min(1, volume));
        activeAudioEl = audio;
        if (loaded.revoke) {
          activeObjectUrl = loaded.url;
        }
        await audio.play();
        return;
      } catch {
        if (loaded.revoke) URL.revokeObjectURL(loaded.url);
      }
    }
  }

  const builtIn: BuiltInSoundId =
    soundId === "soft-chime" ||
    soundId === "digital-beep" ||
    soundId === "zen-bell" ||
    soundId === "upbeat-arpeggio"
      ? soundId
      : "urgent-alarm";

  playBuiltInTone(builtIn, volume);
  alarmInterval = window.setInterval(() => {
    playBuiltInTone(builtIn, volume);
  }, 1300);
}

export function stopAlarmLoop() {
  if (alarmInterval !== null) {
    window.clearInterval(alarmInterval);
    alarmInterval = null;
  }
  releaseActiveAudio();
}

export async function registerNotificationServiceWorker(): Promise<void> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  try {
    await navigator.serviceWorker.register("/sw.js");
  } catch {
    // Service worker registration may be blocked in certain sandbox contexts
  }
}

export async function sendDeviceNotification(
  title: string,
  body: string,
  options?: { requireInteraction?: boolean; tag?: string }
): Promise<boolean> {
  if (typeof window === "undefined" || !("Notification" in window)) return false;
  if (Notification.permission !== "granted") return false;

  const notifOptions: NotificationOptions = {
    body,
    icon: "/favicon.svg",
    requireInteraction: options?.requireInteraction ?? false,
    tag: options?.tag || `commandplan-${Date.now()}`,
  };

  try {
    new Notification(title, notifOptions);
    return true;
  } catch {
    if ("serviceWorker" in navigator) {
      try {
        const reg = await navigator.serviceWorker.ready;
        await reg.showNotification(title, notifOptions);
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }
}
