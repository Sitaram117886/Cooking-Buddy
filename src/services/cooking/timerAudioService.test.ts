import { afterEach, describe, expect, it, vi } from 'vitest';
import { TimerAudioService, type AudioContextLike } from './timerAudioService';

function createMockAudioContext(
  initialState: 'running' | 'suspended' = 'running',
  rejectResume = false,
) {
  let state: string = initialState;
  const startedOscillators: Array<{ type: OscillatorType; frequency: number }> = [];
  const gainPeaks: number[] = [];

  const ctx: AudioContextLike = {
    get state() {
      return state;
    },
    currentTime: 10,
    destination: {} as AudioNode,
    resume: vi.fn(async () => {
      if (rejectResume) {
        throw new Error('Autoplay blocked');
      }
      state = 'running';
    }),
    close: vi.fn(async () => {
      state = 'closed';
    }),
    createOscillator: () => {
      const osc = {
        type: 'sine' as OscillatorType,
        frequency: {
          setValueAtTime: vi.fn((freq: number) => {
            startedOscillators.push({ type: osc.type, frequency: freq });
          }),
        },
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
      return osc;
    },
    createGain: () => ({
      gain: {
        setValueAtTime: vi.fn((val: number) => {
          gainPeaks.push(val);
        }),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
    }),
  };

  return { ctx, startedOscillators, gainPeaks };
}

describe('TimerAudioService (S7-D3 & D10)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('synthesizes classic_bell, gentle_chime, and kitchen_buzzer scaled by volume and repeats until stopped', async () => {
    vi.useFakeTimers();
    const mock = createMockAudioContext('running');
    const service = new TimerAudioService(() => mock.ctx);

    await service.playOnce('classic_bell', 80);
    expect(mock.startedOscillators.length).toBe(3);
    expect(mock.gainPeaks[0]).toBeCloseTo(0.32, 3);

    await service.playOnce('gentle_chime', 50);
    expect(mock.startedOscillators.length).toBe(5);

    await service.playOnce('kitchen_buzzer', 100);
    expect(mock.startedOscillators.length).toBe(8);

    // Repeating alert stops cleanly on stopRepeatingAlert
    const beforeRepeat = mock.startedOscillators.length;
    service.startRepeatingAlert({
      sound: 'classic_bell',
      volume: 80,
      repeatUntilAcknowledged: true,
      enabled: true,
    });
    expect(service.getStatus().isPlaying).toBe(true);
    await vi.advanceTimersByTimeAsync(7_200);
    expect(mock.startedOscillators.length).toBeGreaterThan(beforeRepeat + 3);

    service.stopRepeatingAlert();
    const afterStop = mock.startedOscillators.length;
    await vi.advanceTimersByTimeAsync(7_200);
    expect(mock.startedOscillators.length).toBe(afterStop);
    expect(service.getStatus().isPlaying).toBe(false);
    service.dispose();
  });

  it('flags audioBlocked cleanly when autoplay blocks resume, and audioUnavailable when Web Audio is missing', async () => {
    const blocked = createMockAudioContext('suspended', true);
    const blockedService = new TimerAudioService(() => blocked.ctx);
    const played = await blockedService.playOnce('classic_bell', 80);
    expect(played).toBe(false);
    expect(blockedService.getStatus().audioBlocked).toBe(true);
    blockedService.dispose();

    const missingService = new TimerAudioService(() => null);
    expect(await missingService.playOnce('classic_bell', 80)).toBe(false);
    expect(missingService.getStatus().audioUnavailable).toBe(true);
    missingService.dispose();
  });
});
