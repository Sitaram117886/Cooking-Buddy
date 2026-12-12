import type {
  CookingSessionRecipeSnapshot,
  IsoTimestamp,
  SnapshotStep,
  SnapshotTask,
  TaskStateRecord,
  TimerStateRecord,
} from '@/database/types';

export type TaskGraphErrorCode =
  | 'EMPTY_TASKS'
  | 'DUPLICATE_TASK_ID'
  | 'SELF_DEPENDENCY'
  | 'DANGLING_DEPENDENCY'
  | 'CYCLE_DETECTED';

export class InvalidTaskGraphError extends Error {
  readonly code: TaskGraphErrorCode;
  readonly details: readonly string[];

  constructor(code: TaskGraphErrorCode, message: string, details: readonly string[] = []) {
    super(message);
    this.name = 'InvalidTaskGraphError';
    this.code = code;
    this.details = details;
  }
}

export interface ValidatedTaskDag {
  readonly orderedTasks: readonly SnapshotTask[];
  readonly topologicalOrder: readonly string[];
  readonly taskMap: ReadonlyMap<string, SnapshotTask>;
  readonly dependentsMap: ReadonlyMap<string, readonly string[]>;
}

export interface TaskStartedAssessment {
  readonly started: boolean;
  readonly reasons: readonly (
    | 'active'
    | 'completed'
    | 'skipped'
    | 'started_at_recorded'
    | 'timer_present'
    | 'stopwatch_elapsed'
  )[];
}

export interface UndoEligibilityResult {
  readonly allowed: boolean;
  readonly blockingTaskIds: readonly string[];
  readonly reason: string | null;
}

export type UndoTaskResult =
  | {
      readonly ok: true;
      readonly taskStates: Record<string, TaskStateRecord>;
      readonly demotedTaskIds: readonly string[];
    }
  | {
      readonly ok: false;
      readonly blockingTaskIds: readonly string[];
      readonly reason: string;
    };

export interface SessionProgressSummary {
  readonly totalTasks: number;
  readonly completedCount: number;
  readonly skippedCount: number;
  readonly activeCount: number;
  readonly readyCount: number;
  readonly waitingCount: number;
  readonly doneCount: number;
  /** Honest completed-only percentage (never inflated by skipped tasks or elapsed timer time; S7-UX-D1 Option C). */
  readonly completedPercent: number;
  /** Separate percentage for skipped tasks rendered as a distinct muted track segment (S7-UX-D1 Option C). */
  readonly skippedPercent: number;
  /** Alias of `completedPercent` so skipped tasks are never silently counted as completed. */
  readonly percentComplete: number;
  readonly allDone: boolean;
}

/** Explicit UX-D3 stopwatch eligibility helper (legacy snapshots without flag default to true). */
export function isTaskStopwatchEligible(task: SnapshotTask): boolean {
  return task.stopwatchEligible !== false;
}

/** Returns a readable title for a task, falling back cleanly for legacy v1 snapshots. */
export function getTaskDisplayTitle(task: SnapshotTask): string {
  const trimmed = task.title?.trim();
  if (trimmed && trimmed.length > 0) {
    return trimmed;
  }
  return `Task ${task.order}`;
}

/** Returns ordered SnapshotStep[] owned by `taskId` (supports both multi-step and legacy 1-step tasks). */
export function getTaskSteps(
  snapshot: CookingSessionRecipeSnapshot,
  taskId: string,
): SnapshotStep[] {
  const task = snapshot.tasks.find((t) => t.taskId === taskId);
  if (!task) {
    return [];
  }
  const stepById = new Map(snapshot.steps.map((s) => [s.stepId, s]));
  const ids = task.stepIds && task.stepIds.length > 0 ? task.stepIds : [task.stepId];
  const resolved: SnapshotStep[] = [];
  for (const id of ids) {
    const step = stepById.get(id);
    if (step) {
      resolved.push(step);
    }
  }
  return resolved;
}

/** Deterministic sort comparator for SnapshotTask ordering (Blueprint §8.2). */
export function sortTasksDeterministically(tasks: readonly SnapshotTask[]): SnapshotTask[] {
  return [...tasks].sort((a, b) => a.order - b.order || a.taskId.localeCompare(b.taskId));
}

/**
 * Validates that `tasks` forms a valid, acyclic Directed Acyclic Graph (DAG).
 * Rejects empty task arrays, duplicate IDs, self-dependencies, dangling dependencies, and cycles.
 */
export function validateTaskDag(tasks: readonly SnapshotTask[]): ValidatedTaskDag {
  if (tasks.length === 0) {
    throw new InvalidTaskGraphError('EMPTY_TASKS', 'Task graph must contain at least one task.');
  }

  const orderedTasks = sortTasksDeterministically(tasks);
  const taskMap = new Map<string, SnapshotTask>();
  const duplicateIds: string[] = [];

  for (const task of orderedTasks) {
    if (taskMap.has(task.taskId)) {
      duplicateIds.push(task.taskId);
    } else {
      taskMap.set(task.taskId, task);
    }
  }
  if (duplicateIds.length > 0) {
    throw new InvalidTaskGraphError(
      'DUPLICATE_TASK_ID',
      `Duplicate task IDs detected: ${duplicateIds.join(', ')}.`,
      duplicateIds,
    );
  }

  const selfDeps: string[] = [];
  const danglingDeps: string[] = [];
  const inDegree = new Map<string, number>();
  const dependentsBucket = new Map<string, string[]>();

  for (const task of orderedTasks) {
    inDegree.set(task.taskId, 0);
    dependentsBucket.set(task.taskId, []);
  }

  for (const task of orderedTasks) {
    const seenDeps = new Set<string>();
    for (const depId of task.dependsOn) {
      if (depId === task.taskId) {
        selfDeps.push(task.taskId);
        continue;
      }
      if (!taskMap.has(depId)) {
        danglingDeps.push(`${task.taskId}->${depId}`);
        continue;
      }
      if (seenDeps.has(depId)) {
        continue;
      }
      seenDeps.add(depId);
      inDegree.set(task.taskId, (inDegree.get(task.taskId) ?? 0) + 1);
      dependentsBucket.get(depId)?.push(task.taskId);
    }
  }

  if (selfDeps.length > 0) {
    throw new InvalidTaskGraphError(
      'SELF_DEPENDENCY',
      `Self-dependency detected on task(s): ${selfDeps.join(', ')}.`,
      selfDeps,
    );
  }

  if (danglingDeps.length > 0) {
    throw new InvalidTaskGraphError(
      'DANGLING_DEPENDENCY',
      `Dangling task dependencies detected: ${danglingDeps.join(', ')}.`,
      danglingDeps,
    );
  }

  // Deterministic Kahn's topological sort using orderedTasks priority.
  const orderIndex = new Map<string, number>(
    orderedTasks.map((task, index) => [task.taskId, index]),
  );
  const queue: string[] = orderedTasks
    .filter((task) => (inDegree.get(task.taskId) ?? 0) === 0)
    .map((task) => task.taskId);

  const topologicalOrder: string[] = [];
  while (queue.length > 0) {
    const currentId = queue.shift()!;
    topologicalOrder.push(currentId);

    const nextDependents = dependentsBucket.get(currentId) ?? [];
    for (const dependentId of nextDependents) {
      const nextDegree = (inDegree.get(dependentId) ?? 0) - 1;
      inDegree.set(dependentId, nextDegree);
      if (nextDegree === 0) {
        queue.push(dependentId);
        queue.sort((a, b) => (orderIndex.get(a) ?? 0) - (orderIndex.get(b) ?? 0));
      }
    }
  }

  if (topologicalOrder.length !== orderedTasks.length) {
    const visited = new Set(topologicalOrder);
    const cycleNodes = orderedTasks
      .filter((task) => !visited.has(task.taskId))
      .map((task) => task.taskId);
    throw new InvalidTaskGraphError(
      'CYCLE_DETECTED',
      `Cyclic dependency detected involving task(s): ${cycleNodes.join(', ')}.`,
      cycleNodes,
    );
  }

  const dependentsMap = new Map<string, readonly string[]>();
  for (const [taskId, deps] of dependentsBucket.entries()) {
    deps.sort((a, b) => (orderIndex.get(a) ?? 0) - (orderIndex.get(b) ?? 0));
    dependentsMap.set(taskId, deps);
  }

  return {
    orderedTasks,
    topologicalOrder,
    taskMap,
    dependentsMap,
  };
}

/** Builds deterministic initial Ready/Waiting task states for a validated DAG. */
export function buildInitialTaskStates(
  tasks: readonly SnapshotTask[],
): Record<string, TaskStateRecord> {
  const { orderedTasks } = validateTaskDag(tasks);
  const states: Record<string, TaskStateRecord> = {};
  for (const task of orderedTasks) {
    states[task.taskId] = {
      taskId: task.taskId,
      status: task.dependsOn.length === 0 ? 'Ready' : 'Waiting',
      completedAt: null,
      skippedAt: null,
      startedAt: null,
      currentInstructionIndex: 0,
      stopwatchElapsedSeconds: 0,
      stopwatchRunning: false,
    };
  }
  return states;
}

function isTerminalStatus(status: TaskStateRecord['status'] | undefined): boolean {
  return status === 'Completed' || status === 'Skipped';
}

/**
 * Deterministically recalculates Ready/Waiting status for all non-terminal tasks
 * while preserving Active, Completed, Skipped, instruction cursor, and stopwatch metadata.
 */
export function recalculateTaskStates(
  tasks: readonly SnapshotTask[],
  currentStates: Readonly<Record<string, TaskStateRecord>>,
): Record<string, TaskStateRecord> {
  const { orderedTasks } = validateTaskDag(tasks);
  const nextStates: Record<string, TaskStateRecord> = {};

  for (const task of orderedTasks) {
    const existing = currentStates[task.taskId];
    const baseMeta = {
      currentInstructionIndex: existing?.currentInstructionIndex ?? 0,
      stopwatchElapsedSeconds: existing?.stopwatchElapsedSeconds ?? 0,
    };

    if (existing && isTerminalStatus(existing.status)) {
      nextStates[task.taskId] = {
        taskId: task.taskId,
        status: existing.status,
        completedAt: existing.completedAt,
        skippedAt: existing.skippedAt,
        startedAt: existing.startedAt ?? existing.completedAt ?? existing.skippedAt ?? null,
        ...baseMeta,
        stopwatchRunning: false,
      };
      continue;
    }

    const allDepsDone = task.dependsOn.every((depId) =>
      isTerminalStatus(currentStates[depId]?.status),
    );
    const nextStatus = allDepsDone
      ? existing?.status === 'Active'
        ? 'Active'
        : 'Ready'
      : 'Waiting';

    nextStates[task.taskId] = {
      taskId: task.taskId,
      status: nextStatus,
      completedAt: null,
      skippedAt: null,
      startedAt: existing?.startedAt ?? null,
      ...baseMeta,
      stopwatchRunning:
        nextStatus === 'Active' && isTaskStopwatchEligible(task)
          ? Boolean(existing?.stopwatchRunning)
          : false,
    };
  }

  return nextStates;
}

/** Returns all direct and transitive dependent task IDs in deterministic task order. */
export function getTransitiveDependents(tasks: readonly SnapshotTask[], taskId: string): string[] {
  const { orderedTasks, dependentsMap, taskMap } = validateTaskDag(tasks);
  if (!taskMap.has(taskId)) {
    return [];
  }

  const visited = new Set<string>();
  const stack = [...(dependentsMap.get(taskId) ?? [])];
  while (stack.length > 0) {
    const depId = stack.pop()!;
    if (visited.has(depId)) {
      continue;
    }
    visited.add(depId);
    for (const nextDep of dependentsMap.get(depId) ?? []) {
      if (!visited.has(nextDep)) {
        stack.push(nextDep);
      }
    }
  }

  return orderedTasks.filter((task) => visited.has(task.taskId)).map((task) => task.taskId);
}

/** Returns unmet prerequisite task IDs blocking `taskId`. */
export function getBlockingDependencyIds(
  tasks: readonly SnapshotTask[],
  taskStates: Readonly<Record<string, TaskStateRecord>>,
  taskId: string,
): string[] {
  const { taskMap } = validateTaskDag(tasks);
  const task = taskMap.get(taskId);
  if (!task) {
    return [];
  }
  return task.dependsOn.filter((depId) => !isTerminalStatus(taskStates[depId]?.status));
}

/**
 * Determines whether a task has started or reached a terminal state.
 * Preserves durable execution evidence (`startedAt`) so resetting or cancelling
 * a timer never silently erases evidence that a dependent task already started.
 */
export function assessTaskStarted(
  taskId: string,
  taskStates: Readonly<Record<string, TaskStateRecord>>,
  timerStates: Readonly<Record<string, TimerStateRecord>>,
): TaskStartedAssessment {
  const state = taskStates[taskId];
  const reasons: Array<
    | 'active'
    | 'completed'
    | 'skipped'
    | 'started_at_recorded'
    | 'timer_present'
    | 'stopwatch_elapsed'
  > = [];

  if (state?.status === 'Active') {
    reasons.push('active');
  } else if (state?.status === 'Completed') {
    reasons.push('completed');
  } else if (state?.status === 'Skipped') {
    reasons.push('skipped');
  }

  if (state?.startedAt) {
    reasons.push('started_at_recorded');
  }

  if ((state?.stopwatchElapsedSeconds ?? 0) > 0) {
    reasons.push('stopwatch_elapsed');
  }

  const hasAnyLinkedTimer = Object.values(timerStates).some((timer) => timer.taskId === taskId);
  if (hasAnyLinkedTimer) {
    reasons.push('timer_present');
  }

  return {
    started: reasons.length > 0,
    reasons,
  };
}

/**
 * Records durable evidence that execution has started on `taskId` (e.g., when a timer
 * is created or started). Never clears an existing `startedAt` timestamp.
 */
export function markTaskStarted(
  taskStates: Readonly<Record<string, TaskStateRecord>>,
  taskId: string,
  nowIso: IsoTimestamp,
): Record<string, TaskStateRecord> {
  const existing = taskStates[taskId];
  if (!existing) {
    return { ...taskStates };
  }
  if (existing.startedAt) {
    return { ...taskStates };
  }
  return {
    ...taskStates,
    [taskId]: {
      ...existing,
      startedAt: nowIso,
    },
  };
}

/**
 * Checks whether a Completed or Skipped task may be undone under Blueprint §8.2:
 * "Prevent undo if dependent tasks have already started or been completed."
 */
export function canUndoTask(
  tasks: readonly SnapshotTask[],
  taskStates: Readonly<Record<string, TaskStateRecord>>,
  timerStates: Readonly<Record<string, TimerStateRecord>>,
  taskId: string,
): UndoEligibilityResult {
  const { taskMap } = validateTaskDag(tasks);
  if (!taskMap.has(taskId)) {
    return {
      allowed: false,
      blockingTaskIds: [],
      reason: `Task ${taskId} does not exist in this session.`,
    };
  }

  const state = taskStates[taskId];
  if (!state || !isTerminalStatus(state.status)) {
    return {
      allowed: false,
      blockingTaskIds: [],
      reason: 'Only completed or skipped tasks can be undone.',
    };
  }

  const transitiveDependents = getTransitiveDependents(tasks, taskId);
  const blockingTaskIds = transitiveDependents.filter(
    (depId) => assessTaskStarted(depId, taskStates, timerStates).started,
  );

  if (blockingTaskIds.length > 0) {
    const labelList = blockingTaskIds
      .map((id) => {
        const dep = taskMap.get(id);
        return dep ? `Task ${dep.order}` : id;
      })
      .join(', ');
    return {
      allowed: false,
      blockingTaskIds,
      reason: `Cannot undo because dependent work has already started or finished (${labelList}).`,
    };
  }

  return {
    allowed: true,
    blockingTaskIds: [],
    reason: null,
  };
}

/**
 * UX-D3: Transitions a Ready task into Active, recording `startedAt` and enabling
 * its automatic stopwatch ONLY when `task.stopwatchEligible !== false`.
 */
export function startTask(
  tasks: readonly SnapshotTask[],
  taskStates: Readonly<Record<string, TaskStateRecord>>,
  taskId: string,
  nowIso: IsoTimestamp,
): Record<string, TaskStateRecord> {
  const { taskMap } = validateTaskDag(tasks);
  const task = taskMap.get(taskId);
  if (!task) {
    throw new Error(`Unknown taskId: ${taskId}`);
  }
  const normalized = recalculateTaskStates(tasks, taskStates);
  const current = normalized[taskId]!;
  if (current.status === 'Active') {
    return normalized;
  }
  if (current.status !== 'Ready') {
    throw new Error(`Task ${taskId} cannot be started from status "${current.status}".`);
  }

  const eligible = isTaskStopwatchEligible(task);
  const updated: Record<string, TaskStateRecord> = {
    ...normalized,
    [taskId]: {
      ...current,
      status: 'Active',
      startedAt: current.startedAt ?? nowIso,
      stopwatchRunning: eligible,
    },
  };
  return recalculateTaskStates(tasks, updated);
}

/**
 * UX-D3 (Option A): After preparation finishes or is skipped, auto-start ONLY when
 * there is a single initial root task (`dependsOn.length === 0`). When multiple
 * independent root tasks exist, keep all of them in `Ready` for explicit user choice.
 */
export function applyInitialTaskAutoStart(
  tasks: readonly SnapshotTask[],
  taskStates: Readonly<Record<string, TaskStateRecord>>,
  nowIso: IsoTimestamp,
): { taskStates: Record<string, TaskStateRecord>; autoStartedTaskId: string | null } {
  const { orderedTasks } = validateTaskDag(tasks);
  const rootTasks = orderedTasks.filter((task) => task.dependsOn.length === 0);
  if (rootTasks.length !== 1) {
    return {
      taskStates: recalculateTaskStates(tasks, taskStates),
      autoStartedTaskId: null,
    };
  }
  const onlyRoot = rootTasks[0]!;
  const state = taskStates[onlyRoot.taskId];
  if (!state || state.status !== 'Ready') {
    return {
      taskStates: recalculateTaskStates(tasks, taskStates),
      autoStartedTaskId: null,
    };
  }
  return {
    taskStates: startTask(tasks, taskStates, onlyRoot.taskId, nowIso),
    autoStartedTaskId: onlyRoot.taskId,
  };
}

/** Updates a task's persisted instruction cursor cleanly within `0 .. totalSteps - 1`. */
export function setTaskInstructionIndex(
  taskStates: Readonly<Record<string, TaskStateRecord>>,
  taskId: string,
  nextIndex: number,
  totalSteps: number,
): Record<string, TaskStateRecord> {
  const existing = taskStates[taskId];
  if (!existing || totalSteps <= 0) {
    return { ...taskStates };
  }
  const clamped = Math.max(0, Math.min(totalSteps - 1, Math.floor(nextIndex)));
  if (existing.currentInstructionIndex === clamped) {
    return { ...taskStates };
  }
  return {
    ...taskStates,
    [taskId]: {
      ...existing,
      currentInstructionIndex: clamped,
    },
  };
}

/** Completes a Ready or Active task and recalculates dependent Ready/Waiting states (never auto-starting unlocked tasks). */
export function completeTask(
  tasks: readonly SnapshotTask[],
  taskStates: Readonly<Record<string, TaskStateRecord>>,
  taskId: string,
  nowIso: IsoTimestamp,
): Record<string, TaskStateRecord> {
  const normalized = recalculateTaskStates(tasks, taskStates);
  const current = normalized[taskId];
  if (!current) {
    throw new Error(`Unknown taskId: ${taskId}`);
  }
  if (current.status !== 'Ready' && current.status !== 'Active') {
    throw new Error(`Task ${taskId} cannot be completed from status "${current.status}".`);
  }

  const updated: Record<string, TaskStateRecord> = {
    ...normalized,
    [taskId]: {
      ...current,
      status: 'Completed',
      completedAt: nowIso,
      skippedAt: null,
      startedAt: current.startedAt ?? nowIso,
      stopwatchRunning: false,
    },
  };
  return recalculateTaskStates(tasks, updated);
}

/** Skips a Ready or Active task (after user confirmation) and recalculates dependent states. */
export function skipTask(
  tasks: readonly SnapshotTask[],
  taskStates: Readonly<Record<string, TaskStateRecord>>,
  taskId: string,
  nowIso: IsoTimestamp,
): Record<string, TaskStateRecord> {
  const normalized = recalculateTaskStates(tasks, taskStates);
  const current = normalized[taskId];
  if (!current) {
    throw new Error(`Unknown taskId: ${taskId}`);
  }
  if (current.status !== 'Ready' && current.status !== 'Active') {
    throw new Error(`Task ${taskId} cannot be skipped from status "${current.status}".`);
  }

  const updated: Record<string, TaskStateRecord> = {
    ...normalized,
    [taskId]: {
      ...current,
      status: 'Skipped',
      completedAt: null,
      skippedAt: nowIso,
      startedAt: current.startedAt ?? nowIso,
      stopwatchRunning: false,
    },
  };
  return recalculateTaskStates(tasks, updated);
}

/**
 * Undoes a Completed or Skipped task if and only if no direct or transitive dependent
 * has started or finished. Newly blocked Ready dependents demote atomically to Waiting.
 *
 * Finding 2 fix: preserves `startedAt` whenever any linked timer exists or stopwatch
 * time elapsed (`stopwatchElapsedSeconds > 0`), while clearing stale `startedAt` when
 * a task had zero timer/stopwatch execution so sequential rollback of T2 then T1 works.
 */
export function undoTask(
  tasks: readonly SnapshotTask[],
  taskStates: Readonly<Record<string, TaskStateRecord>>,
  timerStates: Readonly<Record<string, TimerStateRecord>>,
  taskId: string,
  options?: { reopenAsActive?: boolean },
): UndoTaskResult {
  const eligibility = canUndoTask(tasks, taskStates, timerStates, taskId);
  if (!eligibility.allowed) {
    return {
      ok: false,
      blockingTaskIds: eligibility.blockingTaskIds,
      reason: eligibility.reason ?? 'Undo is not allowed for this task.',
    };
  }

  const before = recalculateTaskStates(tasks, taskStates);
  const target = before[taskId]!;
  const hasLinkedTimer = Object.values(timerStates).some((t) => t.taskId === taskId);
  const hasStopwatchProgress = (target.stopwatchElapsedSeconds ?? 0) > 0;
  const preserveStartedAt =
    Boolean(options?.reopenAsActive) || hasLinkedTimer || hasStopwatchProgress;

  const reverted: Record<string, TaskStateRecord> = {
    ...before,
    [taskId]: {
      ...target,
      status: options?.reopenAsActive ? 'Active' : 'Ready',
      completedAt: null,
      skippedAt: null,
      startedAt: preserveStartedAt ? (target.startedAt ?? null) : null,
      stopwatchRunning: false,
    },
  };
  const after = recalculateTaskStates(tasks, reverted);

  const demotedTaskIds = Object.keys(after).filter(
    (id) => id !== taskId && before[id]?.status === 'Ready' && after[id]?.status === 'Waiting',
  );

  return {
    ok: true,
    taskStates: after,
    demotedTaskIds,
  };
}

/** Returns the previous task ID in deterministic task order, or null at the beginning. */
export function getPreviousTaskId(
  tasks: readonly SnapshotTask[],
  currentTaskId: string | null,
): string | null {
  const ordered = sortTasksDeterministically(tasks);
  if (ordered.length === 0) {
    return null;
  }
  if (!currentTaskId) {
    return ordered[0]!.taskId;
  }
  const index = ordered.findIndex((task) => task.taskId === currentTaskId);
  if (index <= 0) {
    return null;
  }
  return ordered[index - 1]!.taskId;
}

/**
 * Returns the next available Active or Ready task after `currentTaskId`, wrapping to the
 * earliest remaining Active/Ready task if earlier parallel branches remain open.
 */
export function getNextAvailableTaskId(
  tasks: readonly SnapshotTask[],
  taskStates: Readonly<Record<string, TaskStateRecord>>,
  currentTaskId: string | null,
): string | null {
  const ordered = sortTasksDeterministically(tasks);
  if (ordered.length === 0) {
    return null;
  }
  const currentIndex = currentTaskId
    ? ordered.findIndex((task) => task.taskId === currentTaskId)
    : -1;

  const isWorkable = (status: TaskStateRecord['status'] | undefined) =>
    status === 'Active' || status === 'Ready';

  for (let i = currentIndex + 1; i < ordered.length; i += 1) {
    const taskId = ordered[i]!.taskId;
    if (isWorkable(taskStates[taskId]?.status)) {
      return taskId;
    }
  }
  for (let i = 0; i < currentIndex; i += 1) {
    const taskId = ordered[i]!.taskId;
    if (isWorkable(taskStates[taskId]?.status)) {
      return taskId;
    }
  }
  return null;
}

/** Computes transparent task progress counts (keeping Active, Ready, and Skipped distinct). */
export function computeSessionProgress(
  tasks: readonly SnapshotTask[],
  taskStates: Readonly<Record<string, TaskStateRecord>>,
): SessionProgressSummary {
  const totalTasks = tasks.length;
  let completedCount = 0;
  let skippedCount = 0;
  let activeCount = 0;
  let readyCount = 0;
  let waitingCount = 0;

  for (const task of tasks) {
    const status = taskStates[task.taskId]?.status ?? 'Waiting';
    if (status === 'Completed') {
      completedCount += 1;
    } else if (status === 'Skipped') {
      skippedCount += 1;
    } else if (status === 'Active') {
      activeCount += 1;
    } else if (status === 'Ready') {
      readyCount += 1;
    } else {
      waitingCount += 1;
    }
  }

  const doneCount = completedCount + skippedCount;
  const completedPercent = totalTasks > 0 ? Math.round((completedCount / totalTasks) * 100) : 0;
  const skippedPercent = totalTasks > 0 ? Math.round((skippedCount / totalTasks) * 100) : 0;

  return {
    totalTasks,
    completedCount,
    skippedCount,
    activeCount,
    readyCount,
    waitingCount,
    doneCount,
    completedPercent,
    skippedPercent,
    percentComplete: completedPercent,
    allDone: totalTasks > 0 && doneCount === totalTasks,
  };
}

/**
 * Strict session-completion protection guard (Stage 7 UX Specification §6.1):
 * Returns true ONLY when:
 * 1. At least one task exists in the session,
 * 2. Every task has reached a terminal state (`Completed` or `Skipped`), AND
 * 3. Zero timers remain in `Running`, `Paused`, or `Expired` status.
 *
 * Guarantees running timers, paused timers, expired unacknowledged timers, and any
 * ready/active/waiting tasks can NEVER allow premature session completion.
 */
export function canSessionAutoComplete(
  tasks: readonly SnapshotTask[],
  taskStates: Readonly<Record<string, TaskStateRecord>>,
  timerStates: Readonly<Record<string, TimerStateRecord>>,
): boolean {
  if (tasks.length === 0) {
    return false;
  }
  const allTasksTerminal = tasks.every((task) => {
    const status = taskStates[task.taskId]?.status;
    return status === 'Completed' || status === 'Skipped';
  });
  if (!allTasksTerminal) {
    return false;
  }
  const hasUnresolvedTimer = Object.values(timerStates).some(
    (timer) =>
      timer.status === 'Running' || timer.status === 'Paused' || timer.status === 'Expired',
  );
  return !hasUnresolvedTimer;
}
