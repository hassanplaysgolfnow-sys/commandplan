import { CloudRain, Headphones, Radio, Volume2, VolumeX, Waves } from "lucide-react";
import React, { useCallback, useEffect, useRef, useState } from "react";

export type AmbientChannelId = "brown" | "pink" | "rain" | "drone";

interface ChannelMixState {
  enabled: boolean;
  volume: number; // 0..100
}

interface AmbientMixerState {
  masterMuted: boolean;
  channels: Record<AmbientChannelId, ChannelMixState>;
}

const STORAGE_KEY = "cp_ambient_mix_v1";

const DEFAULT_STATE: AmbientMixerState = {
  masterMuted: false,
  channels: {
    brown: { enabled: false, volume: 45 },
    pink: { enabled: false, volume: 35 },
    rain: { enabled: false, volume: 45 },
    drone: { enabled: false, volume: 25 },
  },
};

function loadMixerState(): AmbientMixerState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<AmbientMixerState>;
    const clamp = (n: unknown, fb: number) =>
      typeof n === "number" && Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : fb;
    const readCh = (id: AmbientChannelId): ChannelMixState => ({
      enabled: Boolean(parsed.channels?.[id]?.enabled),
      volume: clamp(parsed.channels?.[id]?.volume, DEFAULT_STATE.channels[id].volume),
    });
    return {
      masterMuted: Boolean(parsed.masterMuted),
      channels: {
        brown: readCh("brown"),
        pink: readCh("pink"),
        rain: readCh("rain"),
        drone: readCh("drone"),
      },
    };
  } catch {
    return DEFAULT_STATE;
  }
}

function saveMixerState(state: AmbientMixerState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

interface RunningChannel {
  gain: GainNode;
  stop: () => void;
}

function createNoiseBuffer(ctx: AudioContext, kind: "brown" | "pink" | "white", seconds = 4): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = sampleRate * seconds;
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  if (kind === "white") {
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  if (kind === "brown") {
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.02 * white) / 1.02;
      data[i] = lastOut * 3.2;
    }
    return buffer;
  }

  // Paul Kellet's refined pink noise filter
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.09;
    b6 = white * 0.115926;
  }
  return buffer;
}

function buildChannel(ctx: AudioContext, id: AmbientChannelId, dest: AudioNode): RunningChannel {
  const gain = ctx.createGain();
  gain.gain.value = 0;
  gain.connect(dest);

  const stops: Array<() => void> = [];

  if (id === "brown") {
    const src = ctx.createBufferSource();
    src.buffer = createNoiseBuffer(ctx, "brown");
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 340;
    src.connect(filter);
    filter.connect(gain);
    src.start();
    stops.push(() => {
      src.stop();
      src.disconnect();
      filter.disconnect();
    });
  } else if (id === "pink") {
    const src = ctx.createBufferSource();
    src.buffer = createNoiseBuffer(ctx, "pink");
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1800;
    src.connect(filter);
    filter.connect(gain);
    src.start();
    stops.push(() => {
      src.stop();
      src.disconnect();
      filter.disconnect();
    });
  } else if (id === "rain") {
    const src = ctx.createBufferSource();
    src.buffer = createNoiseBuffer(ctx, "white");
    src.loop = true;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 650;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 3200;

    // Gentle LFO modulating rainfall density
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.16;
    lfoGain.gain.value = 450;
    lfo.connect(lfoGain);
    lfoGain.connect(lp.frequency);

    src.connect(hp);
    hp.connect(lp);
    lp.connect(gain);
    src.start();
    lfo.start();
    stops.push(() => {
      src.stop();
      lfo.stop();
      src.disconnect();
      lfo.disconnect();
      lfoGain.disconnect();
      hp.disconnect();
      lp.disconnect();
    });
  } else {
    // Gentle Drone: warm harmonic fifth (110 Hz + 164.81 Hz + subtle detuned octave)
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 420;
    lp.connect(gain);

    const freqs = [
      { f: 110, type: "sine" as OscillatorType, level: 0.42 },
      { f: 164.81, type: "triangle" as OscillatorType, level: 0.18 },
      { f: 220.4, type: "sine" as OscillatorType, level: 0.14 },
    ];
    const oscs: OscillatorNode[] = [];
    const subGains: GainNode[] = [];
    freqs.forEach(({ f, type, level }) => {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = level;
      osc.connect(g);
      g.connect(lp);
      osc.start();
      oscs.push(osc);
      subGains.push(g);
    });

    const breath = ctx.createOscillator();
    const breathGain = ctx.createGain();
    breath.frequency.value = 0.11;
    breathGain.gain.value = 0.06;
    breath.connect(breathGain);
    breathGain.connect(subGains[1].gain);
    breath.start();

    stops.push(() => {
      oscs.forEach((o) => {
        o.stop();
        o.disconnect();
      });
      subGains.forEach((g) => g.disconnect());
      breath.stop();
      breath.disconnect();
      breathGain.disconnect();
      lp.disconnect();
    });
  }

  return {
    gain,
    stop: () => {
      try {
        stops.forEach((fn) => fn());
        gain.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    },
  };
}

const CHANNEL_META: Array<{
  id: AmbientChannelId;
  label: string;
  desc: string;
  icon: React.ElementType;
  gainScale: number;
}> = [
  { id: "brown", label: "Brown Noise", desc: "Deep rumble", icon: Waves, gainScale: 0.45 },
  { id: "pink", label: "Pink Noise", desc: "Warm balance", icon: Radio, gainScale: 0.35 },
  { id: "rain", label: "Soft Rain", desc: "Filtered droplets", icon: CloudRain, gainScale: 0.28 },
  { id: "drone", label: "Gentle Drone", desc: "Warm fifth chord", icon: Headphones, gainScale: 0.22 },
];

interface AmbientSoundMixerProps {
  accentColor: string;
  textAccentColor: string;
}

export const AmbientSoundMixer: React.FC<AmbientSoundMixerProps> = ({
  accentColor,
  textAccentColor,
}) => {
  const [mix, setMix] = useState<AmbientMixerState>(() => loadMixerState());
  const [expanded, setExpanded] = useState(false);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const runningRef = useRef<Partial<Record<AmbientChannelId, RunningChannel>>>({});

  const ensureAudio = useCallback((): { ctx: AudioContext; master: GainNode } | null => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      if (!audioCtxRef.current) {
        const ctx = new AudioCtx();
        const master = ctx.createGain();
        master.gain.value = 1;
        master.connect(ctx.destination);
        audioCtxRef.current = ctx;
        masterGainRef.current = master;
      }
      if (audioCtxRef.current.state === "suspended") {
        void audioCtxRef.current.resume();
      }
      return { ctx: audioCtxRef.current, master: masterGainRef.current! };
    } catch {
      return null;
    }
  }, []);

  // Persist preference cleanly
  useEffect(() => {
    saveMixerState(mix);
  }, [mix]);

  // Synchronize Web Audio graph with mix state
  useEffect(() => {
    const anyEnabled = CHANNEL_META.some((c) => mix.channels[c.id].enabled);
    if (!anyEnabled && !audioCtxRef.current) return;

    const audio = anyEnabled ? ensureAudio() : audioCtxRef.current && masterGainRef.current
      ? { ctx: audioCtxRef.current, master: masterGainRef.current }
      : null;
    if (!audio) return;

    const now = audio.ctx.currentTime;
    audio.master.gain.setTargetAtTime(mix.masterMuted ? 0 : 1, now, 0.06);

    CHANNEL_META.forEach((meta) => {
      const chState = mix.channels[meta.id];
      const existing = runningRef.current[meta.id];
      if (chState.enabled) {
        const targetGain = (chState.volume / 100) * meta.gainScale;
        if (!existing) {
          const created = buildChannel(audio.ctx, meta.id, audio.master);
          created.gain.gain.setTargetAtTime(targetGain, now, 0.12);
          runningRef.current[meta.id] = created;
        } else {
          existing.gain.gain.setTargetAtTime(targetGain, now, 0.08);
        }
      } else if (existing) {
        existing.gain.gain.setTargetAtTime(0, now, 0.06);
        window.setTimeout(() => {
          const cur = runningRef.current[meta.id];
          if (cur === existing) {
            cur.stop();
            delete runningRef.current[meta.id];
          }
        }, 220);
      }
    });
  }, [mix, ensureAudio]);

  // Clean up audio nodes on unmount
  useEffect(() => {
    return () => {
      Object.values(runningRef.current).forEach((ch) => ch?.stop());
      runningRef.current = {};
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
        masterGainRef.current = null;
      }
    };
  }, []);

  const activeCount = CHANNEL_META.filter((c) => mix.channels[c.id].enabled).length;

  const toggleChannel = (id: AmbientChannelId) => {
    ensureAudio();
    setMix((prev) => ({
      ...prev,
      channels: {
        ...prev.channels,
        [id]: { ...prev.channels[id], enabled: !prev.channels[id].enabled },
      },
    }));
  };

  const setVolume = (id: AmbientChannelId, volume: number) => {
    setMix((prev) => ({
      ...prev,
      channels: {
        ...prev.channels,
        [id]: { ...prev.channels[id], volume },
      },
    }));
  };

  return (
    <div className="mt-4 pt-3.5 border-t border-slate-200 dark:border-white/[0.06]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white transition-colors"
        >
          <Headphones className="w-3.5 h-3.5" style={{ color: activeCount > 0 && !mix.masterMuted ? textAccentColor : undefined }} />
          <span>Ambient Sound Mixer</span>
          <span className="text-[11px] font-mono-tabular text-slate-400">
            {activeCount === 0
              ? "Off"
              : mix.masterMuted
                ? "Muted"
                : `${activeCount} active`}
          </span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              ensureAudio();
              setMix((prev) => ({ ...prev, masterMuted: !prev.masterMuted }));
            }}
            aria-label={mix.masterMuted ? "Unmute ambient mixer" : "Mute ambient mixer"}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] border border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            {mix.masterMuted ? (
              <>
                <VolumeX className="w-3 h-3 text-rose-400" />
                <span>Muted</span>
              </>
            ) : (
              <>
                <Volume2 className="w-3 h-3" />
                <span>Master</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="text-[11px] font-medium hover:underline"
            style={{ color: textAccentColor }}
          >
            {expanded ? "Hide" : "Mix"}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-3 animate-panel-enter">
          {CHANNEL_META.map((meta) => {
            const Icon = meta.icon;
            const ch = mix.channels[meta.id];
            return (
              <div
                key={meta.id}
                className={`p-3 rounded-lg border transition-colors space-y-2.5 ${
                  ch.enabled
                    ? "bg-slate-50 dark:bg-white/[0.045] border-slate-300 dark:border-white/20"
                    : "bg-slate-50/50 dark:bg-white/[0.02] border-slate-200/80 dark:border-white/[0.06]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => toggleChannel(meta.id)}
                    className="flex items-center gap-2 text-left min-w-0 flex-1"
                  >
                    <Icon
                      className="w-3.5 h-3.5 shrink-0"
                      style={ch.enabled ? { color: textAccentColor } : undefined}
                    />
                    <span className="min-w-0">
                      <span className="block text-xs font-medium text-slate-900 dark:text-white truncate">
                        {meta.label}
                      </span>
                      <span className="block text-[10px] text-slate-400 truncate">
                        {meta.desc}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleChannel(meta.id)}
                    aria-pressed={ch.enabled}
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold transition-colors shrink-0 ${
                      ch.enabled
                        ? "text-slate-950"
                        : "bg-slate-200/70 dark:bg-white/[0.07] text-slate-600 dark:text-slate-300"
                    }`}
                    style={ch.enabled ? { backgroundColor: accentColor } : undefined}
                  >
                    {ch.enabled ? "On" : "Off"}
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={ch.volume}
                    aria-label={`${meta.label} volume`}
                    onChange={(e) => setVolume(meta.id, Number(e.target.value))}
                    className="w-full h-1.5 accent-sky-400 cursor-pointer"
                    style={{ accentColor }}
                  />
                  <span className="font-mono-tabular text-[10px] text-slate-500 dark:text-slate-400 w-7 text-right shrink-0">
                    {ch.volume}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
