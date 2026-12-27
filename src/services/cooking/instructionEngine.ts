import type {
  CookingSessionRecord,
  IsoTimestamp,
  SnapshotStep,
  SnapshotTask,
  TaskStateRecord,
  TimerStateRecord,
} from '@/database/types';

export type InstructionValidationErrorCode = 'EMPTY_STEPS' | 'DUPLICATE_STEP_ID';

export class InvalidInstructionSetError extends Error {
  readonly code: InstructionValidationErrorCode;
  readonly details: readonly string[];

  constructor(
    code: InstructionValidationErrorCode,
    message: string,
    details: readonly string[] = [],
  ) {
    super(message);
    this.name = 'InvalidInstructionSetError';
    this.code = code;
    this.details = details;
  }
}

export interface InstructionProgressSummary {
  readonly totalSteps: number;
  readonly completedCount: number;
  readonly skippedCount: number;
  readonly pendingCount: number;
  /** Completed instructions divided by total instructions (rounded 0–100; never inflated by skips). */
  readonly completedPercent: number;
  /** Skipped instructions divided by total instructions (rendered as separate muted segment). */
  readonly skippedPercent: number;
  /** Alias of completedPercent for backwards compatibility with progress consumers. */
  readonly percentComplete: number;
  /** True when every instruction is either Completed or Skipped. */
  readonly allTerminal: boolean;
  /**
   * True when all instructions are terminal AND at least one instruction has been Completed.
   * Per V1 specification, an all-skipped session never triggers final recipe completion.
   */
  readonly canFinishCooking: boolean;
  /** True when every instruction has been Skipped and zero instructions are Completed. */
  readonly allSkipped: boolean;
}

export interface NormalizedInstructionSession {
  readonly orderedSteps: readonly SnapshotStep[];
  readonly stepStates: Record<string, TaskStateRecord>;
  readonly timerStates: Record<string, TimerStateRecord>;
  readonly currentStepId: string;
  readonly wasNormalizedFromLegacy: boolean;
}

/** Deterministic ordering for SnapshotStep[] by `order` ascending, tie-broken by `stepId`. */
export function sortStepsDeterministically(steps: readonly SnapshotStep[]): SnapshotStep[] {
  return [...steps].sort((a, b) => a.order - b.order || a.stepId.localeCompare(b.stepId));
}

/** Validates that a snapshot contains at least one instruction with unique stepIds. */
export function validateSnapshotSteps(steps: readonly SnapshotStep[]): SnapshotStep[] {
  if (steps.length === 0) {
    throw new InvalidInstructionSetError(
      'EMPTY_STEPS',
      'Recipe snapshot must contain at least one instruction step.',
    );
  }

  const ordered = sortStepsDeterministically(steps);
  const seen = new Set<string>();
  const duplicates: string[] = [];

  for (const step of ordered) {
    if (seen.has(step.stepId)) {
      duplicates.push(step.stepId);
    } else {
      seen.add(step.stepId);
    }
  }

  if (duplicates.length > 0) {
    throw new InvalidInstructionSetError(
      'DUPLICATE_STEP_ID',
      `Duplicate step IDs detected: ${duplicates.join(', ')}.`,
      duplicates,
    );
  }

  return ordered;
}

/** Builds initial instruction states (all Pending / stored as `'Ready'` for Dexie v1 compatibility). */
export function buildInitialInstructionStates(
  steps: readonly SnapshotStep[],
): Record<string, TaskStateRecord> {
  const ordered = validateSnapshotSteps(steps);
  const states: Record<string, TaskStateRecord> = {};
  for (const step of ordered) {
    states[step.stepId] = {
      taskId: step.stepId,
      status: 'Ready',
      completedAt: null,
      skippedAt: null,
      startedAt: null,
    };
  }
  return states;
}

/** Marks ONLY `stepId` as Completed, leaving all other instructions untouched. */
export function finishInstruction(
  steps: readonly SnapshotStep[],
  currentStates: Readonly<Record<string, TaskStateRecord>>,
  stepId: string,
  nowIso: IsoTimestamp,
): Record<string, TaskStateRecord> {
  const ordered = validateSnapshotSteps(steps);
  if (!ordered.some((s) => s.stepId === stepId)) {
    return { ...currentStates };
  }

  const existing = currentStates[stepId];
  return {
    ...currentStates,
    [stepId]: {
      taskId: stepId,
      status: 'Completed',
      completedAt: nowIso,
      skippedAt: null,
      startedAt: existing?.startedAt ?? nowIso,
    },
  };
}

/** Marks ONLY `stepId` as Skipped, leaving all other instructions untouched. */
export function skipInstruction(
  steps: readonly SnapshotStep[],
  currentStates: Readonly<Record<string, TaskStateRecord>>,
  stepId: string,
  nowIso: IsoTimestamp,
): Record<string, TaskStateRecord> {
  const ordered = validateSnapshotSteps(steps);
  if (!ordered.some((s) => s.stepId === stepId)) {
    return { ...currentStates };
  }

  const existing = currentStates[stepId];
  return {
    ...currentStates,
    [stepId]: {
      taskId: stepId,
      status: 'Skipped',
      completedAt: null,
      skippedAt: nowIso,
      startedAt: existing?.startedAt ?? nowIso,
    },
  };
}

/**
 * Reverts a Completed or Skipped instruction back to Pending (`Ready`),
 * immediately updating progress while preserving all unrelated instruction states.
 */
export function undoInstruction(
  steps: readonly SnapshotStep[],
  currentStates: Readonly<Record<string, TaskStateRecord>>,
  stepId: string,
): Record<string, TaskStateRecord> {
  const ordered = validateSnapshotSteps(steps);
  if (!ordered.some((s) => s.stepId === stepId)) {
    return { ...currentStates };
  }

  const existing = currentStates[stepId];
  if (!existing || (existing.status !== 'Completed' && existing.status !== 'Skipped')) {
    return { ...currentStates };
  }

  return {
    ...currentStates,
    [stepId]: {
      taskId: stepId,
      status: 'Ready',
      completedAt: null,
      skippedAt: null,
      startedAt: null,
    },
  };
}

/** Computes instruction-based progress (`completedSteps / totalSteps`) with separate skipped count. */
export function computeInstructionProgress(
  steps: readonly SnapshotStep[],
  states: Readonly<Record<string, TaskStateRecord>>,
): InstructionProgressSummary {
  const totalSteps = steps.length;
  let completedCount = 0;
  let skippedCount = 0;

  for (const step of steps) {
    const status = states[step.stepId]?.status;
    if (status === 'Completed') {
      completedCount += 1;
    } else if (status === 'Skipped') {
      skippedCount += 1;
    }
  }

  const pendingCount = Math.max(0, totalSteps - completedCount - skippedCount);
  const completedPercent = totalSteps > 0 ? Math.round((completedCount / totalSteps) * 100) : 0;
  const rawSkippedPercent = totalSteps > 0 ? Math.round((skippedCount / totalSteps) * 100) : 0;
  const skippedPercent = Math.min(Math.max(0, 100 - completedPercent), rawSkippedPercent);
  const allTerminal = totalSteps > 0 && completedCount + skippedCount === totalSteps;
  const canFinishCooking = allTerminal && completedCount >= 1;
  const allSkipped = allTerminal && completedCount === 0;

  return {
    totalSteps,
    completedCount,
    skippedCount,
    pendingCount,
    completedPercent,
    skippedPercent,
    percentComplete: completedPercent,
    allTerminal,
    canFinishCooking,
    allSkipped,
  };
}

/** Returns the previous instruction's stepId, or null on the first instruction. */
export function getPreviousStepId(
  steps: readonly SnapshotStep[],
  currentStepId: string | null,
): string | null {
  const ordered = sortStepsDeterministically(steps);
  if (ordered.length === 0 || !currentStepId) return null;
  const idx = ordered.findIndex((s) => s.stepId === currentStepId);
  if (idx <= 0) return null;
  return ordered[idx - 1]?.stepId ?? null;
}

/** Returns the next instruction's stepId, or null on the last instruction. */
export function getNextStepId(
  steps: readonly SnapshotStep[],
  currentStepId: string | null,
): string | null {
  const ordered = sortStepsDeterministically(steps);
  if (ordered.length === 0 || !currentStepId) return null;
  const idx = ordered.findIndex((s) => s.stepId === currentStepId);
  if (idx < 0 || idx >= ordered.length - 1) return null;
  return ordered[idx + 1]?.stepId ?? null;
}

/**
 * Finds the next Pending (`Ready`) instruction after `afterStepId` (wrapping once to earlier
 * pending instructions if needed), used after Finish This Step / Skip This Step to guide the cook
 * forward without locking navigation.
 */
export function getNextPendingStepId(
  steps: readonly SnapshotStep[],
  states: Readonly<Record<string, TaskStateRecord>>,
  afterStepId: string | null,
): string | null {
  const ordered = sortStepsDeterministically(steps);
  if (ordered.length === 0) return null;
  const startIdx = afterStepId ? ordered.findIndex((s) => s.stepId === afterStepId) : -1;
  const isPending = (stepId: string) => {
    const st = states[stepId]?.status;
    return st !== 'Completed' && st !== 'Skipped';
  };

  for (let i = startIdx + 1; i < ordered.length; i += 1) {
    const candidate = ordered[i]!;
    if (isPending(candidate.stepId)) {
      return candidate.stepId;
    }
  }
  for (let i = 0; i <= startIdx && i < ordered.length; i += 1) {
    const candidate = ordered[i]!;
    if (candidate.stepId !== afterStepId && isPending(candidate.stepId)) {
      return candidate.stepId;
    }
  }
  return null;
}

/** Returns true when `stepId` is the final instruction in deterministic step order. */
export function isFinalStep(steps: readonly SnapshotStep[], stepId: string | null): boolean {
  if (!stepId || steps.length === 0) {
    return false;
  }
  const ordered = sortStepsDeterministically(steps);
  return ordered[ordered.length - 1]?.stepId === stepId;
}

/**
 * Returns all incomplete (neither Completed nor Skipped) instructions in deterministic order,
 * excluding `excludeStepId` (e.g., the final step currently being completed).
 */
export function getIncompleteOtherSteps(
  steps: readonly SnapshotStep[],
  states: Readonly<Record<string, TaskStateRecord>>,
  excludeStepId: string,
): SnapshotStep[] {
  const ordered = sortStepsDeterministically(steps);
  return ordered.filter((step) => {
    if (step.stepId === excludeStepId) {
      return false;
    }
    const status = states[step.stepId]?.status;
    return status !== 'Completed' && status !== 'Skipped';
  });
}

/**
 * Returns a concise display title for a step, preferring a dedicated 1:1 task title if present
 * and falling back to a readable instruction excerpt.
 */
export function getStepDisplayTitle(
  step: SnapshotStep,
  tasks?: readonly SnapshotTask[],
  maxLength = 72,
): string {
  if (tasks && tasks.length > 0) {
    const matchingTask = tasks.find((task) => {
      const owned = task.stepIds && task.stepIds.length > 0 ? task.stepIds : [task.stepId];
      return owned.length === 1 && owned[0] === step.stepId && Boolean(task.title?.trim());
    });
    if (matchingTask?.title?.trim()) {
      return matchingTask.title.trim();
    }
  }
  return getStepExcerpt(step, maxLength);
}

/** Returns a concise readable excerpt of an instruction for timer captions and labels. */
export function getStepExcerpt(step: SnapshotStep, maxLength = 52): string {
  const cleaned = step.text.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxLength) {
    return cleaned;
  }
  return `${cleaned.slice(0, Math.max(1, maxLength - 1)).trimEnd()}…`;
}

/**
 * Detects whether a persisted session originated from the earlier Stage 7 task-DAG build
 * rather than the 1:1 instruction-driven model.
 */
export function isLegacyTaskShapedSession(session: CookingSessionRecord): boolean {
  const { steps, tasks } = session.recipeSnapshot;
  const stepIds = new Set(steps.map((s) => s.stepId));

  for (const key of Object.keys(session.taskStates)) {
    if (!stepIds.has(key)) {
      return true;
    }
  }

  for (const timer of Object.values(session.timerStates)) {
    if (!stepIds.has(timer.taskId)) {
      return true;
    }
  }

  if (session.currentTaskId !== null && !stepIds.has(session.currentTaskId)) {
    return true;
  }

  if (tasks.length !== steps.length) {
    return true;
  }

  return tasks.some((t, idx) => t.taskId !== steps[idx]?.stepId || t.dependsOn.length > 0);
}

/**
 * Non-destructive compatibility adapter converting any persisted session (including legacy
 * single-task or curated multi-task DAG sessions from IndexedDB or imported JSON backups)
 * into the revised V1 instruction-driven model without mutating `session.recipeSnapshot` (D14).
 */
export function normalizeSessionToInstructionModel(
  session: CookingSessionRecord,
): NormalizedInstructionSession {
  const orderedSteps = validateSnapshotSteps(session.recipeSnapshot.steps);
  const stepIds = new Set(orderedSteps.map((s) => s.stepId));
  const stepOrderById = new Map<string, number>(orderedSteps.map((s) => [s.stepId, s.order]));
  const wasLegacy = isLegacyTaskShapedSession(session);

  // Build mapping from legacy taskId -> owned stepIds & legacy task title
  const taskOwnedStepIds = new Map<string, string[]>();
  const taskTitleById = new Map<string, string>();
  const owningTaskIdByStepId = new Map<string, string>();

  for (const task of session.recipeSnapshot.tasks) {
    const rawIds = task.stepIds && task.stepIds.length > 0 ? task.stepIds : [task.stepId];
    const validOwned = rawIds.filter((id) => stepIds.has(id));
    const resolvedOwned = validOwned.length > 0 ? validOwned : [orderedSteps[0]!.stepId];
    taskOwnedStepIds.set(task.taskId, resolvedOwned);
    if (task.title?.trim()) {
      taskTitleById.set(task.taskId, task.title.trim());
    }
    for (const sid of resolvedOwned) {
      if (!owningTaskIdByStepId.has(sid)) {
        owningTaskIdByStepId.set(sid, task.taskId);
      }
    }
  }

  // 1. Reconstruct clean per-step states keyed strictly by stepId
  const stepStates: Record<string, TaskStateRecord> = {};
  for (const step of orderedSteps) {
    const direct = session.taskStates[step.stepId];
    if (direct) {
      const normalizedStatus =
        direct.status === 'Completed'
          ? 'Completed'
          : direct.status === 'Skipped'
            ? 'Skipped'
            : 'Ready';
      stepStates[step.stepId] = {
        taskId: step.stepId,
        status: normalizedStatus,
        completedAt: normalizedStatus === 'Completed' ? direct.completedAt : null,
        skippedAt: normalizedStatus === 'Skipped' ? direct.skippedAt : null,
        startedAt: direct.startedAt ?? null,
      };
      continue;
    }

    const legacyTaskId = owningTaskIdByStepId.get(step.stepId);
    const legacyState = legacyTaskId ? session.taskStates[legacyTaskId] : undefined;
    if (legacyState?.status === 'Completed') {
      stepStates[step.stepId] = {
        taskId: step.stepId,
        status: 'Completed',
        completedAt: legacyState.completedAt,
        skippedAt: null,
        startedAt: legacyState.startedAt ?? legacyState.completedAt ?? null,
      };
    } else if (legacyState?.status === 'Skipped') {
      stepStates[step.stepId] = {
        taskId: step.stepId,
        status: 'Skipped',
        completedAt: null,
        skippedAt: legacyState.skippedAt,
        startedAt: legacyState.startedAt ?? legacyState.skippedAt ?? null,
      };
    } else {
      stepStates[step.stepId] = {
        taskId: step.stepId,
        status: 'Ready',
        completedAt: null,
        skippedAt: null,
        startedAt: null,
      };
    }
  }

  // 2. Map currentTaskId cleanly onto a valid stepId (honoring legacy currentInstructionIndex!)
  let currentStepId = orderedSteps[0]!.stepId;
  if (session.currentTaskId && stepIds.has(session.currentTaskId)) {
    currentStepId = session.currentTaskId;
  } else if (session.currentTaskId) {
    const owned = taskOwnedStepIds.get(session.currentTaskId);
    if (owned && owned.length > 0) {
      const legacyState = session.taskStates[session.currentTaskId];
      const rawIdx = legacyState?.currentInstructionIndex ?? 0;
      const safeIdx = Math.min(Math.max(0, rawIdx), owned.length - 1);
      currentStepId = owned[safeIdx] ?? owned[0]!;
    }
  }

  // 3. Preserve every timer, remapping legacy taskIds onto their originating stepId
  const timerStates: Record<string, TimerStateRecord> = {};
  for (const [timerId, timer] of Object.entries(session.timerStates)) {
    if (stepIds.has(timer.taskId)) {
      timerStates[timerId] = { ...timer };
      continue;
    }
    const owned = taskOwnedStepIds.get(timer.taskId);
    const legacyState = session.taskStates[timer.taskId];
    let targetStepId = orderedSteps[0]!.stepId;
    if (owned && owned.length > 0) {
      const rawIdx = legacyState?.currentInstructionIndex ?? 0;
      const safeIdx = Math.min(Math.max(0, rawIdx), owned.length - 1);
      targetStepId = owned[safeIdx] ?? owned[0]!;
    }
    const stepOrder = stepOrderById.get(targetStepId) ?? 1;
    const derivedLabel =
      timer.label ?? taskTitleById.get(timer.taskId) ?? `Step ${stepOrder} Timer`;
    timerStates[timerId] = {
      ...timer,
      taskId: targetStepId,
      label: derivedLabel.slice(0, 80),
    };
  }

  return {
    orderedSteps,
    stepStates,
    timerStates,
    currentStepId,
    wasNormalizedFromLegacy: wasLegacy,
  };
}
