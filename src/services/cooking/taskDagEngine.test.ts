import { describe, expect, it } from 'vitest';
import type { SnapshotTask, TimerStateRecord } from '@/database/types';
import {
  buildDiamondDagTasks,
  buildMultiRootParallelTasks,
} from '../../../tests/fixtures/cookingStudioFixtures';
import {
  InvalidTaskGraphError,
  applyInitialTaskAutoStart,
  assessTaskStarted,
  buildInitialTaskStates,
  canSessionAutoComplete,
  canUndoTask,
  completeTask,
  computeSessionProgress,
  getBlockingDependencyIds,
  getNextAvailableTaskId,
  getPreviousTaskId,
  getTransitiveDependents,
  markTaskStarted,
  recalculateTaskStates,
  setTaskInstructionIndex,
  skipTask,
  startTask,
  undoTask,
  validateTaskDag,
} from './taskDagEngine';

const T0 = '2026-12-12T10:00:00.000Z';
const T1 = '2026-12-12T10:05:00.000Z';
const T2 = '2026-12-12T10:10:00.000Z';

describe('taskDagEngine', () => {
  describe('DAG validation', () => {
    it('validates diamond and multi-root parallel DAGs deterministically', () => {
      const diamond = validateTaskDag(buildDiamondDagTasks());
      expect(diamond.topologicalOrder).toEqual([
        'task-prep-base',
        'task-simmer-gravy',
        'task-toast-spices',
        'task-combine-finish',
      ]);

      const parallel = validateTaskDag(buildMultiRootParallelTasks());
      expect(parallel.topologicalOrder).toEqual([
        'task-boil-rice',
        'task-temper-dal',
        'task-plate-meal',
      ]);
    });

    it('rejects empty task list', () => {
      expect(() => validateTaskDag([])).toThrowError(InvalidTaskGraphError);
      try {
        validateTaskDag([]);
      } catch (err) {
        expect((err as InvalidTaskGraphError).code).toBe('EMPTY_TASKS');
      }
    });

    it('rejects duplicate task IDs', () => {
      const tasks: SnapshotTask[] = [
        {
          taskId: 'task-1',
          stepId: 'step-1',
          order: 1,
          dependsOn: [],
          durationSeconds: null,
          durationSource: 'unspecified',
        },
        {
          taskId: 'task-1',
          stepId: 'step-1',
          order: 2,
          dependsOn: [],
          durationSeconds: null,
          durationSource: 'unspecified',
        },
      ];
      expect(() => validateTaskDag(tasks)).toThrowError(/Duplicate task IDs/);
    });

    it('rejects self-dependencies', () => {
      const tasks: SnapshotTask[] = [
        {
          taskId: 'task-1',
          stepId: 'step-1',
          order: 1,
          dependsOn: ['task-1'],
          durationSeconds: null,
          durationSource: 'unspecified',
        },
      ];
      try {
        validateTaskDag(tasks);
        expect.unreachable();
      } catch (err) {
        expect(err).toBeInstanceOf(InvalidTaskGraphError);
        expect((err as InvalidTaskGraphError).code).toBe('SELF_DEPENDENCY');
      }
    });

    it('rejects dangling dependencies', () => {
      const tasks: SnapshotTask[] = [
        {
          taskId: 'task-1',
          stepId: 'step-1',
          order: 1,
          dependsOn: ['task-missing'],
          durationSeconds: null,
          durationSource: 'unspecified',
        },
      ];
      try {
        validateTaskDag(tasks);
        expect.unreachable();
      } catch (err) {
        expect(err).toBeInstanceOf(InvalidTaskGraphError);
        expect((err as InvalidTaskGraphError).code).toBe('DANGLING_DEPENDENCY');
      }
    });

    it('rejects directed cycles', () => {
      const tasks: SnapshotTask[] = [
        {
          taskId: 'task-a',
          stepId: 'step-1',
          order: 1,
          dependsOn: ['task-c'],
          durationSeconds: null,
          durationSource: 'unspecified',
        },
        {
          taskId: 'task-b',
          stepId: 'step-2',
          order: 2,
          dependsOn: ['task-a'],
          durationSeconds: null,
          durationSource: 'unspecified',
        },
        {
          taskId: 'task-c',
          stepId: 'step-3',
          order: 3,
          dependsOn: ['task-b'],
          durationSeconds: null,
          durationSource: 'unspecified',
        },
      ];
      try {
        validateTaskDag(tasks);
        expect.unreachable();
      } catch (err) {
        expect(err).toBeInstanceOf(InvalidTaskGraphError);
        expect((err as InvalidTaskGraphError).code).toBe('CYCLE_DETECTED');
      }
    });
  });

  describe('Ready/Waiting recalculation, Complete, Skip, and Parallelism', () => {
    it('unlocks parallel branches on diamond DAG and holds join node until both branches finish', () => {
      const tasks = buildDiamondDagTasks();
      let states = buildInitialTaskStates(tasks);

      expect(states['task-prep-base']?.status).toBe('Ready');
      expect(states['task-simmer-gravy']?.status).toBe('Waiting');
      expect(states['task-toast-spices']?.status).toBe('Waiting');
      expect(states['task-combine-finish']?.status).toBe('Waiting');

      states = completeTask(tasks, states, 'task-prep-base', T0);
      expect(states['task-prep-base']?.status).toBe('Completed');
      expect(states['task-simmer-gravy']?.status).toBe('Ready');
      expect(states['task-toast-spices']?.status).toBe('Ready');
      expect(states['task-combine-finish']?.status).toBe('Waiting');
      expect(getBlockingDependencyIds(tasks, states, 'task-combine-finish')).toEqual([
        'task-simmer-gravy',
        'task-toast-spices',
      ]);

      // Skip one parallel branch and complete the other
      states = skipTask(tasks, states, 'task-toast-spices', T1);
      expect(states['task-combine-finish']?.status).toBe('Waiting');
      expect(getBlockingDependencyIds(tasks, states, 'task-combine-finish')).toEqual([
        'task-simmer-gravy',
      ]);

      states = completeTask(tasks, states, 'task-simmer-gravy', T2);
      expect(states['task-combine-finish']?.status).toBe('Ready');

      const progress = computeSessionProgress(tasks, states);
      expect(progress).toEqual({
        totalTasks: 4,
        completedCount: 2,
        skippedCount: 1,
        activeCount: 0,
        readyCount: 1,
        waitingCount: 0,
        doneCount: 3,
        completedPercent: 50,
        skippedPercent: 25,
        percentComplete: 50,
        allDone: false,
      });
    });

    it('forbids completing or skipping a Waiting task', () => {
      const tasks = buildDiamondDagTasks();
      const states = buildInitialTaskStates(tasks);
      expect(() => completeTask(tasks, states, 'task-simmer-gravy', T0)).toThrowError(
        /cannot be completed/,
      );
      expect(() => skipTask(tasks, states, 'task-simmer-gravy', T0)).toThrowError(
        /cannot be skipped/,
      );
    });
  });

  describe('Dependency-aware Undo & started-execution evidence', () => {
    it('allows Undo when dependents are still Ready (unstarted) and demotes them back to Waiting', () => {
      const tasks = buildDiamondDagTasks();
      let states = buildInitialTaskStates(tasks);
      states = completeTask(tasks, states, 'task-prep-base', T0);

      const undoResult = undoTask(tasks, states, {}, 'task-prep-base');
      expect(undoResult.ok).toBe(true);
      if (undoResult.ok) {
        expect(undoResult.taskStates['task-prep-base']?.status).toBe('Ready');
        expect(undoResult.taskStates['task-simmer-gravy']?.status).toBe('Waiting');
        expect(undoResult.taskStates['task-toast-spices']?.status).toBe('Waiting');
        expect(undoResult.demotedTaskIds).toEqual(['task-simmer-gravy', 'task-toast-spices']);
      }
    });

    it('blocks Undo when a direct or transitive dependent is Completed or Skipped', () => {
      const tasks = buildDiamondDagTasks();
      let states = buildInitialTaskStates(tasks);
      states = completeTask(tasks, states, 'task-prep-base', T0);
      states = skipTask(tasks, states, 'task-toast-spices', T1);

      const check = canUndoTask(tasks, states, {}, 'task-prep-base');
      expect(check.allowed).toBe(false);
      expect(check.blockingTaskIds).toEqual(['task-toast-spices']);

      const result = undoTask(tasks, states, {}, 'task-prep-base');
      expect(result.ok).toBe(false);
    });

    it('blocks Undo when a dependent has a timer (Running, Paused, Expired, Idle) OR after timer reset/cancel because startedAt is preserved', () => {
      const tasks = buildDiamondDagTasks();
      let states = buildInitialTaskStates(tasks);
      states = completeTask(tasks, states, 'task-prep-base', T0);

      // 1. Timer created/running on dependent task-simmer-gravy
      const timer: TimerStateRecord = {
        timerId: 'tmr-1',
        taskId: 'task-simmer-gravy',
        totalDurationSeconds: 300,
        remainingSeconds: 250,
        status: 'Running',
        lastSavedAt: T1,
        snoozeCount: 0,
      };
      states = markTaskStarted(states, 'task-simmer-gravy', T1);
      expect(assessTaskStarted('task-simmer-gravy', states, { 'tmr-1': timer }).started).toBe(true);
      expect(canUndoTask(tasks, states, { 'tmr-1': timer }, 'task-prep-base').allowed).toBe(false);

      // 2. Even if timer is later cancelled and removed from timerStates, startedAt preserves execution evidence!
      const afterCancelStates = recalculateTaskStates(tasks, states);
      expect(afterCancelStates['task-simmer-gravy']?.startedAt).toBe(T1);
      const afterCancelUndo = undoTask(tasks, afterCancelStates, {}, 'task-prep-base');
      expect(afterCancelUndo.ok).toBe(false);
      if (!afterCancelUndo.ok) {
        expect(afterCancelUndo.blockingTaskIds).toEqual(['task-simmer-gravy']);
      }
    });

    it('computes transitive dependents accurately across diamond DAG', () => {
      const tasks = buildDiamondDagTasks();
      expect(getTransitiveDependents(tasks, 'task-prep-base')).toEqual([
        'task-simmer-gravy',
        'task-toast-spices',
        'task-combine-finish',
      ]);
      expect(getTransitiveDependents(tasks, 'task-combine-finish')).toEqual([]);
    });
  });

  describe('Previous and Next Available navigation', () => {
    it('navigates Previous sequentially and Next Available across Ready parallel branches', () => {
      const tasks = buildDiamondDagTasks();
      let states = buildInitialTaskStates(tasks);
      expect(getPreviousTaskId(tasks, 'task-prep-base')).toBeNull();
      expect(getPreviousTaskId(tasks, 'task-simmer-gravy')).toBe('task-prep-base');
      expect(getNextAvailableTaskId(tasks, states, 'task-prep-base')).toBeNull();

      states = completeTask(tasks, states, 'task-prep-base', T0);
      expect(getNextAvailableTaskId(tasks, states, 'task-prep-base')).toBe('task-simmer-gravy');
      expect(getNextAvailableTaskId(tasks, states, 'task-simmer-gravy')).toBe('task-toast-spices');
      // Wraps back to earlier still-Ready parallel branch
      expect(getNextAvailableTaskId(tasks, states, 'task-toast-spices')).toBe('task-simmer-gravy');
    });
  });

  describe('UX-D3 Active state, auto-start policy & Finding 2 Undo rollback', () => {
    it('auto-starts ONLY when exactly one root task exists and keeps multi-root tasks Ready', () => {
      const singleRootTasks = buildDiamondDagTasks();
      const singleInitial = buildInitialTaskStates(singleRootTasks);
      const singleResult = applyInitialTaskAutoStart(singleRootTasks, singleInitial, T0);
      expect(singleResult.autoStartedTaskId).toBe('task-prep-base');
      expect(singleResult.taskStates['task-prep-base']?.status).toBe('Active');
      expect(singleResult.taskStates['task-prep-base']?.stopwatchRunning).toBe(true);

      const multiRootTasks = buildMultiRootParallelTasks();
      const multiInitial = buildInitialTaskStates(multiRootTasks);
      const multiResult = applyInitialTaskAutoStart(multiRootTasks, multiInitial, T0);
      expect(multiResult.autoStartedTaskId).toBeNull();
      const rootIds = multiRootTasks.filter((t) => t.dependsOn.length === 0).map((t) => t.taskId);
      expect(rootIds.length).toBeGreaterThanOrEqual(2);
      for (const rootId of rootIds) {
        expect(multiResult.taskStates[rootId]?.status).toBe('Ready');
      }
    });

    it('never starts a stopwatch for action-only tasks (stopwatchEligible: false)', () => {
      const tasks: SnapshotTask[] = [
        {
          taskId: 'task-chop',
          title: 'Chop Salad',
          stepId: 'step-1',
          stepIds: ['step-1', 'step-2'],
          order: 1,
          dependsOn: [],
          stopwatchEligible: false,
          durationSeconds: null,
          durationSource: 'unspecified',
        },
      ];
      let states = buildInitialTaskStates(tasks);
      states = startTask(tasks, states, 'task-chop', T0);
      expect(states['task-chop']?.status).toBe('Active');
      expect(states['task-chop']?.stopwatchRunning).toBe(false);

      states = setTaskInstructionIndex(states, 'task-chop', 1, 2);
      expect(states['task-chop']?.currentInstructionIndex).toBe(1);
    });

    it('Finding 2: undoing T2 with zero timer/stopwatch work clears stale startedAt so T1 can be undone, while preserving startedAt if stopwatch elapsed', () => {
      const tasks = buildDiamondDagTasks();
      let states = buildInitialTaskStates(tasks);
      states = completeTask(tasks, states, 'task-prep-base', T0);
      states = completeTask(tasks, states, 'task-toast-spices', T1);

      // T1 cannot be undone while T2 is completed
      expect(canUndoTask(tasks, states, {}, 'task-prep-base').allowed).toBe(false);

      // Undo T2 (had zero timers and zero stopwatch elapsed seconds)
      const undoT2 = undoTask(tasks, states, {}, 'task-toast-spices');
      expect(undoT2.ok).toBe(true);
      if (undoT2.ok) {
        expect(undoT2.taskStates['task-toast-spices']?.status).toBe('Ready');
        expect(undoT2.taskStates['task-toast-spices']?.startedAt).toBeNull();
        // Now T1 CAN be undone cleanly!
        const undoT1 = undoTask(tasks, undoT2.taskStates, {}, 'task-prep-base');
        expect(undoT1.ok).toBe(true);
      }

      // Contrast: if T2 accumulated stopwatch elapsed seconds, startedAt is preserved and blocks T1 undo!
      let statesWithSw = buildInitialTaskStates(tasks);
      statesWithSw = completeTask(tasks, statesWithSw, 'task-prep-base', T0);
      statesWithSw = startTask(tasks, statesWithSw, 'task-toast-spices', T1);
      statesWithSw = {
        ...statesWithSw,
        'task-toast-spices': {
          ...statesWithSw['task-toast-spices']!,
          stopwatchElapsedSeconds: 45,
        },
      };
      statesWithSw = completeTask(tasks, statesWithSw, 'task-toast-spices', T2);
      const undoT2Sw = undoTask(tasks, statesWithSw, {}, 'task-toast-spices');
      expect(undoT2Sw.ok).toBe(true);
      if (undoT2Sw.ok) {
        expect(undoT2Sw.taskStates['task-toast-spices']?.startedAt).toBe(T1);
        expect(canUndoTask(tasks, undoT2Sw.taskStates, {}, 'task-prep-base').allowed).toBe(false);
      }
    });

    it('counts Active tasks separately in computeSessionProgress', () => {
      const tasks = buildDiamondDagTasks();
      let states = buildInitialTaskStates(tasks);
      states = startTask(tasks, states, 'task-prep-base', T0);
      const summary = computeSessionProgress(tasks, states);
      expect(summary.activeCount).toBe(1);
      expect(summary.readyCount).toBe(0);
      expect(summary.waitingCount).toBe(3);
      expect(summary.completedPercent).toBe(0);
      expect(summary.skippedPercent).toBe(0);
      expect(summary.allDone).toBe(false);
    });

    it('canSessionAutoComplete blocks completion while any task is non-terminal or any timer is Running, Paused, or Expired', () => {
      const tasks = buildDiamondDagTasks();
      let states = buildInitialTaskStates(tasks);
      states = completeTask(tasks, states, 'task-prep-base', T0);
      states = completeTask(tasks, states, 'task-simmer-gravy', T1);
      states = skipTask(tasks, states, 'task-toast-spices', T1);

      expect(canSessionAutoComplete(tasks, states, {})).toBe(false);

      states = startTask(tasks, states, 'task-combine-finish', T2);
      const expiredTimer = {
        'tmr-final': {
          timerId: 'tmr-final',
          taskId: 'task-combine-finish',
          totalDurationSeconds: 1800,
          remainingSeconds: 0,
          status: 'Expired' as const,
          lastSavedAt: T2,
          snoozeCount: 0,
        },
      };
      expect(canSessionAutoComplete(tasks, states, expiredTimer)).toBe(false);

      states = completeTask(tasks, states, 'task-combine-finish', T2);
      expect(canSessionAutoComplete(tasks, states, expiredTimer)).toBe(false);
      expect(
        canSessionAutoComplete(tasks, states, {
          'tmr-final': { ...expiredTimer['tmr-final'], status: 'Running', remainingSeconds: 30 },
        }),
      ).toBe(false);
      expect(
        canSessionAutoComplete(tasks, states, {
          'tmr-final': { ...expiredTimer['tmr-final'], status: 'Paused', remainingSeconds: 30 },
        }),
      ).toBe(false);

      expect(
        canSessionAutoComplete(tasks, states, {
          'tmr-final': { ...expiredTimer['tmr-final'], status: 'Dismissed', remainingSeconds: 0 },
        }),
      ).toBe(true);
    });
  });
});
