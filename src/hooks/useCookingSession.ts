import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildRecipeDetailsPath,
  parseCookingStudioHandoffParams,
  type CookingStudioHandoffParams,
} from '@/constants/routes';
import {
  cookingHistoryRepository,
  cookingSessionsRepository,
  dbChangeNotifier,
  RevisionConflictError,
  SessionOwnershipLostError,
  sessionNotesRepository,
  settingsRepository,
  StorageQuotaError,
  type CookingHistoryRecord,
  type CookingSessionRecipeSnapshot,
  type CookingSessionRecord,
  type NotificationSettingsRecord,
  type SessionNoteRecord,
} from '@/database';
import { notifySameTabCookbookChange } from '@/features/cookbook/hooks/sameTabSync';
import {
  loadAllergenMappings,
  loadDiscoveryBundle,
  loadRecipeById,
} from '@/services/catalogue/catalogueLoader';
import {
  applyInitialTaskAutoStart,
  buildInitialTaskStates,
  buildRecipeSnapshot,
  cancelTimer,
  canSessionAutoComplete,
  completeTask,
  computeSessionProgress,
  createEmptyStopwatchEngineState,
  createEmptyTimerEngineState,
  createTaskTimer,
  defaultTimerClock,
  dismissTimerAlert,
  getExpiredTimers,
  getNextAvailableTaskId,
  getPreviousTaskId,
  getTaskSteps,
  hasRunningTaskStopwatches,
  hasRunningTimers,
  isTaskStopwatchEligible,
  markTaskStarted,
  pauseAllRunningTimers,
  pauseAllTaskStopwatches,
  pauseTaskStopwatch,
  pauseTimer,
  readCurrentBrowserNotificationPermission,
  recalculateTaskStates,
  recoverStopwatchesAfterReload,
  recoverTimersAfterReload,
  requestTimerBrowserNotificationPermission,
  resetTimer,
  resolveTimersForTask,
  resumeActiveTaskStopwatches,
  resumeTimer,
  SessionLockManager,
  setTaskInstructionIndex,
  showTimerExpiredBrowserNotification,
  skipTask,
  snoozeTimer,
  startTask,
  startTaskStopwatch,
  startTimer,
  tickTaskStopwatches,
  tickTimers,
  TimerAudioService,
  undoTask,
  validateStoredSessionSnapshot,
  type AcquireLockResult,
  type SessionProgressSummary,
  type StopwatchEngineState,
  type TimerAudioStatus,
  type TimerClock,
  type TimerEngineState,
  type UndoTaskResult,
} from '@/services/cooking';
import type { BrowserNotificationPermission } from '@/database/types';

export type CookingStudioPhase =
  | 'loading'
  | 'preparing'
  | 'active_conflict'
  | 'invalid_session'
  | 'recipe_unavailable'
  | 'corrupted_snapshot'
  | 'storage_unavailable'
  | 'ready'
  | 'completed';

export interface PreparedRecipePreview {
  readonly recipeId: string;
  readonly recipeName: string;
  readonly originalRecipeName: string | null;
  readonly cuisineDisplay: string;
  readonly courseDisplay: string;
  readonly servings: number;
  readonly totalTasks: number;
  readonly totalSteps: number;
}

export type OwnershipUiState = 'acquiring' | 'owner' | 'read_only' | 'taking_over';

export type SaveUiState = 'saved' | 'saving' | 'error' | 'conflict';

export interface CookingSessionDependencies {
  sessionsRepo?: typeof cookingSessionsRepository;
  historyRepo?: typeof cookingHistoryRepository;
  notesRepo?: typeof sessionNotesRepository;
  settingsRepo?: typeof settingsRepository;
  clock?: TimerClock;
  createLockManager?: () => SessionLockManager;
  createAudioService?: () => TimerAudioService;
  loadRecipe?: typeof loadRecipeById;
  loadDiscovery?: typeof loadDiscoveryBundle;
  loadAllergensMap?: typeof loadAllergenMappings;
  checkpointIntervalMs?: number;
  tickIntervalMs?: number;
  /** UX-D3 preparation screen duration in seconds (default 10; 0 bypasses prep countdown in tests). */
  prepDurationSeconds?: number;
}

export interface UseCookingSessionResult {
  readonly phase: CookingStudioPhase;
  readonly preparedPreview: PreparedRecipePreview | null;
  readonly prepCountdownSeconds: number;
  readonly session: CookingSessionRecord | null;
  readonly existingActiveSession: CookingSessionRecord | null;
  readonly corruptedSessionId: string | null;
  readonly corruptedIssues: readonly string[];
  readonly invalidSessionReason: string | null;
  readonly completedResult: {
    session: CookingSessionRecord;
    history: CookingHistoryRecord;
  } | null;
  readonly canUndoFinalTaskCompletion: boolean;
  readonly ownershipState: OwnershipUiState;
  readonly ownershipNotice: string | null;
  readonly isOwner: boolean;
  readonly saveState: SaveUiState;
  readonly saveErrorMessage: string | null;
  readonly timerEngineState: TimerEngineState;
  readonly expiredTimers: ReturnType<typeof getExpiredTimers>;
  readonly progress: SessionProgressSummary;
  readonly currentTaskId: string | null;
  readonly notificationSettings: NotificationSettingsRecord | null;
  readonly audioStatus: TimerAudioStatus;
  readonly browserNotificationPermission: BrowserNotificationPermission;
  readonly sessionNotes: readonly SessionNoteRecord[];
  readonly isCompleting: boolean;
  readonly statusAnnouncement: string;
  // Entry & recovery actions
  readonly skipPreparation: () => Promise<void>;
  readonly resumeExistingActiveSession: () => Promise<void>;
  readonly pauseExistingAndStartNewSession: () => Promise<void>;
  readonly startFreshSessionFromInvalid: () => Promise<void>;
  readonly discardCorruptedSessionAndStartFresh: () => Promise<void>;
  readonly takeOverOwnership: () => Promise<AcquireLockResult | null>;
  // Task & instruction actions
  readonly focusTask: (taskId: string) => void;
  readonly startTaskById: (taskId: string) => void;
  readonly pauseTaskStopwatchById: (taskId: string) => void;
  readonly resumeTaskStopwatchById: (taskId: string) => void;
  readonly goToPrevInstruction: (taskId: string) => void;
  readonly goToNextInstruction: (taskId: string) => void;
  readonly setTaskInstructionCursor: (taskId: string, index: number) => void;
  readonly goToPreviousTask: () => void;
  readonly goToNextAvailableTask: () => void;
  readonly completeTaskById: (taskId: string) => void;
  readonly skipTaskById: (taskId: string) => void;
  readonly undoTaskById: (taskId: string) => UndoTaskResult;
  // Timer actions
  readonly createAndStartTaskTimer: (taskId: string, durationSeconds: number) => void;
  readonly startTaskTimer: (timerId: string) => void;
  readonly pauseTaskTimer: (timerId: string) => void;
  readonly resumeTaskTimer: (timerId: string) => void;
  readonly resetTaskTimer: (timerId: string) => void;
  readonly cancelTaskTimer: (timerId: string) => void;
  readonly snoozeExpiredTimer: (timerId: string) => void;
  readonly dismissExpiredTimer: (timerId: string) => void;
  // Session & serving actions
  readonly adjustServings: (servings: number) => void;
  readonly pauseSession: () => Promise<void>;
  readonly resumeSession: () => Promise<void>;
  readonly exitCooking: () => Promise<string>;
  readonly exitWithoutSaving: () => Promise<string>;
  readonly retrySave: () => Promise<void>;
  readonly completeCookingSession: (params: {
    personalRating: number | null;
    finalNote?: string;
  }) => Promise<boolean>;
  readonly enrichCompletedHistory: (params: {
    personalRating?: number | null;
    noteContent?: string;
  }) => Promise<boolean>;
  readonly undoFinalTaskCompletion: () => Promise<boolean>;
  // Session notes
  readonly addSessionNote: (content: string) => Promise<SessionNoteRecord | null>;
  readonly updateSessionNote: (
    noteId: string,
    revision: number,
    content: string,
  ) => Promise<SessionNoteRecord | null>;
  readonly deleteSessionNote: (
    noteId: string,
    revision: number,
  ) => Promise<{ deletedRecordId: string } | null>;
  readonly refreshSessionNotes: () => Promise<void>;
  // Alerts & audio
  readonly unlockAudio: () => Promise<boolean>;
  readonly optInBrowserNotifications: () => Promise<BrowserNotificationPermission>;
}

const RETRY_BACKOFF_MS = [2_000, 5_000, 10_000] as const;
const DEFAULT_PREP_DURATION_SECONDS = 10;

interface PreparedLaunchPayload {
  readonly snapshot: CookingSessionRecipeSnapshot;
  readonly effectiveServings: number;
  readonly pauseExistingActive: boolean;
}

export function useCookingSession(
  recipeId: string,
  searchParams: URLSearchParams,
  deps: CookingSessionDependencies = {},
): UseCookingSessionResult {
  const sessionsRepo = deps.sessionsRepo ?? cookingSessionsRepository;
  const historyRepo = deps.historyRepo ?? cookingHistoryRepository;
  const notesRepo = deps.notesRepo ?? sessionNotesRepository;
  const settingsRepo = deps.settingsRepo ?? settingsRepository;
  const clock = deps.clock ?? defaultTimerClock;
  const checkpointIntervalMs = deps.checkpointIntervalMs ?? 5_000;
  const tickIntervalMs = deps.tickIntervalMs ?? 250;
  const prepDurationSeconds = deps.prepDurationSeconds ?? DEFAULT_PREP_DURATION_SECONDS;

  const handoff: CookingStudioHandoffParams = useMemo(
    () => parseCookingStudioHandoffParams(searchParams),
    [searchParams],
  );

  const [phase, setPhase] = useState<CookingStudioPhase>('loading');
  const [preparedPreview, setPreparedPreview] = useState<PreparedRecipePreview | null>(null);
  const [prepCountdownSeconds, setPrepCountdownSeconds] = useState<number>(prepDurationSeconds);
  const [session, setSession] = useState<CookingSessionRecord | null>(null);
  const [existingActiveSession, setExistingActiveSession] = useState<CookingSessionRecord | null>(
    null,
  );
  const [corruptedSessionId, setCorruptedSessionId] = useState<string | null>(null);
  const [corruptedIssues, setCorruptedIssues] = useState<readonly string[]>([]);
  const [invalidSessionReason, setInvalidSessionReason] = useState<string | null>(null);
  const [completedResult, setCompletedResult] = useState<{
    session: CookingSessionRecord;
    history: CookingHistoryRecord;
  } | null>(null);
  const [lastCompletedTaskId, setLastCompletedTaskId] = useState<string | null>(null);
  const [ownershipState, setOwnershipState] = useState<OwnershipUiState>('acquiring');
  const [ownershipNotice, setOwnershipNotice] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveUiState>('saved');
  const [saveErrorMessage, setSaveErrorMessage] = useState<string | null>(null);
  const [timerEngineState, setTimerEngineState] = useState<TimerEngineState>(
    createEmptyTimerEngineState,
  );
  const [notificationSettings, setNotificationSettings] =
    useState<NotificationSettingsRecord | null>(null);
  const [audioStatus, setAudioStatus] = useState<TimerAudioStatus>({
    isPlaying: false,
    audioBlocked: false,
    audioUnavailable: false,
  });
  const [browserNotificationPermission, setBrowserNotificationPermission] =
    useState<BrowserNotificationPermission>(() => readCurrentBrowserNotificationPermission());
  const [sessionNotes, setSessionNotes] = useState<readonly SessionNoteRecord[]>([]);
  const [isCompleting, setIsCompleting] = useState(false);
  const [statusAnnouncement, setStatusAnnouncement] = useState('');

  // Authoritative refs for single-flight async queues and lifecycle hooks
  const sessionRef = useRef<CookingSessionRecord | null>(null);
  const timerStateRef = useRef<TimerEngineState>(createEmptyTimerEngineState());
  const stopwatchStateRef = useRef<StopwatchEngineState>(createEmptyStopwatchEngineState());
  const preparedLaunchRef = useRef<PreparedLaunchPayload | null>(null);
  const launchingFromPrepRef = useRef(false);
  const ownershipStateRef = useRef<OwnershipUiState>('acquiring');
  const notificationSettingsRef = useRef<NotificationSettingsRecord | null>(null);
  const lockManagerRef = useRef<SessionLockManager | null>(null);
  const audioServiceRef = useRef<TimerAudioService | null>(null);

  const saveInFlightRef = useRef(false);
  const saveInFlightPromiseRef = useRef<Promise<void> | null>(null);
  const pendingSaveRef = useRef(false);
  const retryAttemptRef = useRef(0);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const completingRef = useRef(false);
  const reopeningRef = useRef(false);
  const activeTickLastMonoRef = useRef<number | null>(null);
  const activeDurationRemainderMsRef = useRef(0);
  const mountedRef = useRef(true);

  const depsRef = useRef(deps);
  useEffect(() => {
    depsRef.current = deps;
  });

  const ensureLockManager = useCallback(() => {
    if (!lockManagerRef.current) {
      lockManagerRef.current = depsRef.current.createLockManager
        ? depsRef.current.createLockManager()
        : new SessionLockManager({ persistence: sessionsRepo });
    }
    return lockManagerRef.current;
  }, [sessionsRepo]);

  const ensureAudioService = useCallback(() => {
    if (!audioServiceRef.current) {
      audioServiceRef.current = depsRef.current.createAudioService
        ? depsRef.current.createAudioService()
        : new TimerAudioService();
    }
    return audioServiceRef.current;
  }, []);

  const syncSessionState = useCallback((next: CookingSessionRecord | null) => {
    sessionRef.current = next;
    setSession(next);
  }, []);

  const syncTimerState = useCallback((next: TimerEngineState) => {
    timerStateRef.current = next;
    setTimerEngineState(next);
  }, []);

  const syncOwnershipState = useCallback((next: OwnershipUiState, notice: string | null = null) => {
    ownershipStateRef.current = next;
    setOwnershipState(next);
    setOwnershipNotice(notice);
  }, []);

  const clearRetryTimer = useCallback(() => {
    if (retryTimerRef.current !== null) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

  const reloadReadOnlyFromDb = useCallback(
    async (sessionId: string) => {
      try {
        const latest = await sessionsRepo.getById(sessionId);
        if (!mountedRef.current || !latest) {
          return;
        }
        syncSessionState(latest);
        syncTimerState(recoverTimersAfterReload(latest.timerStates));
        const notes = await notesRepo.listBySessionId(sessionId);
        if (mountedRef.current) {
          setSessionNotes(notes);
        }
      } catch {
        // Ignore read-only refresh error.
      }
    },
    [notesRepo, sessionsRepo, syncSessionState, syncTimerState],
  );

  const drainSaveQueue = useCallback(async () => {
    if (saveInFlightPromiseRef.current) {
      await saveInFlightPromiseRef.current;
      if (!pendingSaveRef.current) {
        return;
      }
    }

    const run = async () => {
      saveInFlightRef.current = true;
      try {
        while (pendingSaveRef.current) {
          pendingSaveRef.current = false;
          const current = sessionRef.current;
          const manager = lockManagerRef.current;
          const expectedOwner = manager?.getExpectedOwner() ?? null;

          if (
            !current ||
            !expectedOwner ||
            ownershipStateRef.current !== 'owner' ||
            current.status === 'Completed'
          ) {
            break;
          }

          const payload = {
            status: current.status,
            servings: current.servings,
            pausedAt: current.pausedAt,
            activeDurationSeconds: current.activeDurationSeconds,
            taskStates: current.taskStates,
            timerStates: { ...timerStateRef.current.timers },
            currentTaskId: current.currentTaskId,
          };

          try {
            const saved = await sessionsRepo.autosaveSession(
              current.sessionId,
              current.revision,
              payload,
              {
                now: clock.wallNowIso(),
                expectedOwner,
              },
            );

            if (!mountedRef.current) {
              return;
            }

            // Merge DB revision + lastUpdatedAt while preserving any newer in-memory mutations.
            const latestInMemory = sessionRef.current;
            if (latestInMemory && latestInMemory.sessionId === saved.sessionId) {
              syncSessionState({
                ...latestInMemory,
                revision: saved.revision,
                lastUpdatedAt: saved.lastUpdatedAt,
              });
            }

            manager?.broadcastSessionUpdated(saved.sessionId, saved.revision);
            retryAttemptRef.current = 0;
            clearRetryTimer();
            setSaveErrorMessage(null);
            if (!pendingSaveRef.current) {
              setSaveState('saved');
            }
          } catch (error) {
            if (!mountedRef.current) {
              return;
            }

            if (
              error instanceof SessionOwnershipLostError ||
              error instanceof RevisionConflictError
            ) {
              // Stop writing immediately, pause local timers, demote to Read-Only, reload latest state.
              const pausedTimers = pauseAllRunningTimers(timerStateRef.current, clock);
              syncTimerState(pausedTimers);
              syncOwnershipState(
                'read_only',
                'Control of this cooking session moved to another tab. Reloaded the latest saved progress in read-only mode.',
              );
              setSaveState('conflict');
              setSaveErrorMessage(
                'Another tab holds control of this session. Use Take Over to resume editing here.',
              );
              void reloadReadOnlyFromDb(current.sessionId);
              break;
            }

            // Transient / quota IndexedDB failure: RETAIN latest in-memory state intact and retry.
            setSaveState('error');
            setSaveErrorMessage(
              error instanceof StorageQuotaError
                ? error.message
                : 'Could not save progress to local browser storage. Your latest progress is kept in memory — retry saving.',
            );

            const attempt = retryAttemptRef.current;
            if (attempt < RETRY_BACKOFF_MS.length) {
              retryAttemptRef.current = attempt + 1;
              clearRetryTimer();
              const delayMs = RETRY_BACKOFF_MS[attempt]!;
              retryTimerRef.current = setTimeout(() => {
                pendingSaveRef.current = true;
                setSaveState('saving');
                void drainSaveQueue();
              }, delayMs);
            }
            break;
          }
        }
      } finally {
        saveInFlightRef.current = false;
        saveInFlightPromiseRef.current = null;
      }
    };

    const promise = run();
    saveInFlightPromiseRef.current = promise;
    await promise;
  }, [
    clearRetryTimer,
    clock,
    reloadReadOnlyFromDb,
    sessionsRepo,
    syncOwnershipState,
    syncSessionState,
    syncTimerState,
  ]);

  const enqueueAutosave = useCallback(() => {
    if (ownershipStateRef.current !== 'owner') {
      return;
    }
    pendingSaveRef.current = true;
    setSaveState('saving');
    void drainSaveQueue();
  }, [drainSaveQueue]);

  const flushImmediateSave = useCallback(async (): Promise<number | null> => {
    if (ownershipStateRef.current !== 'owner') {
      return sessionRef.current?.revision ?? null;
    }
    pendingSaveRef.current = true;
    await drainSaveQueue();
    return sessionRef.current?.revision ?? null;
  }, [drainSaveQueue]);

  /** Acquires D12 ownership for a hydrated session and loads its notes. */
  const activateSessionRecord = useCallback(
    async (record: CookingSessionRecord, options?: { isFreshStart?: boolean }) => {
      const snapshotCheck = validateStoredSessionSnapshot(record.recipeSnapshot);
      if (!snapshotCheck.valid) {
        setCorruptedSessionId(record.sessionId);
        setCorruptedIssues(snapshotCheck.issues);
        syncSessionState(null);
        setPhase('corrupted_snapshot');
        return;
      }

      const manager = ensureLockManager();
      syncOwnershipState('acquiring', null);
      const lockResult = await manager.acquire(record.sessionId);
      if (!mountedRef.current) {
        return;
      }

      if (!lockResult.acquired) {
        if (lockResult.reason === 'storage_unavailable') {
          setPhase('storage_unavailable');
          return;
        }
        const latest = lockResult.session ?? record;
        const recoveredSw = recoverStopwatchesAfterReload(latest.taskStates);
        stopwatchStateRef.current = recoveredSw.stopwatchState;
        syncSessionState({ ...latest, taskStates: recoveredSw.taskStates });
        syncTimerState(recoverTimersAfterReload(latest.timerStates));
        syncOwnershipState(
          'read_only',
          'This cooking session is open in another browser tab. Controls are read-only here until you take over.',
        );
        const notes = await notesRepo.listBySessionId(latest.sessionId).catch(() => []);
        if (mountedRef.current) {
          setSessionNotes(notes);
          setPhase('ready');
        }
        return;
      }

      // Always hydrate from the freshly read latest record returned by the atomic claim tx.
      const latest = lockResult.session;
      const normalizedTaskStates = recalculateTaskStates(
        latest.recipeSnapshot.tasks,
        latest.taskStates,
      );
      const recoveredTimers = recoverTimersAfterReload(latest.timerStates);

      let finalTaskStates = normalizedTaskStates;
      if (options?.isFreshStart && latest.status === 'Active') {
        // Fresh start after preparation: anchor any auto-started stopwatch-eligible Active task.
        const resumed = resumeActiveTaskStopwatches(
          latest.recipeSnapshot.tasks,
          normalizedTaskStates,
          clock,
        );
        stopwatchStateRef.current = resumed.stopwatchState;
        finalTaskStates = resumed.taskStates;
      } else {
        // D13 crash/reload recovery: all persisted running stopwatches recover Paused at last saved seconds.
        const recoveredSw = recoverStopwatchesAfterReload(normalizedTaskStates);
        stopwatchStateRef.current = recoveredSw.stopwatchState;
        finalTaskStates = recoveredSw.taskStates;
      }

      const hydrated: CookingSessionRecord = {
        ...latest,
        taskStates: finalTaskStates,
        timerStates: { ...recoveredTimers.timers },
      };

      syncSessionState(hydrated);
      syncTimerState(recoveredTimers);
      syncOwnershipState('owner', null);
      activeTickLastMonoRef.current = clock.monotonicNowMs();
      activeDurationRemainderMsRef.current = 0;

      const notes = await notesRepo.listBySessionId(hydrated.sessionId).catch(() => []);
      if (mountedRef.current) {
        setSessionNotes(notes);
        setSaveState('saved');
        setSaveErrorMessage(null);
        setPhase('ready');
      }
    },
    [clock, ensureLockManager, notesRepo, syncOwnershipState, syncSessionState, syncTimerState],
  );

  const buildSnapshotForRecipeId = useCallback(
    async (targetRecipeId: string, requestedServings: number | null) => {
      const recipeLoader = depsRef.current.loadRecipe ?? loadRecipeById;
      const discoveryLoader = depsRef.current.loadDiscovery ?? loadDiscoveryBundle;
      const allergensLoader = depsRef.current.loadAllergensMap ?? loadAllergenMappings;
      const [recipe, bundle, mappings] = await Promise.all([
        recipeLoader(targetRecipeId),
        discoveryLoader(),
        allergensLoader(),
      ]);
      if (!recipe) {
        return null;
      }
      const effectiveServings = requestedServings ?? recipe.servings;
      const snapshot = buildRecipeSnapshot({
        recipe,
        catalogueVersion: bundle.manifest.catalogueVersion,
        selectedServings: effectiveServings,
        dictionary: bundle.dictionary,
        allergensFile: bundle.allergens,
        allergenMappingsFile: mappings,
      });
      return { recipe, snapshot, effectiveServings };
    },
    [],
  );

  // Wire lock manager cross-tab handlers and audio service subscription
  useEffect(() => {
    mountedRef.current = true;
    const manager = ensureLockManager();
    const audio = ensureAudioService();

    const unsubAudio = audio.subscribe((status) => {
      if (mountedRef.current) {
        setAudioStatus(status);
      }
    });

    const unsubNotifSettings = dbChangeNotifier.subscribe((event) => {
      if (event.table === 'notificationSettings') {
        void settingsRepo
          .getNotificationSettings()
          .then((latestNotif) => {
            if (mountedRef.current) {
              notificationSettingsRef.current = latestNotif;
              setNotificationSettings(latestNotif);
            }
          })
          .catch(() => {
            // Keep existing cached notification settings on transient read failure.
          });
      }
    });

    manager.setHandlers({
      onTakeOverRequested: async () => {
        const current = sessionRef.current;
        if (!current || ownershipStateRef.current !== 'owner') {
          return current?.revision ?? null;
        }
        // Pause running timers & stopwatches cleanly and flush final save BEFORE releasing control (S7-D5)
        const pausedTimers = pauseAllRunningTimers(timerStateRef.current, clock);
        const pausedSw = pauseAllTaskStopwatches(
          stopwatchStateRef.current,
          current.taskStates,
          clock,
        );
        stopwatchStateRef.current = pausedSw.stopwatchState;
        syncTimerState(pausedTimers);
        syncSessionState({
          ...current,
          taskStates: pausedSw.taskStates,
          timerStates: { ...pausedTimers.timers },
        });
        audio.stopRepeatingAlert();
        return await flushImmediateSave();
      },
      onOwnershipLost: (lostSessionId) => {
        if (!mountedRef.current) {
          return;
        }
        const pausedTimers = pauseAllRunningTimers(timerStateRef.current, clock);
        if (sessionRef.current) {
          const pausedSw = pauseAllTaskStopwatches(
            stopwatchStateRef.current,
            sessionRef.current.taskStates,
            clock,
          );
          stopwatchStateRef.current = pausedSw.stopwatchState;
        }
        syncTimerState(pausedTimers);
        audio.stopRepeatingAlert();
        syncOwnershipState(
          'read_only',
          'Another tab took over this cooking session. This tab is now read-only.',
        );
        void reloadReadOnlyFromDb(lostSessionId);
      },
      onPeerSessionUpdated: (updatedSessionId) => {
        if (!mountedRef.current || ownershipStateRef.current === 'owner') {
          return;
        }
        if (sessionRef.current?.sessionId === updatedSessionId) {
          void reloadReadOnlyFromDb(updatedSessionId);
        }
      },
    });

    return () => {
      mountedRef.current = false;
      clearRetryTimer();
      unsubAudio();
      unsubNotifSettings();
      audio.dispose();
      audioServiceRef.current = null;
      manager.dispose();
      lockManagerRef.current = null;
    };
  }, [
    clearRetryTimer,
    clock,
    ensureAudioService,
    ensureLockManager,
    flushImmediateSave,
    reloadReadOnlyFromDb,
    settingsRepo,
    syncOwnershipState,
    syncSessionState,
    syncTimerState,
  ]);

  /**
   * UX-D3: Commits a preloaded snapshot into a new IndexedDB session after preparation
   * finishes or is skipped. Single-flight guarded so countdown + Skip can never double-create.
   */
  const commitPreparedLaunch = useCallback(async () => {
    if (launchingFromPrepRef.current) {
      return;
    }
    const payload = preparedLaunchRef.current;
    if (!payload) {
      return;
    }

    launchingFromPrepRef.current = true;
    preparedLaunchRef.current = null;
    setPhase('loading');
    void ensureAudioService().unlock();

    try {
      const nowIso = clock.wallNowIso();
      const baseStates = buildInitialTaskStates(payload.snapshot.tasks);
      const { taskStates: initialTaskStates, autoStartedTaskId } = applyInitialTaskAutoStart(
        payload.snapshot.tasks,
        baseStates,
        nowIso,
      );
      const firstTaskId = autoStartedTaskId ?? payload.snapshot.tasks[0]?.taskId ?? null;

      let created: CookingSessionRecord;
      if (payload.pauseExistingActive) {
        const res = await sessionsRepo.pauseActiveAndStartSession(
          {
            recipeId,
            servings: payload.effectiveServings,
            recipeSnapshot: payload.snapshot,
            taskStates: initialTaskStates,
            currentTaskId: firstTaskId,
          },
          { now: nowIso },
        );
        created = res.createdSession;
      } else {
        created = await sessionsRepo.startSession(
          {
            recipeId,
            servings: payload.effectiveServings,
            recipeSnapshot: payload.snapshot,
            taskStates: initialTaskStates,
            currentTaskId: firstTaskId,
          },
          { now: nowIso },
        );
      }

      if (!mountedRef.current) {
        return;
      }
      setPreparedPreview(null);
      await activateSessionRecord(created, { isFreshStart: true });
    } catch {
      if (mountedRef.current) {
        setPreparedPreview(null);
        setPhase('storage_unavailable');
      }
    } finally {
      launchingFromPrepRef.current = false;
    }
  }, [activateSessionRecord, clock, ensureAudioService, recipeId, sessionsRepo]);

  const enterPreparationOrStartImmediately = useCallback(
    async (
      built: {
        snapshot: CookingSessionRecipeSnapshot;
        effectiveServings: number;
      },
      pauseExistingActive: boolean,
    ) => {
      preparedLaunchRef.current = {
        snapshot: built.snapshot,
        effectiveServings: built.effectiveServings,
        pauseExistingActive,
      };
      setPreparedPreview({
        recipeId: built.snapshot.recipeId,
        recipeName: built.snapshot.name,
        originalRecipeName: built.snapshot.originalRecipeName ?? null,
        cuisineDisplay: built.snapshot.cuisineDisplay,
        courseDisplay: built.snapshot.courseDisplay,
        servings: built.effectiveServings,
        totalTasks: built.snapshot.tasks.length,
        totalSteps: built.snapshot.steps.length,
      });

      if (prepDurationSeconds <= 0) {
        await commitPreparedLaunch();
        return;
      }

      setPrepCountdownSeconds(prepDurationSeconds);
      setPhase('preparing');
    },
    [commitPreparedLaunch, prepDurationSeconds],
  );

  // Preparation countdown interval (UX-D3: 10s countdown; zero orphan DB session if cancelled)
  useEffect(() => {
    if (phase !== 'preparing') {
      return;
    }
    const timer = setInterval(() => {
      setPrepCountdownSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          void commitPreparedLaunch();
          return 0;
        }
        return prev - 1;
      });
    }, 1_000);
    return () => {
      clearInterval(timer);
    };
  }, [commitPreparedLaunch, phase]);

  // Initial load & entry resolution
  useEffect(() => {
    let cancelled = false;

    const initialize = async () => {
      setPhase('loading');
      setInvalidSessionReason(null);
      setCorruptedSessionId(null);
      setCorruptedIssues([]);
      setExistingActiveSession(null);
      setCompletedResult(null);
      setLastCompletedTaskId(null);
      setPreparedPreview(null);
      preparedLaunchRef.current = null;

      try {
        const notif = await settingsRepo.getNotificationSettings();
        if (!cancelled) {
          notificationSettingsRef.current = notif;
          setNotificationSettings(notif);
        }
      } catch {
        if (!cancelled) {
          setPhase('storage_unavailable');
        }
        return;
      }

      // Case 1: Explicit `?sessionId=...` resume request (S6-D10) — bypasses preparation screen!
      if (handoff.sessionId !== null) {
        try {
          const check = await sessionsRepo.getResumableSession(handoff.sessionId, recipeId);
          if (cancelled) return;
          if (check.status === 'invalid_or_unavailable') {
            setInvalidSessionReason(check.reason);
            setPhase('invalid_session');
            return;
          }
          await activateSessionRecord(check.session, { isFreshStart: false });
          return;
        } catch {
          if (!cancelled) {
            setPhase('storage_unavailable');
          }
          return;
        }
      }

      // Case 2: Fresh entry (`/recipes/:recipeId/cook?servings=N`) — check existing Active session (S7-D5)
      try {
        const existingActive = await sessionsRepo.getActiveByRecipeId(recipeId);
        if (cancelled) return;
        if (existingActive) {
          setExistingActiveSession(existingActive);
          setPhase('active_conflict');
          return;
        }
      } catch {
        if (!cancelled) {
          setPhase('storage_unavailable');
        }
        return;
      }

      // Case 3: No active session exists — preload snapshot and show UX-D3 preparation screen
      try {
        const built = await buildSnapshotForRecipeId(recipeId, handoff.servings);
        if (cancelled) return;
        if (!built) {
          setPhase('recipe_unavailable');
          return;
        }
        await enterPreparationOrStartImmediately(built, false);
      } catch {
        if (!cancelled) {
          setPhase('storage_unavailable');
        }
      }
    };

    void initialize();

    return () => {
      cancelled = true;
    };
  }, [
    activateSessionRecord,
    buildSnapshotForRecipeId,
    enterPreparationOrStartImmediately,
    handoff.servings,
    handoff.sessionId,
    recipeId,
    sessionsRepo,
    settingsRepo,
  ]);

  // Monotonic timer tick loop + audio & notification trigger
  useEffect(() => {
    if (phase !== 'ready' || ownershipState !== 'owner' || session?.status !== 'Active') {
      activeTickLastMonoRef.current = null;
      return;
    }

    activeTickLastMonoRef.current = clock.monotonicNowMs();

    const interval = setInterval(() => {
      const nowMono = clock.monotonicNowMs();
      if (activeTickLastMonoRef.current !== null) {
        const deltaMs = Math.max(0, nowMono - activeTickLastMonoRef.current);
        activeDurationRemainderMsRef.current += deltaMs;
        if (activeDurationRemainderMsRef.current >= 1000) {
          const wholeSeconds = Math.floor(activeDurationRemainderMsRef.current / 1000);
          activeDurationRemainderMsRef.current -= wholeSeconds * 1000;
          const current = sessionRef.current;
          if (current && current.status === 'Active') {
            syncSessionState({
              ...current,
              activeDurationSeconds: current.activeDurationSeconds + wholeSeconds,
            });
          }
        }
      }
      activeTickLastMonoRef.current = nowMono;

      const tick = tickTimers(timerStateRef.current, clock);
      if (tick.changed) {
        syncTimerState(tick.state);
        const current = sessionRef.current;
        if (current) {
          syncSessionState({
            ...current,
            timerStates: { ...tick.state.timers },
          });
        }
      }

      // UX-D3: Advance all independent monotonic per-task stopwatches across task switches
      const currentForSw = sessionRef.current;
      if (currentForSw && currentForSw.status === 'Active') {
        const swTick = tickTaskStopwatches(
          stopwatchStateRef.current,
          currentForSw.taskStates,
          clock,
        );
        if (swTick.changed) {
          stopwatchStateRef.current = swTick.stopwatchState;
          syncSessionState({
            ...currentForSw,
            taskStates: swTick.taskStates,
          });
        }
      }

      if (tick.newlyExpiredTimerIds.length > 0) {
        enqueueAutosave();
        const notif = notificationSettingsRef.current;
        const audio = ensureAudioService();
        if (notif) {
          audio.startRepeatingAlert({
            sound: notif.selectedSound,
            volume: notif.volume,
            repeatUntilAcknowledged: notif.repeatUntilAcknowledged,
            enabled: notif.timerSoundEnabled,
          });
        }
        const current = sessionRef.current;
        for (const expiredId of tick.newlyExpiredTimerIds) {
          const timer = tick.state.timers[expiredId];
          const task = current?.recipeSnapshot.tasks.find((t) => t.taskId === timer?.taskId);
          const taskLabel = task ? `Task ${task.order}` : 'Cooking task';
          setStatusAnnouncement(`Timer finished for ${taskLabel}.`);
          showTimerExpiredBrowserNotification({
            title: 'Cooking Buddy Timer Finished',
            body: `${current?.recipeSnapshot.name ?? 'Recipe'} — ${taskLabel}`,
            tag: `cb-timer-${expiredId}`,
          });
        }
      }
    }, tickIntervalMs);

    return () => {
      clearInterval(interval);
    };
  }, [
    clock,
    enqueueAutosave,
    ensureAudioService,
    ownershipState,
    phase,
    session?.status,
    syncSessionState,
    syncTimerState,
    tickIntervalMs,
  ]);

  // Periodic ~5s checkpoint while active and running timers or stopwatches exist (D13)
  useEffect(() => {
    if (phase !== 'ready' || ownershipState !== 'owner' || session?.status !== 'Active') {
      return;
    }
    const interval = setInterval(() => {
      const current = sessionRef.current;
      if (
        hasRunningTimers(timerStateRef.current.timers) ||
        (current && hasRunningTaskStopwatches(current.taskStates))
      ) {
        enqueueAutosave();
      }
    }, checkpointIntervalMs);

    return () => {
      clearInterval(interval);
    };
  }, [checkpointIntervalMs, enqueueAutosave, ownershipState, phase, session?.status]);

  // Stop repeating audio whenever zero expired timers remain
  const expiredTimers = useMemo(
    () => getExpiredTimers(timerEngineState.timers),
    [timerEngineState.timers],
  );

  useEffect(() => {
    if (expiredTimers.length === 0) {
      audioServiceRef.current?.stopRepeatingAlert();
    }
  }, [expiredTimers.length]);

  // Browser lifecycle hooks (`visibilitychange` & `pagehide`): best-effort monotonic pause + save
  useEffect(() => {
    if (phase !== 'ready' || ownershipState !== 'owner') {
      return;
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        const current = sessionRef.current;
        const timersRunning = hasRunningTimers(timerStateRef.current.timers);
        const swRunning = current ? hasRunningTaskStopwatches(current.taskStates) : false;
        if (timersRunning || swRunning) {
          const paused = pauseAllRunningTimers(timerStateRef.current, clock);
          syncTimerState(paused);
          if (current) {
            const pausedSw = pauseAllTaskStopwatches(
              stopwatchStateRef.current,
              current.taskStates,
              clock,
            );
            stopwatchStateRef.current = pausedSw.stopwatchState;
            syncSessionState({
              ...current,
              taskStates: pausedSw.taskStates,
              timerStates: { ...paused.timers },
            });
          }
          enqueueAutosave();
        }
      }
    };

    const handlePageHide = () => {
      const current = sessionRef.current;
      if (current && ownershipStateRef.current === 'owner') {
        const paused = pauseAllRunningTimers(timerStateRef.current, clock);
        const pausedSw = pauseAllTaskStopwatches(
          stopwatchStateRef.current,
          current.taskStates,
          clock,
        );
        stopwatchStateRef.current = pausedSw.stopwatchState;
        syncTimerState(paused);
        syncSessionState({
          ...current,
          taskStates: pausedSw.taskStates,
          timerStates: { ...paused.timers },
        });
        enqueueAutosave();
        lockManagerRef.current?.releaseBestEffortSync();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [clock, enqueueAutosave, ownershipState, phase, syncSessionState, syncTimerState]);

  // Entry resolution actions
  const skipPreparation = useCallback(async () => {
    await commitPreparedLaunch();
  }, [commitPreparedLaunch]);

  const resumeExistingActiveSession = useCallback(async () => {
    if (!existingActiveSession) {
      return;
    }
    setPhase('loading');
    setExistingActiveSession(null);
    await activateSessionRecord(existingActiveSession, { isFreshStart: false });
  }, [activateSessionRecord, existingActiveSession]);

  const pauseExistingAndStartNewSession = useCallback(async () => {
    setPhase('loading');
    setExistingActiveSession(null);
    try {
      const built = await buildSnapshotForRecipeId(recipeId, handoff.servings);
      if (!built) {
        setPhase('recipe_unavailable');
        return;
      }
      await enterPreparationOrStartImmediately(built, true);
    } catch {
      setPhase('storage_unavailable');
    }
  }, [buildSnapshotForRecipeId, enterPreparationOrStartImmediately, handoff.servings, recipeId]);

  const startFreshSessionFromInvalid = useCallback(async () => {
    setPhase('loading');
    setInvalidSessionReason(null);
    try {
      const existingActive = await sessionsRepo.getActiveByRecipeId(recipeId);
      if (existingActive) {
        setExistingActiveSession(existingActive);
        setPhase('active_conflict');
        return;
      }
      const built = await buildSnapshotForRecipeId(recipeId, handoff.servings);
      if (!built) {
        setPhase('recipe_unavailable');
        return;
      }
      await enterPreparationOrStartImmediately(built, false);
    } catch {
      setPhase('storage_unavailable');
    }
  }, [
    buildSnapshotForRecipeId,
    enterPreparationOrStartImmediately,
    handoff.servings,
    recipeId,
    sessionsRepo,
  ]);

  const discardCorruptedSessionAndStartFresh = useCallback(async () => {
    setPhase('loading');
    try {
      if (corruptedSessionId) {
        const row = await sessionsRepo.getById(corruptedSessionId);
        if (row && row.status !== 'Completed') {
          await sessionsRepo.softDeleteSession(row.sessionId, row.revision, {
            now: clock.wallNowIso(),
          });
        }
      }
      setCorruptedSessionId(null);
      setCorruptedIssues([]);
      await startFreshSessionFromInvalid();
    } catch {
      setPhase('storage_unavailable');
    }
  }, [clock, corruptedSessionId, sessionsRepo, startFreshSessionFromInvalid]);

  const takeOverOwnership = useCallback(async (): Promise<AcquireLockResult | null> => {
    const current = sessionRef.current;
    if (!current) {
      return null;
    }
    const manager = ensureLockManager();
    syncOwnershipState('taking_over', 'Requesting control from the other tab…');

    const result = await manager.requestTakeOver(current.sessionId);
    if (!mountedRef.current) {
      return result;
    }

    if (!result.acquired) {
      let msg = 'Another tab still holds control of this cooking session.';
      if (result.reason === 'previous_owner_unresponsive') {
        msg =
          'The other tab did not respond to the handoff request and still holds the session lock. Switch to or close the other tab, or try again.';
      } else if (result.reason === 'lease_still_active') {
        const secs = Math.max(1, Math.ceil((result.retryAfterMs ?? 0) / 1000));
        msg = `The other tab still has an active lease (expires in ~${secs}s if closed/unresponsive). Retry shortly or close the other tab.`;
      } else if (result.reason === 'storage_unavailable') {
        setPhase('storage_unavailable');
        return result;
      }
      syncOwnershipState('read_only', msg);
      return result;
    }

    // S7-D5: Reload latest persisted session returned by atomic claim before becoming editable
    const latest = result.session;
    const normalizedTaskStates = recalculateTaskStates(
      latest.recipeSnapshot.tasks,
      latest.taskStates,
    );
    const recoveredSw = recoverStopwatchesAfterReload(normalizedTaskStates);
    stopwatchStateRef.current = recoveredSw.stopwatchState;
    const recoveredTimers = recoverTimersAfterReload(latest.timerStates);
    syncSessionState({
      ...latest,
      taskStates: recoveredSw.taskStates,
      timerStates: { ...recoveredTimers.timers },
    });
    syncTimerState(recoveredTimers);
    syncOwnershipState('owner', null);
    setSaveState('saved');
    setSaveErrorMessage(null);
    const notes = await notesRepo.listBySessionId(latest.sessionId).catch(() => []);
    if (mountedRef.current) {
      setSessionNotes(notes);
    }
    setStatusAnnouncement('You now have control of this cooking session.');
    return result;
  }, [ensureLockManager, notesRepo, syncOwnershipState, syncSessionState, syncTimerState]);

  // Task operations
  const focusTask = useCallback(
    (taskId: string) => {
      const current = sessionRef.current;
      if (!current) return;
      if (ownershipStateRef.current !== 'owner') {
        // Read-only navigation allows inspecting tasks locally without persisting writes
        syncSessionState({ ...current, currentTaskId: taskId });
        return;
      }
      syncSessionState({ ...current, currentTaskId: taskId });
      enqueueAutosave();
    },
    [enqueueAutosave, syncSessionState],
  );

  const startTaskById = useCallback(
    (taskId: string) => {
      const current = sessionRef.current;
      if (!current || ownershipStateRef.current !== 'owner' || current.status !== 'Active') {
        return;
      }
      const task = current.recipeSnapshot.tasks.find((t) => t.taskId === taskId);
      if (!task) return;
      void ensureAudioService().unlock();

      let nextTaskStates = startTask(
        current.recipeSnapshot.tasks,
        current.taskStates,
        taskId,
        clock.wallNowIso(),
      );
      if (isTaskStopwatchEligible(task)) {
        const startedSw = startTaskStopwatch(
          stopwatchStateRef.current,
          nextTaskStates,
          taskId,
          clock,
        );
        stopwatchStateRef.current = startedSw.stopwatchState;
        nextTaskStates = startedSw.taskStates;
      }
      syncSessionState({
        ...current,
        taskStates: nextTaskStates,
        currentTaskId: taskId,
      });
      setStatusAnnouncement(
        isTaskStopwatchEligible(task)
          ? `Started ${task.title ?? `Task ${task.order}`}. Stopwatch running.`
          : `Started ${task.title ?? `Task ${task.order}`}.`,
      );
      enqueueAutosave();
    },
    [clock, enqueueAutosave, ensureAudioService, syncSessionState],
  );

  const pauseTaskStopwatchById = useCallback(
    (taskId: string) => {
      const current = sessionRef.current;
      if (!current || ownershipStateRef.current !== 'owner') return;
      const paused = pauseTaskStopwatch(
        stopwatchStateRef.current,
        current.taskStates,
        taskId,
        clock,
      );
      stopwatchStateRef.current = paused.stopwatchState;
      syncSessionState({
        ...current,
        taskStates: paused.taskStates,
      });
      enqueueAutosave();
    },
    [clock, enqueueAutosave, syncSessionState],
  );

  const resumeTaskStopwatchById = useCallback(
    (taskId: string) => {
      const current = sessionRef.current;
      if (!current || ownershipStateRef.current !== 'owner' || current.status !== 'Active') return;
      const task = current.recipeSnapshot.tasks.find((t) => t.taskId === taskId);
      if (!task || !isTaskStopwatchEligible(task)) return;
      const state = current.taskStates[taskId];
      if (!state || state.status !== 'Active') return;

      const resumed = startTaskStopwatch(
        stopwatchStateRef.current,
        current.taskStates,
        taskId,
        clock,
      );
      stopwatchStateRef.current = resumed.stopwatchState;
      syncSessionState({
        ...current,
        taskStates: resumed.taskStates,
      });
      enqueueAutosave();
    },
    [clock, enqueueAutosave, syncSessionState],
  );

  const goToPrevInstruction = useCallback(
    (taskId: string) => {
      const current = sessionRef.current;
      if (!current) return;
      const steps = getTaskSteps(current.recipeSnapshot, taskId);
      const currentIdx = current.taskStates[taskId]?.currentInstructionIndex ?? 0;
      if (currentIdx <= 0) return;
      const nextTaskStates = setTaskInstructionIndex(
        current.taskStates,
        taskId,
        currentIdx - 1,
        steps.length,
      );
      syncSessionState({ ...current, taskStates: nextTaskStates });
      if (ownershipStateRef.current === 'owner') {
        enqueueAutosave();
      }
    },
    [enqueueAutosave, syncSessionState],
  );

  const goToNextInstruction = useCallback(
    (taskId: string) => {
      const current = sessionRef.current;
      if (!current) return;
      const steps = getTaskSteps(current.recipeSnapshot, taskId);
      const currentIdx = current.taskStates[taskId]?.currentInstructionIndex ?? 0;
      if (currentIdx >= steps.length - 1) return;
      const nextTaskStates = setTaskInstructionIndex(
        current.taskStates,
        taskId,
        currentIdx + 1,
        steps.length,
      );
      syncSessionState({ ...current, taskStates: nextTaskStates });
      if (ownershipStateRef.current === 'owner') {
        enqueueAutosave();
      }
    },
    [enqueueAutosave, syncSessionState],
  );

  const setTaskInstructionCursor = useCallback(
    (taskId: string, index: number) => {
      const current = sessionRef.current;
      if (!current) return;
      const steps = getTaskSteps(current.recipeSnapshot, taskId);
      const nextTaskStates = setTaskInstructionIndex(
        current.taskStates,
        taskId,
        index,
        steps.length,
      );
      syncSessionState({ ...current, taskStates: nextTaskStates });
      if (ownershipStateRef.current === 'owner') {
        enqueueAutosave();
      }
    },
    [enqueueAutosave, syncSessionState],
  );

  const goToPreviousTask = useCallback(() => {
    const current = sessionRef.current;
    if (!current) return;
    const prevId = getPreviousTaskId(current.recipeSnapshot.tasks, current.currentTaskId);
    if (prevId) {
      focusTask(prevId);
    }
  }, [focusTask]);

  const goToNextAvailableTask = useCallback(() => {
    const current = sessionRef.current;
    if (!current) return;
    const nextId = getNextAvailableTaskId(
      current.recipeSnapshot.tasks,
      current.taskStates,
      current.currentTaskId,
    );
    if (nextId) {
      focusTask(nextId);
    }
  }, [focusTask]);

  // Forward ref so completeTaskById / skipTaskById can trigger UX-D1 immediate automatic completion
  const triggerAutoCompleteRef = useRef<(() => Promise<boolean>) | null>(null);

  const completeTaskById = useCallback(
    (taskId: string) => {
      const current = sessionRef.current;
      if (!current || ownershipStateRef.current !== 'owner' || current.status !== 'Active') {
        return;
      }
      // Stop task stopwatch & resolve/dismiss all timers linked to this task (discarding remaining time
      // on confirmed early completion and clearing expired alerts without affecting parallel tasks).
      const stoppedSw = pauseTaskStopwatch(
        stopwatchStateRef.current,
        current.taskStates,
        taskId,
        clock,
      );
      stopwatchStateRef.current = stoppedSw.stopwatchState;
      const resolvedTimers = resolveTimersForTask(timerStateRef.current, taskId, clock);
      syncTimerState(resolvedTimers);

      const nextTaskStates = completeTask(
        current.recipeSnapshot.tasks,
        stoppedSw.taskStates,
        taskId,
        clock.wallNowIso(),
      );
      const readyToComplete = canSessionAutoComplete(
        current.recipeSnapshot.tasks,
        nextTaskStates,
        resolvedTimers.timers,
      );
      const nextReady = getNextAvailableTaskId(
        current.recipeSnapshot.tasks,
        nextTaskStates,
        taskId,
      );
      syncSessionState({
        ...current,
        taskStates: nextTaskStates,
        timerStates: { ...resolvedTimers.timers },
        currentTaskId: nextReady ?? taskId,
      });

      if (readyToComplete) {
        // UX-D1: Immediate automatic completion once all required tasks are terminal & zero unresolved timers remain
        setLastCompletedTaskId(taskId);
        setStatusAnnouncement('All cooking tasks finished. Completing session.');
        void triggerAutoCompleteRef.current?.();
        return;
      }

      setStatusAnnouncement('Task marked completed.');
      enqueueAutosave();
    },
    [clock, enqueueAutosave, syncSessionState, syncTimerState],
  );

  const skipTaskById = useCallback(
    (taskId: string) => {
      const current = sessionRef.current;
      if (!current || ownershipStateRef.current !== 'owner' || current.status !== 'Active') {
        return;
      }
      // Stop task stopwatch & resolve/dismiss all timers linked to this task without affecting parallel tasks.
      const stoppedSw = pauseTaskStopwatch(
        stopwatchStateRef.current,
        current.taskStates,
        taskId,
        clock,
      );
      stopwatchStateRef.current = stoppedSw.stopwatchState;
      const resolvedTimers = resolveTimersForTask(timerStateRef.current, taskId, clock);
      syncTimerState(resolvedTimers);

      const nextTaskStates = skipTask(
        current.recipeSnapshot.tasks,
        stoppedSw.taskStates,
        taskId,
        clock.wallNowIso(),
      );
      const readyToComplete = canSessionAutoComplete(
        current.recipeSnapshot.tasks,
        nextTaskStates,
        resolvedTimers.timers,
      );
      const nextReady = getNextAvailableTaskId(
        current.recipeSnapshot.tasks,
        nextTaskStates,
        taskId,
      );
      syncSessionState({
        ...current,
        taskStates: nextTaskStates,
        timerStates: { ...resolvedTimers.timers },
        currentTaskId: nextReady ?? taskId,
      });

      if (readyToComplete) {
        // UX-D1: Immediate automatic completion when skipping the final remaining task
        setLastCompletedTaskId(taskId);
        setStatusAnnouncement('All cooking tasks finished. Completing session.');
        void triggerAutoCompleteRef.current?.();
        return;
      }

      setStatusAnnouncement('Task skipped.');
      enqueueAutosave();
    },
    [clock, enqueueAutosave, syncSessionState, syncTimerState],
  );

  const undoTaskById = useCallback(
    (taskId: string): UndoTaskResult => {
      const current = sessionRef.current;
      if (!current || ownershipStateRef.current !== 'owner' || current.status !== 'Active') {
        return {
          ok: false,
          blockingTaskIds: [],
          reason: 'Session must be active and controlled by this tab to undo tasks.',
        };
      }
      const result = undoTask(
        current.recipeSnapshot.tasks,
        current.taskStates,
        timerStateRef.current.timers,
        taskId,
      );
      if (!result.ok) {
        setStatusAnnouncement(result.reason);
        return result;
      }
      syncSessionState({
        ...current,
        taskStates: result.taskStates,
        currentTaskId: taskId,
      });
      setStatusAnnouncement('Task reverted to Ready.');
      enqueueAutosave();
      return result;
    },
    [enqueueAutosave, syncSessionState],
  );

  // Timer operations (all strictly linked to taskId; preserve durable startedAt on task!)
  const createAndStartTaskTimer = useCallback(
    (taskId: string, durationSeconds: number) => {
      const current = sessionRef.current;
      if (!current || ownershipStateRef.current !== 'owner' || current.status !== 'Active') {
        return;
      }
      void ensureAudioService().unlock();
      const validIds = new Set(current.recipeSnapshot.tasks.map((t) => t.taskId));
      const { state: nextTimerState } = createTaskTimer(
        timerStateRef.current,
        { taskId, durationSeconds, autoStart: true },
        validIds,
        clock,
      );
      // Ensure a Ready task transitions to Active when a timer starts on it, and record durable startedAt!
      let nextTaskStates = current.taskStates;
      if (nextTaskStates[taskId]?.status === 'Ready') {
        nextTaskStates = startTask(
          current.recipeSnapshot.tasks,
          nextTaskStates,
          taskId,
          clock.wallNowIso(),
        );
      }
      nextTaskStates = markTaskStarted(nextTaskStates, taskId, clock.wallNowIso());
      syncTimerState(nextTimerState);
      syncSessionState({
        ...current,
        taskStates: nextTaskStates,
        timerStates: { ...nextTimerState.timers },
      });
      setStatusAnnouncement('Task timer started.');
      enqueueAutosave();
    },
    [clock, enqueueAutosave, ensureAudioService, syncSessionState, syncTimerState],
  );

  const startTaskTimer = useCallback(
    (timerId: string) => {
      const current = sessionRef.current;
      if (!current || ownershipStateRef.current !== 'owner' || current.status !== 'Active') {
        return;
      }
      void ensureAudioService().unlock();
      const targetTimer = timerStateRef.current.timers[timerId];
      if (!targetTimer) return;
      const nextTimerState = startTimer(timerStateRef.current, timerId, clock);
      const nextTaskStates = markTaskStarted(
        current.taskStates,
        targetTimer.taskId,
        clock.wallNowIso(),
      );
      syncTimerState(nextTimerState);
      syncSessionState({
        ...current,
        taskStates: nextTaskStates,
        timerStates: { ...nextTimerState.timers },
      });
      enqueueAutosave();
    },
    [clock, enqueueAutosave, ensureAudioService, syncSessionState, syncTimerState],
  );

  const pauseTaskTimer = useCallback(
    (timerId: string) => {
      const current = sessionRef.current;
      if (!current || ownershipStateRef.current !== 'owner') return;
      const nextTimerState = pauseTimer(timerStateRef.current, timerId, clock);
      syncTimerState(nextTimerState);
      syncSessionState({ ...current, timerStates: { ...nextTimerState.timers } });
      enqueueAutosave();
    },
    [clock, enqueueAutosave, syncSessionState, syncTimerState],
  );

  const resumeTaskTimer = useCallback(
    (timerId: string) => {
      const current = sessionRef.current;
      if (!current || ownershipStateRef.current !== 'owner' || current.status !== 'Active') {
        return;
      }
      void ensureAudioService().unlock();
      const targetTimer = timerStateRef.current.timers[timerId];
      if (!targetTimer) return;
      const nextTimerState = resumeTimer(timerStateRef.current, timerId, clock);
      const nextTaskStates = markTaskStarted(
        current.taskStates,
        targetTimer.taskId,
        clock.wallNowIso(),
      );
      syncTimerState(nextTimerState);
      syncSessionState({
        ...current,
        taskStates: nextTaskStates,
        timerStates: { ...nextTimerState.timers },
      });
      enqueueAutosave();
    },
    [clock, enqueueAutosave, ensureAudioService, syncSessionState, syncTimerState],
  );

  const resetTaskTimer = useCallback(
    (timerId: string) => {
      const current = sessionRef.current;
      if (!current || ownershipStateRef.current !== 'owner') return;
      // Preserve task.startedAt intentionally when resetting timer.
      const nextTimerState = resetTimer(timerStateRef.current, timerId, clock);
      syncTimerState(nextTimerState);
      syncSessionState({ ...current, timerStates: { ...nextTimerState.timers } });
      enqueueAutosave();
    },
    [clock, enqueueAutosave, syncSessionState, syncTimerState],
  );

  const cancelTaskTimer = useCallback(
    (timerId: string) => {
      const current = sessionRef.current;
      if (!current || ownershipStateRef.current !== 'owner') return;
      // Preserve task.startedAt intentionally when cancelling timer.
      const nextTimerState = cancelTimer(timerStateRef.current, timerId);
      syncTimerState(nextTimerState);
      syncSessionState({ ...current, timerStates: { ...nextTimerState.timers } });
      enqueueAutosave();
    },
    [enqueueAutosave, syncSessionState, syncTimerState],
  );

  const snoozeExpiredTimer = useCallback(
    (timerId: string) => {
      const current = sessionRef.current;
      if (!current || ownershipStateRef.current !== 'owner') return;
      const snoozeSecs = notificationSettingsRef.current?.snoozeDurationSeconds ?? 60;
      const nextTimerState = snoozeTimer(timerStateRef.current, timerId, snoozeSecs, clock);
      syncTimerState(nextTimerState);
      syncSessionState({ ...current, timerStates: { ...nextTimerState.timers } });
      setStatusAnnouncement(`Timer snoozed for ${Math.round(snoozeSecs / 60)} minute.`);
      enqueueAutosave();
    },
    [clock, enqueueAutosave, syncSessionState, syncTimerState],
  );

  const dismissExpiredTimer = useCallback(
    (timerId: string) => {
      const current = sessionRef.current;
      if (!current || ownershipStateRef.current !== 'owner') return;
      const nextTimerState = dismissTimerAlert(timerStateRef.current, timerId, clock);
      syncTimerState(nextTimerState);
      syncSessionState({ ...current, timerStates: { ...nextTimerState.timers } });
      setStatusAnnouncement('Timer alert dismissed.');
      enqueueAutosave();
    },
    [clock, enqueueAutosave, syncSessionState, syncTimerState],
  );

  // S7-D2: Dynamic active-session serving adjustment (1..100, immutable recipeSnapshot)
  const adjustServings = useCallback(
    (nextServings: number) => {
      const current = sessionRef.current;
      if (!current || ownershipStateRef.current !== 'owner') return;
      const clamped = Math.max(1, Math.min(100, Math.round(nextServings)));
      if (clamped === current.servings) return;
      syncSessionState({ ...current, servings: clamped });
      enqueueAutosave();
    },
    [enqueueAutosave, syncSessionState],
  );

  const pauseSession = useCallback(async () => {
    const current = sessionRef.current;
    if (!current || ownershipStateRef.current !== 'owner' || current.status !== 'Active') {
      return;
    }
    const pausedTimers = pauseAllRunningTimers(timerStateRef.current, clock);
    const pausedSw = pauseAllTaskStopwatches(stopwatchStateRef.current, current.taskStates, clock);
    stopwatchStateRef.current = pausedSw.stopwatchState;
    syncTimerState(pausedTimers);
    syncSessionState({
      ...current,
      status: 'Paused',
      pausedAt: clock.wallNowIso(),
      taskStates: pausedSw.taskStates,
      timerStates: { ...pausedTimers.timers },
    });
    audioServiceRef.current?.stopRepeatingAlert();
    setStatusAnnouncement('Cooking session paused.');
    await flushImmediateSave();
  }, [clock, flushImmediateSave, syncSessionState, syncTimerState]);

  const resumeSession = useCallback(async () => {
    const current = sessionRef.current;
    if (!current || ownershipStateRef.current !== 'owner' || current.status !== 'Paused') {
      return;
    }
    // UX-D3: Resume stopwatches for Active stopwatch-eligible tasks; D13 countdown timers stay paused for deliberate restart
    const resumedSw = resumeActiveTaskStopwatches(
      current.recipeSnapshot.tasks,
      current.taskStates,
      clock,
    );
    stopwatchStateRef.current = resumedSw.stopwatchState;
    syncSessionState({
      ...current,
      status: 'Active',
      pausedAt: null,
      taskStates: resumedSw.taskStates,
    });
    activeTickLastMonoRef.current = clock.monotonicNowMs();
    setStatusAnnouncement('Cooking session resumed.');
    await flushImmediateSave();
  }, [clock, flushImmediateSave, syncSessionState]);

  const exitCooking = useCallback(async (): Promise<string> => {
    const current = sessionRef.current;
    if (current && ownershipStateRef.current === 'owner' && current.status !== 'Completed') {
      const pausedTimers = pauseAllRunningTimers(timerStateRef.current, clock);
      const pausedSw = pauseAllTaskStopwatches(
        stopwatchStateRef.current,
        current.taskStates,
        clock,
      );
      stopwatchStateRef.current = pausedSw.stopwatchState;
      syncTimerState(pausedTimers);
      syncSessionState({
        ...current,
        status: 'Paused',
        pausedAt: clock.wallNowIso(),
        taskStates: pausedSw.taskStates,
        timerStates: { ...pausedTimers.timers },
      });
      audioServiceRef.current?.stopRepeatingAlert();
      await flushImmediateSave();
      await lockManagerRef.current?.release();
    }
    return buildRecipeDetailsPath(recipeId, { servings: current?.servings });
  }, [clock, flushImmediateSave, recipeId, syncSessionState, syncTimerState]);

  /**
   * S7-UX-D2 (Option A): Exit Without Saving — soft-deletes the unfinished cooking session
   * and its linked sessionNotes (recoverable for 30 days in Settings -> Recently Deleted),
   * creates zero cookingHistory entries, and releases D12 ownership cleanly.
   */
  const exitWithoutSaving = useCallback(async (): Promise<string> => {
    const current = sessionRef.current;
    const servingsForReturn = current?.servings;
    if (current && ownershipStateRef.current === 'owner' && current.status !== 'Completed') {
      const pausedTimers = pauseAllRunningTimers(timerStateRef.current, clock);
      const pausedSw = pauseAllTaskStopwatches(
        stopwatchStateRef.current,
        current.taskStates,
        clock,
      );
      stopwatchStateRef.current = pausedSw.stopwatchState;
      syncTimerState(pausedTimers);
      audioServiceRef.current?.stopRepeatingAlert();
      pendingSaveRef.current = false;
      clearRetryTimer();
      if (saveInFlightPromiseRef.current) {
        await saveInFlightPromiseRef.current;
      }
      const latest = sessionRef.current ?? current;
      try {
        await sessionsRepo.softDeleteSession(latest.sessionId, latest.revision, {
          now: clock.wallNowIso(),
        });
      } catch {
        // Even if already removed/stale, release lock cleanly and exit.
      }
      await lockManagerRef.current?.release();
      syncSessionState(null);
    }
    return buildRecipeDetailsPath(recipeId, { servings: servingsForReturn });
  }, [clearRetryTimer, clock, recipeId, sessionsRepo, syncSessionState, syncTimerState]);

  const retrySave = useCallback(async () => {
    clearRetryTimer();
    retryAttemptRef.current = 0;
    await flushImmediateSave();
  }, [clearRetryTimer, flushImmediateSave]);

  const completeCookingSession = useCallback(
    async (params: { personalRating: number | null; finalNote?: string }): Promise<boolean> => {
      if (completingRef.current) {
        return false;
      }
      const current = sessionRef.current;
      const expectedOwner = lockManagerRef.current?.getExpectedOwner() ?? null;
      if (!current || !expectedOwner || ownershipStateRef.current !== 'owner') {
        return false;
      }

      completingRef.current = true;
      setIsCompleting(true);

      try {
        // Freeze any running timers & task stopwatches cleanly first
        const pausedTimers = pauseAllRunningTimers(timerStateRef.current, clock);
        const pausedSw = pauseAllTaskStopwatches(
          stopwatchStateRef.current,
          current.taskStates,
          clock,
        );
        stopwatchStateRef.current = pausedSw.stopwatchState;
        syncTimerState(pausedTimers);
        syncSessionState({
          ...current,
          taskStates: pausedSw.taskStates,
          timerStates: { ...pausedTimers.timers },
        });
        audioServiceRef.current?.stopRepeatingAlert();

        // Flush any queued autosave first so expectedRevision is current
        if (saveInFlightRef.current || pendingSaveRef.current) {
          await drainSaveQueue();
        }
        const latestBeforeComplete = sessionRef.current;
        if (!latestBeforeComplete || ownershipStateRef.current !== 'owner') {
          return false;
        }

        const trimmedNote = (params.finalNote ?? '').trim();
        if (trimmedNote.length > 0) {
          await notesRepo.createNote(
            { sessionId: latestBeforeComplete.sessionId, content: trimmedNote },
            { now: clock.wallNowIso(), expectedOwner },
          );
        }

        const result = await sessionsRepo.completeSession(
          latestBeforeComplete.sessionId,
          latestBeforeComplete.revision,
          {
            activeDurationSeconds: latestBeforeComplete.activeDurationSeconds,
            taskStates: latestBeforeComplete.taskStates,
            timerStates: { ...pausedTimers.timers },
            personalRating: params.personalRating,
          },
          { now: clock.wallNowIso(), expectedOwner },
        );

        await lockManagerRef.current?.release();
        notifySameTabCookbookChange();
        if (!mountedRef.current) {
          return true;
        }
        const notesAfter = await notesRepo
          .listBySessionId(result.session.sessionId)
          .catch(() => null);
        if (!mountedRef.current) {
          return true;
        }
        if (notesAfter) {
          setSessionNotes(notesAfter);
        }
        syncSessionState(result.session);
        setCompletedResult(result);
        setPhase('completed');
        setStatusAnnouncement('Cooking session completed and saved to Cooking History.');
        return true;
      } catch (error) {
        if (!mountedRef.current) {
          return false;
        }
        if (error instanceof SessionOwnershipLostError || error instanceof RevisionConflictError) {
          syncOwnershipState(
            'read_only',
            'Control of this session moved to another tab before completion.',
          );
          setSaveState('conflict');
          void reloadReadOnlyFromDb(current.sessionId);
        } else {
          setSaveState('error');
          setSaveErrorMessage(
            error instanceof Error
              ? error.message
              : 'Could not complete the cooking session. Your progress is still saved locally.',
          );
        }
        return false;
      } finally {
        completingRef.current = false;
        if (mountedRef.current) {
          setIsCompleting(false);
        }
      }
    },
    [
      clock,
      drainSaveQueue,
      notesRepo,
      reloadReadOnlyFromDb,
      sessionsRepo,
      syncOwnershipState,
      syncSessionState,
      syncTimerState,
    ],
  );

  useEffect(() => {
    triggerAutoCompleteRef.current = () => completeCookingSession({ personalRating: null });
  }, [completeCookingSession]);

  /**
   * UX-D1 post-completion enrichment: updates the existing cookingHistory entry's optional
   * 1-5 rating and/or attaches a session note to that historyId without ever creating a
   * duplicate cookingHistory row or modifying recipe-wide personalRatings/personalNotes.
   */
  const enrichCompletedHistory = useCallback(
    async (params: { personalRating?: number | null; noteContent?: string }): Promise<boolean> => {
      if (!completedResult) {
        return false;
      }
      try {
        let updatedHistory = completedResult.history;
        if (
          params.personalRating !== undefined &&
          params.personalRating !== completedResult.history.personalRating
        ) {
          updatedHistory = await historyRepo.updatePersonalRating(
            completedResult.history.historyId,
            completedResult.history.revision,
            params.personalRating,
            { now: clock.wallNowIso() },
          );
        }

        const trimmedNote = (params.noteContent ?? '').trim();
        if (trimmedNote.length > 0) {
          await notesRepo.createNote(
            {
              sessionId: completedResult.session.sessionId,
              historyId: updatedHistory.historyId,
              content: trimmedNote,
            },
            { now: clock.wallNowIso() },
          );
          const notesAfter = await notesRepo.listBySessionId(completedResult.session.sessionId);
          if (mountedRef.current) {
            setSessionNotes(notesAfter);
          }
        }

        if (mountedRef.current) {
          setCompletedResult({
            session: completedResult.session,
            history: updatedHistory,
          });
          setStatusAnnouncement('Saved cooking summary details.');
        }
        notifySameTabCookbookChange();
        return true;
      } catch {
        return false;
      }
    },
    [clock, completedResult, historyRepo, notesRepo],
  );

  /**
   * UX-D1 safe final-task Undo recovery:
   * Atomically reopens the just-completed session on the final task, removes the just-created
   * history row (preventing duplicates on subsequent completion), unlinks and preserves all
   * session notes, and reacquires D12 session ownership.
   */
  const undoFinalTaskCompletion = useCallback(async (): Promise<boolean> => {
    if (reopeningRef.current || !completedResult) {
      return false;
    }
    const { session: doneSession, history } = completedResult;
    const tasks = doneSession.recipeSnapshot.tasks;
    const targetTaskId = lastCompletedTaskId ?? tasks[tasks.length - 1]?.taskId ?? null;
    if (!targetTaskId) {
      return false;
    }

    const undoRes = undoTask(tasks, doneSession.taskStates, doneSession.timerStates, targetTaskId, {
      reopenAsActive: true,
    });
    if (!undoRes.ok) {
      return false;
    }

    reopeningRef.current = true;
    try {
      const manager = ensureLockManager();
      const reopened = await sessionsRepo.reopenCompletedSessionForFinalTaskUndo({
        sessionId: doneSession.sessionId,
        historyId: history.historyId,
        expectedSessionRevision: doneSession.revision,
        taskStates: undoRes.taskStates,
        currentTaskId: targetTaskId,
        ownerTabId: manager.tabId,
        now: clock.wallNowIso(),
      });
      if (!mountedRef.current) {
        notifySameTabCookbookChange();
        return true;
      }
      notifySameTabCookbookChange();
      setCompletedResult(null);
      setLastCompletedTaskId(null);
      await activateSessionRecord(reopened.session, { isFreshStart: true });
      setStatusAnnouncement('Reopened cooking session on the last task.');
      return true;
    } catch {
      return false;
    } finally {
      reopeningRef.current = false;
    }
  }, [
    activateSessionRecord,
    clock,
    completedResult,
    ensureLockManager,
    lastCompletedTaskId,
    sessionsRepo,
  ]);

  // Session notes CRUD (strictly session-scoped per S7-D4)
  const refreshSessionNotes = useCallback(async () => {
    const current = sessionRef.current;
    if (!current) return;
    const notes = await notesRepo.listBySessionId(current.sessionId);
    if (mountedRef.current) {
      setSessionNotes(notes);
    }
  }, [notesRepo]);

  const addSessionNote = useCallback(
    async (content: string): Promise<SessionNoteRecord | null> => {
      const current = sessionRef.current;
      const expectedOwner = lockManagerRef.current?.getExpectedOwner() ?? null;
      if (!current || !expectedOwner || ownershipStateRef.current !== 'owner') {
        return null;
      }
      const created = await notesRepo.createNote(
        { sessionId: current.sessionId, content },
        { now: clock.wallNowIso(), expectedOwner },
      );
      await refreshSessionNotes();
      return created;
    },
    [clock, notesRepo, refreshSessionNotes],
  );

  const updateSessionNote = useCallback(
    async (
      noteId: string,
      revision: number,
      content: string,
    ): Promise<SessionNoteRecord | null> => {
      const expectedOwner = lockManagerRef.current?.getExpectedOwner() ?? null;
      if (!expectedOwner || ownershipStateRef.current !== 'owner') {
        return null;
      }
      const updated = await notesRepo.updateNote(noteId, revision, content, {
        now: clock.wallNowIso(),
        expectedOwner,
      });
      await refreshSessionNotes();
      return updated;
    },
    [clock, notesRepo, refreshSessionNotes],
  );

  const deleteSessionNote = useCallback(
    async (noteId: string, revision: number): Promise<{ deletedRecordId: string } | null> => {
      const expectedOwner = lockManagerRef.current?.getExpectedOwner() ?? null;
      if (!expectedOwner || ownershipStateRef.current !== 'owner') {
        return null;
      }
      const res = await notesRepo.softDeleteNote(noteId, revision, {
        now: clock.wallNowIso(),
        expectedOwner,
      });
      await refreshSessionNotes();
      return { deletedRecordId: res.deletedRecordId };
    },
    [clock, notesRepo, refreshSessionNotes],
  );

  const unlockAudio = useCallback(async () => {
    return await ensureAudioService().unlock();
  }, [ensureAudioService]);

  const optInBrowserNotifications = useCallback(async () => {
    const perm = await requestTimerBrowserNotificationPermission({
      persistPermission: async (p) => {
        await settingsRepo.setBrowserNotificationPermission(p);
      },
    });
    if (mountedRef.current) {
      setBrowserNotificationPermission(perm);
    }
    return perm;
  }, [settingsRepo]);

  const progress = useMemo<SessionProgressSummary>(() => {
    if (!session) {
      return {
        totalTasks: 0,
        completedCount: 0,
        skippedCount: 0,
        activeCount: 0,
        readyCount: 0,
        waitingCount: 0,
        doneCount: 0,
        completedPercent: 0,
        skippedPercent: 0,
        percentComplete: 0,
        allDone: false,
      };
    }
    return computeSessionProgress(session.recipeSnapshot.tasks, session.taskStates);
  }, [session]);

  return {
    phase,
    preparedPreview,
    prepCountdownSeconds,
    session,
    existingActiveSession,
    corruptedSessionId,
    corruptedIssues,
    invalidSessionReason,
    completedResult,
    canUndoFinalTaskCompletion: completedResult !== null,
    ownershipState,
    ownershipNotice,
    isOwner: ownershipState === 'owner',
    saveState,
    saveErrorMessage,
    timerEngineState,
    expiredTimers,
    progress,
    currentTaskId: session?.currentTaskId ?? null,
    notificationSettings,
    audioStatus,
    browserNotificationPermission,
    sessionNotes,
    isCompleting,
    statusAnnouncement,
    skipPreparation,
    resumeExistingActiveSession,
    pauseExistingAndStartNewSession,
    startFreshSessionFromInvalid,
    discardCorruptedSessionAndStartFresh,
    takeOverOwnership,
    focusTask,
    startTaskById,
    pauseTaskStopwatchById,
    resumeTaskStopwatchById,
    goToPrevInstruction,
    goToNextInstruction,
    setTaskInstructionCursor,
    goToPreviousTask,
    goToNextAvailableTask,
    completeTaskById,
    skipTaskById,
    undoTaskById,
    createAndStartTaskTimer,
    startTaskTimer,
    pauseTaskTimer,
    resumeTaskTimer,
    resetTaskTimer,
    cancelTaskTimer,
    snoozeExpiredTimer,
    dismissExpiredTimer,
    adjustServings,
    pauseSession,
    resumeSession,
    exitCooking,
    exitWithoutSaving,
    retrySave,
    completeCookingSession,
    enrichCompletedHistory,
    undoFinalTaskCompletion,
    addSessionNote,
    updateSessionNote,
    deleteSessionNote,
    refreshSessionNotes,
    unlockAudio,
    optInBrowserNotifications,
  };
}
