import type { NotificationSound } from '@/database/types';

export interface AudioContextLike {
  readonly state: 'suspended' | 'running' | 'closed' | string;
  readonly currentTime: number;
  readonly destination: AudioNode;
  resume(): Promise<void>;
  close?(): Promise<void>;
  createOscillator(): {
    type: OscillatorType;
    frequency: { setValueAtTime(value: number, startTime: number): void };
    connect(destination: unknown): void;
    start(when?: number): void;
    stop(when?: number): void;
  };
  createGain(): {
    gain: {
      setValueAtTime(value: number, startTime: number): void;
      exponentialRampToValueAtTime(value: number, endTime: number): void;
    };
    connect(destination: unknown): void;
  };
}

export type AudioContextFactory = () => AudioContextLike | null;

export interface TimerAudioPlaybackOptions {
  sound: NotificationSound;
  volume: number; // 0..100
  repeatUntilAcknowledged: boolean;
  enabled: boolean;
}

export interface TimerAudioStatus {
  readonly isPlaying: boolean;
  readonly audioBlocked: boolean;
  readonly audioUnavailable: boolean;
}

const REPEAT_CADENCE_MS = 3500;

function defaultAudioContextFactory(): AudioContextLike | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) {
    return null;
  }
  try {
    return new Ctor() as unknown as AudioContextLike;
  } catch {
    return null;
  }
}

interface ToneSpec {
  readonly frequency: number;
  readonly type: OscillatorType;
  readonly startOffsetSec: number;
  readonly durationSec: number;
  readonly gainScale: number;
}

function getToneSequence(sound: NotificationSound): readonly ToneSpec[] {
  switch (sound) {
    case 'classic_bell':
      return [
        { frequency: 880, type: 'sine', startOffsetSec: 0, durationSec: 0.7, gainScale: 1.0 },
        {
          frequency: 1760,
          type: 'triangle',
          startOffsetSec: 0,
          durationSec: 0.45,
          gainScale: 0.35,
        },
        { frequency: 1320, type: 'sine', startOffsetSec: 0.12, durationSec: 0.55, gainScale: 0.5 },
      ];
    case 'gentle_chime':
      return [
        { frequency: 523.25, type: 'sine', startOffsetSec: 0, durationSec: 0.45, gainScale: 0.8 },
        {
          frequency: 659.25,
          type: 'sine',
          startOffsetSec: 0.25,
          durationSec: 0.55,
          gainScale: 0.85,
        },
      ];
    case 'kitchen_buzzer':
      return [
        {
          frequency: 1046.5,
          type: 'square',
          startOffsetSec: 0,
          durationSec: 0.16,
          gainScale: 0.45,
        },
        {
          frequency: 1046.5,
          type: 'square',
          startOffsetSec: 0.22,
          durationSec: 0.16,
          gainScale: 0.45,
        },
        {
          frequency: 1046.5,
          type: 'square',
          startOffsetSec: 0.44,
          durationSec: 0.18,
          gainScale: 0.45,
        },
      ];
  }
}

/**
 * S7-D3 / D10 deterministic Web Audio synthesizer for timer alerts.
 * Zero bundled audio files, zero external dependencies, explicit autoplay/unavailable visual fallback.
 */
export class TimerAudioService {
  private readonly factory: AudioContextFactory;
  private context: AudioContextLike | null = null;
  private repeatTimer: ReturnType<typeof setInterval> | null = null;
  private status: TimerAudioStatus = {
    isPlaying: false,
    audioBlocked: false,
    audioUnavailable: false,
  };
  private readonly listeners = new Set<(status: TimerAudioStatus) => void>();

  constructor(factory: AudioContextFactory = defaultAudioContextFactory) {
    this.factory = factory;
  }

  getStatus(): TimerAudioStatus {
    return this.status;
  }

  subscribe(listener: (status: TimerAudioStatus) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private setStatus(partial: Partial<TimerAudioStatus>): void {
    const next: TimerAudioStatus = { ...this.status, ...partial };
    if (
      next.isPlaying === this.status.isPlaying &&
      next.audioBlocked === this.status.audioBlocked &&
      next.audioUnavailable === this.status.audioUnavailable
    ) {
      return;
    }
    this.status = next;
    for (const listener of this.listeners) {
      listener(this.status);
    }
  }

  private ensureContext(): AudioContextLike | null {
    if (this.context && this.context.state !== 'closed') {
      return this.context;
    }
    const created = this.factory();
    if (!created) {
      this.setStatus({ audioUnavailable: true, audioBlocked: false });
      return null;
    }
    this.context = created;
    this.setStatus({ audioUnavailable: false });
    return created;
  }

  /** Should be invoked inside a user gesture (e.g., Start Timer or Enable Alert Sound). */
  async unlock(): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx) {
      return false;
    }
    if (ctx.state === 'running') {
      this.setStatus({ audioBlocked: false });
      return true;
    }
    try {
      await ctx.resume();
      const unblocked = ctx.state === 'running';
      this.setStatus({ audioBlocked: !unblocked });
      return unblocked;
    } catch {
      this.setStatus({ audioBlocked: true });
      return false;
    }
  }

  async playOnce(sound: NotificationSound, volume: number): Promise<boolean> {
    const clampedVolume = Math.max(0, Math.min(100, volume));
    if (clampedVolume === 0) {
      return true;
    }

    const ctx = this.ensureContext();
    if (!ctx) {
      return false;
    }

    if (ctx.state !== 'running') {
      try {
        await ctx.resume();
      } catch {
        this.setStatus({ audioBlocked: true });
        return false;
      }
      if (ctx.state !== 'running') {
        this.setStatus({ audioBlocked: true });
        return false;
      }
    }

    this.setStatus({ audioBlocked: false });
    const baseGain = Math.max(0.001, (clampedVolume / 100) * 0.4);
    const now = ctx.currentTime;

    for (const tone of getToneSequence(sound)) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = tone.type;
      osc.frequency.setValueAtTime(tone.frequency, now + tone.startOffsetSec);

      const peak = Math.max(0.001, baseGain * tone.gainScale);
      gain.gain.setValueAtTime(peak, now + tone.startOffsetSec);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + tone.startOffsetSec + tone.durationSec);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + tone.startOffsetSec);
      osc.stop(now + tone.startOffsetSec + tone.durationSec + 0.02);
    }

    return true;
  }

  startRepeatingAlert(options: TimerAudioPlaybackOptions): void {
    this.stopRepeatingAlert();
    if (!options.enabled || options.volume <= 0) {
      return;
    }

    this.setStatus({ isPlaying: true });
    void this.playOnce(options.sound, options.volume);

    if (options.repeatUntilAcknowledged) {
      this.repeatTimer = setInterval(() => {
        void this.playOnce(options.sound, options.volume);
      }, REPEAT_CADENCE_MS);
    }
  }

  stopRepeatingAlert(): void {
    if (this.repeatTimer !== null) {
      clearInterval(this.repeatTimer);
      this.repeatTimer = null;
    }
    this.setStatus({ isPlaying: false });
  }

  dispose(): void {
    this.stopRepeatingAlert();
    if (this.context && typeof this.context.close === 'function') {
      void this.context.close().catch(() => {});
    }
    this.context = null;
    this.listeners.clear();
  }
}
