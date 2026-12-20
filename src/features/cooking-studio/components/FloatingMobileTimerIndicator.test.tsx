import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { SnapshotStep, TimerStateRecord } from '@/database/types';
import { FloatingMobileTimerIndicator } from './FloatingMobileTimerIndicator';
import { selectActiveFloatingTimers } from './floatingTimerQueue';

const SAMPLE_STEPS: SnapshotStep[] = [
  {
    stepId: 'step-1',
    order: 1,
    text: 'Boil water',
    durationSeconds: 300,
    durationSource: 'extracted',
  },
  {
    stepId: 'step-2',
    order: 2,
    text: 'Simmer dal',
    durationSeconds: 600,
    durationSource: 'extracted',
  },
];

function makeTimer(
  id: string,
  remainingSeconds: number,
  status: TimerStateRecord['status'] = 'Running',
  totalDurationSeconds = 600,
): TimerStateRecord {
  return {
    timerId: id,
    taskId: 'step-1',
    label: `Timer ${id}`,
    totalDurationSeconds,
    remainingSeconds,
    status,
    snoozeCount: 0,
    lastSavedAt: '2026-12-21T00:00:00.000Z',
  };
}

describe('FloatingMobileTimerIndicator & active timer queue (UX-D5)', () => {
  it('displays only active/running timers, caps visible count at 4 sorted by least remaining time, and queues extras', () => {
    const timers: Record<string, TimerStateRecord> = {
      t1: makeTimer('t1', 300, 'Running'),
      t2: makeTimer('t2', 45, 'Running'),
      t3: makeTimer('t3', 180, 'Running'),
      t4: makeTimer('t4', 120, 'Running'),
      t5: makeTimer('t5', 90, 'Running'),
      t6: makeTimer('t6', 25, 'Running'),
      tExpired: makeTimer('tExpired', 0, 'Expired'),
      tPaused: makeTimer('tPaused', 10, 'Paused'),
      tDismissed: makeTimer('tDismissed', 0, 'Dismissed'),
    };

    const result = selectActiveFloatingTimers(timers);
    expect(result.visible.map((t) => t.timerId)).toEqual(['t6', 't2', 't5', 't4']);
    expect(result.queuedCount).toBe(2);
  });

  it('automatically promotes queued timers when a visible timer completes or pauses, and hides when none run', async () => {
    const user = userEvent.setup();
    const onSelectTimer = vi.fn();

    const initialTimers: Record<string, TimerStateRecord> = {
      t1: makeTimer('t1', 30, 'Running'),
      t2: makeTimer('t2', 60, 'Running'),
      t3: makeTimer('t3', 90, 'Running'),
      t4: makeTimer('t4', 120, 'Running'),
      t5: makeTimer('t5', 150, 'Running'),
    };

    const { rerender } = render(
      <FloatingMobileTimerIndicator
        timerStates={initialTimers}
        steps={SAMPLE_STEPS}
        onSelectTimer={onSelectTimer}
      />,
    );

    const region = screen.getByTestId('floating-mobile-timers');
    expect(region).toHaveAttribute('data-queued-count', '1');
    expect(screen.getAllByRole('button')).toHaveLength(4);
    expect(screen.getByTestId('floating-timer-indicator-t1')).toHaveTextContent('00:30');
    expect(screen.queryByTestId('floating-timer-indicator-t5')).not.toBeInTheDocument();

    // Tapping an indicator scrolls to its timer without removing it
    await user.click(screen.getByTestId('floating-timer-indicator-t1'));
    expect(onSelectTimer).toHaveBeenCalledWith('t1');
    expect(screen.getByTestId('floating-timer-indicator-t1')).toBeInTheDocument();

    // When t1 completes (Expired), it disappears from floating indicators and t5 promotes cleanly
    rerender(
      <FloatingMobileTimerIndicator
        timerStates={{
          ...initialTimers,
          t1: makeTimer('t1', 0, 'Expired'),
        }}
        steps={SAMPLE_STEPS}
        onSelectTimer={onSelectTimer}
      />,
    );

    expect(screen.queryByTestId('floating-timer-indicator-t1')).not.toBeInTheDocument();
    expect(screen.getByTestId('floating-timer-indicator-t5')).toHaveTextContent('02:30');
    expect(screen.getByTestId('floating-mobile-timers')).toHaveAttribute('data-queued-count', '0');

    // When zero timers are running (only Expired/Paused remain), indicator renders nothing
    rerender(
      <FloatingMobileTimerIndicator
        timerStates={{
          t1: makeTimer('t1', 0, 'Expired'),
          t2: makeTimer('t2', 45, 'Paused'),
        }}
        steps={SAMPLE_STEPS}
        onSelectTimer={onSelectTimer}
      />,
    );

    expect(screen.queryByTestId('floating-mobile-timers')).not.toBeInTheDocument();
  });
});
