import { describe, expect, it } from 'vitest';
import type { CookingSessionRecord, SnapshotStep } from '@/database/types';
import { buildLegacyV1Snapshot } from '../../../tests/fixtures/cookingStudioFixtures';
import {
  buildInitialInstructionStates,
  computeInstructionProgress,
  finishInstruction,
  getIncompleteOtherSteps,
  getNextPendingStepId,
  getNextStepId,
  getPreviousStepId,
  getStepDisplayTitle,
  getStepExcerpt,
  InvalidInstructionSetError,
  isFinalStep,
  isLegacyTaskShapedSession,
  normalizeSessionToInstructionModel,
  skipInstruction,
  undoInstruction,
  validateSnapshotSteps,
} from './instructionEngine';

const TEN_STEPS: SnapshotStep[] = Array.from({ length: 10 }, (_, idx) => ({
  stepId: `step-${idx + 1}`,
  order: idx + 1,
  text: `Instruction step number ${idx + 1} with cooking guidance.`,
  durationSeconds: null,
  durationSource: 'unspecified',
}));

const NOW = '2026-12-13T10:00:00.000Z';

describe('instructionEngine (V1 instruction-driven Cooking Studio)', () => {
  it('validates step sets and rejects empty or duplicate stepIds', () => {
    expect(() => validateSnapshotSteps([])).toThrowError(InvalidInstructionSetError);
    expect(() =>
      validateSnapshotSteps([
        {
          stepId: 'step-1',
          order: 1,
          text: 'A',
          durationSeconds: null,
          durationSource: 'unspecified',
        },
        {
          stepId: 'step-1',
          order: 2,
          text: 'B',
          durationSeconds: null,
          durationSource: 'unspecified',
        },
      ]),
    ).toThrowError(/Duplicate step IDs/);
  });

  it('computes honest instruction-based progress (completed/total), excludes skips from completedPercent, and enforces canFinishCooking >= 1 completed', () => {
    let states = buildInitialInstructionStates(TEN_STEPS);
    expect(computeInstructionProgress(TEN_STEPS, states)).toEqual({
      totalSteps: 10,
      completedCount: 0,
      skippedCount: 0,
      pendingCount: 10,
      completedPercent: 0,
      skippedPercent: 0,
      percentComplete: 0,
      allTerminal: false,
      canFinishCooking: false,
      allSkipped: false,
    });

    // Complete 3 instructions, skip 2 instructions
    states = finishInstruction(TEN_STEPS, states, 'step-1', NOW);
    states = finishInstruction(TEN_STEPS, states, 'step-2', NOW);
    states = finishInstruction(TEN_STEPS, states, 'step-3', NOW);
    states = skipInstruction(TEN_STEPS, states, 'step-4', NOW);
    states = skipInstruction(TEN_STEPS, states, 'step-5', NOW);

    const mid = computeInstructionProgress(TEN_STEPS, states);
    expect(mid.completedCount).toBe(3);
    expect(mid.skippedCount).toBe(2);
    expect(mid.pendingCount).toBe(5);
    expect(mid.completedPercent).toBe(30);
    expect(mid.skippedPercent).toBe(20);
    expect(mid.allTerminal).toBe(false);
    expect(mid.canFinishCooking).toBe(false);

    // Undo completion immediately decreases progress while preserving unrelated steps
    states = undoInstruction(TEN_STEPS, states, 'step-2');
    const afterUndoComplete = computeInstructionProgress(TEN_STEPS, states);
    expect(afterUndoComplete.completedCount).toBe(2);
    expect(afterUndoComplete.completedPercent).toBe(20);
    expect(afterUndoComplete.skippedCount).toBe(2);
    expect(states['step-2']?.status).toBe('Ready');
    expect(states['step-1']?.status).toBe('Completed');
    expect(states['step-4']?.status).toBe('Skipped');

    // Undo skip immediately decreases skipped count
    states = undoInstruction(TEN_STEPS, states, 'step-4');
    const afterUndoSkip = computeInstructionProgress(TEN_STEPS, states);
    expect(afterUndoSkip.skippedCount).toBe(1);
    expect(afterUndoSkip.completedCount).toBe(2);
    expect(states['step-4']?.status).toBe('Ready');
  });

  it('never enables canFinishCooking when ALL instructions are skipped (allSkipped === true)', () => {
    const twoSteps = TEN_STEPS.slice(0, 2);
    let states = buildInitialInstructionStates(twoSteps);
    states = skipInstruction(twoSteps, states, 'step-1', NOW);
    states = skipInstruction(twoSteps, states, 'step-2', NOW);

    const progress = computeInstructionProgress(twoSteps, states);
    expect(progress.allTerminal).toBe(true);
    expect(progress.allSkipped).toBe(true);
    expect(progress.canFinishCooking).toBe(false);
    expect(progress.completedPercent).toBe(0);
    expect(progress.skippedPercent).toBe(100);

    // Completing at least one step unlocks canFinishCooking
    states = finishInstruction(twoSteps, states, 'step-2', NOW);
    const updated = computeInstructionProgress(twoSteps, states);
    expect(updated.allTerminal).toBe(true);
    expect(updated.allSkipped).toBe(false);
    expect(updated.canFinishCooking).toBe(true);
    expect(updated.completedPercent).toBe(50);
    expect(updated.skippedPercent).toBe(50);
  });

  it('supports pure non-mutating previous/next/next-pending step navigation and excerpts', () => {
    const states = finishInstruction(
      TEN_STEPS,
      buildInitialInstructionStates(TEN_STEPS),
      'step-2',
      NOW,
    );
    expect(getPreviousStepId(TEN_STEPS, 'step-1')).toBeNull();
    expect(getPreviousStepId(TEN_STEPS, 'step-2')).toBe('step-1');
    expect(getNextStepId(TEN_STEPS, 'step-10')).toBeNull();
    expect(getNextStepId(TEN_STEPS, 'step-1')).toBe('step-2');
    expect(getNextPendingStepId(TEN_STEPS, states, 'step-1')).toBe('step-3');
    expect(getStepExcerpt(TEN_STEPS[0]!, 20)).toBe('Instruction step nu…');
  });

  it('non-destructively normalizes legacy parallel-task & single-task DAG sessions while preserving progress, cursor, and active timers', () => {
    const legacySnapshot = buildLegacyV1Snapshot();
    const legacySession: CookingSessionRecord = {
      sessionId: 'sess-legacy-1',
      recipeId: legacySnapshot.recipeId,
      status: 'Paused',
      servings: 4,
      startedAt: NOW,
      lastUpdatedAt: NOW,
      pausedAt: NOW,
      completedAt: null,
      activeDurationSeconds: 240,
      taskStates: {
        'task-prep-base': {
          taskId: 'task-prep-base',
          status: 'Completed',
          completedAt: NOW,
          skippedAt: null,
        },
        'task-simmer-gravy': {
          taskId: 'task-simmer-gravy',
          status: 'Active',
          completedAt: null,
          skippedAt: null,
          currentInstructionIndex: 0,
        },
        'task-toast-spices': {
          taskId: 'task-toast-spices',
          status: 'Skipped',
          completedAt: null,
          skippedAt: NOW,
        },
        'task-combine-finish': {
          taskId: 'task-combine-finish',
          status: 'Waiting',
          completedAt: null,
          skippedAt: null,
        },
      },
      timerStates: {
        'tmr-legacy': {
          timerId: 'tmr-legacy',
          taskId: 'task-simmer-gravy',
          totalDurationSeconds: 300,
          remainingSeconds: 180,
          status: 'Running',
          lastSavedAt: NOW,
          snoozeCount: 0,
        },
      },
      currentTaskId: 'task-simmer-gravy',
      recipeSnapshot: legacySnapshot,
      sessionDataVersion: 1,
      deletedAt: null,
      revision: 3,
    };

    expect(isLegacyTaskShapedSession(legacySession)).toBe(true);
    const normalized = normalizeSessionToInstructionModel(legacySession);
    expect(normalized.wasNormalizedFromLegacy).toBe(true);
    // Snapshot remains immutable
    expect(legacySession.recipeSnapshot.tasks[0]?.taskId).toBe('task-prep-base');
    // Step states mapped accurately from legacy tasks
    expect(normalized.stepStates['step-1']?.status).toBe('Completed');
    expect(normalized.stepStates['step-2']?.status).toBe('Ready');
    expect(normalized.stepStates['step-3']?.status).toBe('Skipped');
    expect(normalized.stepStates['step-4']?.status).toBe('Ready');
    expect(normalized.currentStepId).toBe('step-2');
    // Timer preserved and remapped onto originating step-2 with derived fallback label
    expect(normalized.timerStates['tmr-legacy']?.taskId).toBe('step-2');
    expect(normalized.timerStates['tmr-legacy']?.remainingSeconds).toBe(180);
    expect(normalized.timerStates['tmr-legacy']?.label).toBeTruthy();
  });

  it('detects final step, lists incomplete other steps (excluding Completed and Skipped), and formats display titles', () => {
    expect(isFinalStep(TEN_STEPS, 'step-10')).toBe(true);
    expect(isFinalStep(TEN_STEPS, 'step-1')).toBe(false);
    expect(isFinalStep([], 'step-1')).toBe(false);

    let states = buildInitialInstructionStates(TEN_STEPS);
    states = finishInstruction(TEN_STEPS, states, 'step-2', NOW);
    states = skipInstruction(TEN_STEPS, states, 'step-4', NOW);
    for (let i = 5; i <= 9; i += 1) {
      states = finishInstruction(TEN_STEPS, states, `step-${i}`, NOW);
    }

    // Only step-1 and step-3 remain incomplete when evaluating final step-10
    const remaining = getIncompleteOtherSteps(TEN_STEPS, states, 'step-10');
    expect(remaining.map((s) => s.stepId)).toEqual(['step-1', 'step-3']);

    // Once step-1 is completed and step-3 is skipped, zero incomplete other steps remain
    states = finishInstruction(TEN_STEPS, states, 'step-1', NOW);
    states = skipInstruction(TEN_STEPS, states, 'step-3', NOW);
    expect(getIncompleteOtherSteps(TEN_STEPS, states, 'step-10')).toEqual([]);

    // Display title prefers dedicated 1:1 task title and falls back to readable step excerpt
    expect(
      getStepDisplayTitle(TEN_STEPS[0]!, [
        {
          taskId: 'step-1',
          title: 'Temper whole spices',
          stepId: 'step-1',
          stepIds: ['step-1'],
          order: 1,
          dependsOn: [],
          durationSeconds: null,
          durationSource: 'unspecified',
        },
      ]),
    ).toBe('Temper whole spices');
    expect(getStepDisplayTitle(TEN_STEPS[0]!)).toBe(
      'Instruction step number 1 with cooking guidance.',
    );
  });
});
