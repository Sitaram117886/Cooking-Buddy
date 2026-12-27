import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  isPersonalRecipeId,
  parseCookingStudioHandoffParams,
  resolveRecipeDetailPath,
  type CookingStudioHandoffParams,
} from '@/constants/routes';
import {
  cookingHistoryRepository,
  cookingSessionsRepository,
  dbChangeNotifier,
  personalRecipesRepository,
  RevisionConflictError,
  SessionOwnershipLostError,
  sessionNotesRepository,
  settingsRepository,
  StorageQuotaError,
  type BrowserNotificationPermission,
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
  buildInitialInstructionStates,
  buildPersonalRecipeSnapshot,
  buildRecipeSnapshot,
  cancelRunningTimersForStep,
  cancelTimer,
  computeInstructionProgress,
  createEmptyTimerEngineState,
  createStepTimer,
  defaultTimerClock,
  dismissTimerAlert,
  finishInstruction,
  getExpiredTimers,
  getNextPendingStepId,
  getNextStepId,
  getPreviousStepId,
  getTimerDisplayLabel,
  hasRunningTimers,
  normalizeSessionToInstructionModel,
  pauseAllRunningTimers,
  pauseTimer,
  readCurrentBrowserNotificationPermission,
  recoverTimersAfterReload,
  requestTimerBrowserNotificationPermission,
  resolveAllTimersOnSessionFinish,
  resumeTimer,
  SessionLockManager,
  showTimerExpiredBrowserNotification,
  skipInstruction,
  snoozeTimer,
  tickTimers,
  TimerAudioService,
  undoInstruction,
  validateStoredSessionSnapshot,
  type AcquireLockResult,
  type InstructionProgressSummary,
  type TimerAudioStatus,
  type TimerClock,
  type TimerEngineState,
} from '@/services/cooking';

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
  readonly totalSteps: number;
}

export type OwnershipUiState = 'acquiring' | 'owner' | 'read_only' | 'taking_over';

export type SaveUiState = 'saved' | 'saving' | 'error' | 'conflict';

export interface FinishStepOptions {
  /** When true, permanently removes ONLY currently running timers linked to `stepId`. */
  readonly cancelStepRunningTimers?: boolean;
  /** When false, keeps current focus on `stepId` rather than advancing to another pending step. */
  readonly advanceFocus?: boolean;
  /** When false, suppresses auto-opening the standard Finish Cooking confirmation dialog. */
  readonly openFinishConfirmationIfReady?: boolean;
}

export interface CompleteCookingSessionParams {
  readonly personalRating?: number | null;
  readonly finalNote?: string;
  /**
   * When true, permits explicit user-confirmed session completion even if other steps remain
   * incomplete (still requires at least one completed instruction).
   */
  readonly allowIncompleteSteps?: boolean;
  /**
   * Optional stepId (e.g., the final step) to mark Completed atomically as part of confirmed
   * session finalization so no intermediate state mutation occurs before confirmation.
   */
  readonly completeStepId?: string;
}

export interface CookingSessionDependencies {
  sessionsRepo?: typeof cookingSessionsRepository;
  historyRepo?: typeof cookingHistoryRepository;
  notesRepo?: typeof sessionNotesRepository;
  settingsRepo?: typeof settingsRepository;
  personalRecipesRepo?: typeof personalRecipesRepository;
  clock?: TimerClock;
  createLockManager?: () => SessionLockManager;
  createAudioService?: () => TimerAudioService;
  loadRecipe?: typeof loadRecipeById;
  loadDiscovery?: typeof loadDiscoveryBundle;
  loadAllergensMap?: typeof loadAllergenMappings;
  checkpointIntervalMs?: number;
  tickIntervalMs?: number;
  /** Preparation screen duration in seconds (default 10; 0 bypasses prep countdown in tests). */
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
  readonly ownershipState: OwnershipUiState;
  readonly ownershipNotice: string | null;
  readonly isOwner: boolean;
  readonly saveState: SaveUiState;
  readonly saveErrorMessage: string | null;
  readonly timerEngineState: TimerEngineState;
  readonly expiredTimers: ReturnType<typeof getExpiredTimers>;
  readonly progress: InstructionProgressSummary;
  readonly currentStepId: string | null;
  readonly finishConfirmationOpen: boolean;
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
  // Instruction navigation & status actions
  readonly focusStep: (stepId: string) => void;
  readonly goToPreviousStep: () => void;
  readonly goToNextStep: () => void;
  readonly finishStepById: (stepId: string, options?: FinishStepOptions) => void;
  readonly skipStepById: (stepId: string) => void;
  readonly undoStepById: (stepId: string) => void;
  // Manual instruction-linked timer actions
  readonly createAndStartStepTimer: (
    stepId: string,
    durationSeconds: number,
    label?: string,
  ) => void;
  readonly pauseStepTimer: (timerId: string) => void;
  readonly resumeStepTimer: (timerId: string) => void;
  readonly cancelStepTimer: (timerId: string) => void;
  readonly snoozeExpiredTimer: (timerId: string) => void;
  readonly dismissExpiredTimer: (timerId: string) => void;
  // Final completion confirmation & session controls
  readonly openFinishConfirmation: () => void;
  readonly dismissFinishConfirmation: () => void;
  readonly adjustServings: (servings: number) => void;
  readonly pauseSession: () => Promise<void>;
  readonly resumeSession: () => Promise<void>;
  readonly exitCooking: () => Promise<string>;
  readonly exitWithoutSaving: () => Promise<string>;
  readonly retrySave: () => Promise<void>;
  readonly completeCookingSession: (params?: CompleteCookingSessionParams) => Promise<boolean>;
  readonly enrichCompletedHistory: (params: {
    personalRating?: number | null;
    noteContent?: string;
  }) => Promise<boolean>;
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

const EMPTY_PROGRESS: InstructionProgressSummary = {
  totalSteps: 0,
  completedCount: 0,
  skippedCount: 0,
  pendingCount: 0,
  completedPercent: 0,
  skippedPercent: 0,
  percentComplete: 0,
  allTerminal: false,
  canFinishCooking: false,
  allSkipped: false,
};

export function useCookingSession(
  recipeId: string,
  searchParams: URLSearchParams,
  deps: CookingSessionDependencies = {},
): UseCookingSessionResult {
  const sessionsRepo = deps.sessionsRepo ?? cookingSessionsRepository;
  const historyRepo = deps.historyRepo ?? cookingHistoryRepository;
  const notesRepo = deps.notesRepo ?? sessionNotesRepository;
  const settingsRepo = deps.settingsRepo ?? settingsRepository;
  const personalRecipesRepo = deps.personalRecipesRepo ?? personalRecipesRepository;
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
  const [finishConfirmationOpen, setFinishConfirmationOpen] = useState(false);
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

  /** Hydrates any stored session (new or legacy parallel-task) into the instruction model non-destructively. */
  const hydrateNormalizedRecord = useCallback((record: CookingSessionRecord) => {
    const normalized = normalizeSessionToInstructionModel(record);
    const recoveredTimers = recoverTimersAfterReload(normalized.timerStates);
    const hydrated: CookingSessionRecord = {
      ...record,
      taskStates: normalized.stepStates,
      timerStates: { ...recoveredTimers.timers },
      currentTaskId: normalized.currentStepId,
    };
    return { hydrated, recoveredTimers };
  }, []);

  const reloadReadOnlyFromDb = useCallback(
    async (sessionId: string) => {
      try {
        const latest = await sessionsRepo.getById(sessionId);
        if (!mountedRef.current || !latest) {
          return;
        }
        const { hydrated, recoveredTimers } = hydrateNormalizedRecord(latest);
        syncSessionState(hydrated);
        syncTimerState(recoveredTimers);
        const notes = await notesRepo.listBySessionId(sessionId);
        if (mountedRef.current) {
          setSessionNotes(notes);
        }
      } catch {
        // Ignore read-only refresh error.
      }
    },
    [hydrateNormalizedRecord, notesRepo, sessionsRepo, syncSessionState, syncTimerState],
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
              const pausedTimers = pauseAllRunningTimers(timerStateRef.current, clock);
              syncTimerState(pausedTimers);
              setFinishConfirmationOpen(false);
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
    async (record: CookingSessionRecord) => {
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
        const { hydrated, recoveredTimers } = hydrateNormalizedRecord(latest);
        syncSessionState(hydrated);
        syncTimerState(recoveredTimers);
        syncOwnershipState(
          'read_only',
          'This cooking session is open in another browser tab. Controls are read-only here until you take over.',
        );
        const notes = await notesRepo.listBySessionId(hydrated.sessionId).catch(() => []);
        if (mountedRef.current) {
          setSessionNotes(notes);
          setPhase('ready');
        }
        return;
      }

      const { hydrated, recoveredTimers } = hydrateNormalizedRecord(lockResult.session);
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
    [
      clock,
      ensureLockManager,
      hydrateNormalizedRecord,
      notesRepo,
      syncOwnershipState,
      syncSessionState,
      syncTimerState,
    ],
  );

  const buildSnapshotForRecipeId = useCallback(
    async (targetRecipeId: string, requestedServings: number | null) => {
      if (isPersonalRecipeId(targetRecipeId)) {
        const personalRecipe = await personalRecipesRepo.getById(targetRecipeId);
        if (!personalRecipe) {
          return null;
        }
        const effectiveServings = requestedServings ?? personalRecipe.servings;
        const snapshot = buildPersonalRecipeSnapshot({
          recipe: personalRecipe,
          selectedServings: effectiveServings,
        });
        return { snapshot, effectiveServings };
      }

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
    [personalRecipesRepo],
  );

  // Wire lock manager cross-tab handlers, audio service, and live Stage 9 notificationSettings sync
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
        const pausedTimers = pauseAllRunningTimers(timerStateRef.current, clock);
        syncTimerState(pausedTimers);
        syncSessionState({
          ...current,
          timerStates: { ...pausedTimers.timers },
        });
        setFinishConfirmationOpen(false);
        audio.stopRepeatingAlert();
        return await flushImmediateSave();
      },
      onOwnershipLost: (lostSessionId) => {
        if (!mountedRef.current) {
          return;
        }
        const pausedTimers = pauseAllRunningTimers(timerStateRef.current, clock);
        syncTimerState(pausedTimers);
        setFinishConfirmationOpen(false);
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
   * Commits a preloaded snapshot into a new IndexedDB session after preparation finishes or is
   * skipped. Single-flight guarded so countdown + Skip can never create duplicate sessions.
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
      const initialStepStates = buildInitialInstructionStates(payload.snapshot.steps);
      const firstStepId = payload.snapshot.steps[0]?.stepId ?? null;

      let created: CookingSessionRecord;
      if (payload.pauseExistingActive) {
        const res = await sessionsRepo.pauseActiveAndStartSession(
          {
            recipeId,
            servings: payload.effectiveServings,
            recipeSnapshot: payload.snapshot,
            taskStates: initialStepStates,
            currentTaskId: firstStepId,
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
            taskStates: initialStepStates,
            currentTaskId: firstStepId,
          },
          { now: nowIso },
        );
      }

      if (!mountedRef.current) {
        return;
      }
      setPreparedPreview(null);
      await activateSessionRecord(created);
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

  // Preparation countdown interval (10s countdown; zero orphan DB session if cancelled)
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
      setFinishConfirmationOpen(false);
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

      // Case 1: Explicit `?sessionId=...` resume request — bypasses preparation screen
      if (handoff.sessionId !== null) {
        try {
          const check = await sessionsRepo.getResumableSession(handoff.sessionId, recipeId);
          if (cancelled) return;
          if (check.status === 'invalid_or_unavailable') {
            setInvalidSessionReason(check.reason);
            setPhase('invalid_session');
            return;
          }
          await activateSessionRecord(check.session);
          return;
        } catch {
          if (!cancelled) {
            setPhase('storage_unavailable');
          }
          return;
        }
      }

      // Case 2: Fresh entry — check for existing Active session (S7-D5)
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

      // Case 3: No active session — preload snapshot and show 10s preparation screen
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

  // Silent session duration counter + monotonic timer tick loop + audio & browser notification alerts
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
        const steps = current?.recipeSnapshot.steps ?? [];
        for (const expiredId of tick.newlyExpiredTimerIds) {
          const timer = tick.state.timers[expiredId];
          const timerLabel = timer ? getTimerDisplayLabel(timer, steps) : 'Cooking timer';
          setStatusAnnouncement(`Timer finished: ${timerLabel}.`);
          showTimerExpiredBrowserNotification({
            title: 'Cooking Buddy Timer Finished',
            body: `${current?.recipeSnapshot.name ?? 'Recipe'} — ${timerLabel}`,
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

  // Periodic ~5s checkpoint while active and running timers exist (D13)
  useEffect(() => {
    if (phase !== 'ready' || ownershipState !== 'owner' || session?.status !== 'Active') {
      return;
    }
    const interval = setInterval(() => {
      if (hasRunningTimers(timerStateRef.current.timers)) {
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
        if (hasRunningTimers(timerStateRef.current.timers)) {
          const paused = pauseAllRunningTimers(timerStateRef.current, clock);
          syncTimerState(paused);
          if (current) {
            syncSessionState({
              ...current,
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
        syncTimerState(paused);
        syncSessionState({
          ...current,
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
    await activateSessionRecord(existingActiveSession);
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

    const { hydrated, recoveredTimers } = hydrateNormalizedRecord(result.session);
    syncSessionState(hydrated);
    syncTimerState(recoveredTimers);
    syncOwnershipState('owner', null);
    setSaveState('saved');
    setSaveErrorMessage(null);
    const notes = await notesRepo.listBySessionId(hydrated.sessionId).catch(() => []);
    if (mountedRef.current) {
      setSessionNotes(notes);
    }
    setStatusAnnouncement('You now have control of this cooking session.');
    return result;
  }, [
    ensureLockManager,
    hydrateNormalizedRecord,
    notesRepo,
    syncOwnershipState,
    syncSessionState,
    syncTimerState,
  ]);

  // Pure non-mutating instruction navigation (never alters completion status or running timers)
  const focusStep = useCallback(
    (stepId: string) => {
      const current = sessionRef.current;
      if (!current) return;
      if (!current.recipeSnapshot.steps.some((s) => s.stepId === stepId)) return;
      if (current.currentTaskId === stepId) return;

      syncSessionState({ ...current, currentTaskId: stepId });
      if (ownershipStateRef.current === 'owner') {
        enqueueAutosave();
      }
    },
    [enqueueAutosave, syncSessionState],
  );

  const goToPreviousStep = useCallback(() => {
    const current = sessionRef.current;
    if (!current) return;
    const prevId = getPreviousStepId(current.recipeSnapshot.steps, current.currentTaskId);
    if (prevId) {
      focusStep(prevId);
    }
  }, [focusStep]);

  const goToNextStep = useCallback(() => {
    const current = sessionRef.current;
    if (!current) return;
    const nextId = getNextStepId(current.recipeSnapshot.steps, current.currentTaskId);
    if (nextId) {
      focusStep(nextId);
    }
  }, [focusStep]);

  // Instruction completion, skipping, and undo (cancels ONLY this step's running timers when explicitly confirmed)
  const finishStepById = useCallback(
    (stepId: string, options?: FinishStepOptions) => {
      const current = sessionRef.current;
      if (!current || ownershipStateRef.current !== 'owner' || current.status !== 'Active') {
        return;
      }
      if (current.taskStates[stepId]?.status === 'Completed') {
        return;
      }
      const steps = current.recipeSnapshot.steps;
      const nextStepStates = finishInstruction(
        steps,
        current.taskStates,
        stepId,
        clock.wallNowIso(),
      );
      const nextProgress = computeInstructionProgress(steps, nextStepStates);
      const shouldAdvanceFocus = options?.advanceFocus !== false;
      const nextPending = shouldAdvanceFocus
        ? getNextPendingStepId(steps, nextStepStates, stepId)
        : null;

      let nextTimerStates = current.timerStates;
      let cancelledRunningTimer = false;
      if (options?.cancelStepRunningTimers) {
        const prevTimers = timerStateRef.current;
        const updatedTimers = cancelRunningTimersForStep(prevTimers, stepId);
        if (updatedTimers !== prevTimers) {
          cancelledRunningTimer = true;
          syncTimerState(updatedTimers);
          nextTimerStates = { ...updatedTimers.timers };
        }
      }

      syncSessionState({
        ...current,
        taskStates: nextStepStates,
        timerStates: nextTimerStates,
        currentTaskId: shouldAdvanceFocus ? (nextPending ?? stepId) : stepId,
      });

      if (nextProgress.canFinishCooking && options?.openFinishConfirmationIfReady !== false) {
        setFinishConfirmationOpen(true);
        setStatusAnnouncement(
          'All instructions are done. Confirm if you are ready to finish cooking.',
        );
      } else if (cancelledRunningTimer) {
        setStatusAnnouncement('Instruction marked completed and its running timer was cancelled.');
      } else {
        setStatusAnnouncement('Instruction marked completed.');
      }
      enqueueAutosave();
    },
    [clock, enqueueAutosave, syncSessionState, syncTimerState],
  );

  const skipStepById = useCallback(
    (stepId: string) => {
      const current = sessionRef.current;
      if (!current || ownershipStateRef.current !== 'owner' || current.status !== 'Active') {
        return;
      }
      const steps = current.recipeSnapshot.steps;
      const nextStepStates = skipInstruction(steps, current.taskStates, stepId, clock.wallNowIso());
      const nextProgress = computeInstructionProgress(steps, nextStepStates);
      const nextPending = getNextPendingStepId(steps, nextStepStates, stepId);

      syncSessionState({
        ...current,
        taskStates: nextStepStates,
        currentTaskId: nextPending ?? stepId,
      });

      if (nextProgress.canFinishCooking) {
        setFinishConfirmationOpen(true);
        setStatusAnnouncement(
          'All instructions have been addressed. Confirm if you are ready to finish cooking.',
        );
      } else if (nextProgress.allSkipped) {
        setFinishConfirmationOpen(false);
        setStatusAnnouncement(
          'All instructions are skipped. Complete at least one step to finish cooking.',
        );
      } else {
        setStatusAnnouncement('Instruction skipped.');
      }
      enqueueAutosave();
    },
    [clock, enqueueAutosave, syncSessionState],
  );

  const undoStepById = useCallback(
    (stepId: string) => {
      const current = sessionRef.current;
      if (!current || ownershipStateRef.current !== 'owner' || current.status !== 'Active') {
        return;
      }
      const steps = current.recipeSnapshot.steps;
      const prevStatus = current.taskStates[stepId]?.status;
      if (prevStatus !== 'Completed' && prevStatus !== 'Skipped') {
        return;
      }
      const nextStepStates = undoInstruction(steps, current.taskStates, stepId);
      const nextProgress = computeInstructionProgress(steps, nextStepStates);

      if (!nextProgress.canFinishCooking) {
        setFinishConfirmationOpen(false);
      }
      syncSessionState({
        ...current,
        taskStates: nextStepStates,
        currentTaskId: stepId,
      });
      setStatusAnnouncement(
        prevStatus === 'Completed' ? 'Instruction completion undone.' : 'Instruction skip undone.',
      );
      enqueueAutosave();
    },
    [enqueueAutosave, syncSessionState],
  );

  // Manual instruction-linked timer operations (independent of navigation & step completion)
  const createAndStartStepTimer = useCallback(
    (stepId: string, durationSeconds: number, label?: string) => {
      const current = sessionRef.current;
      if (!current || ownershipStateRef.current !== 'owner' || current.status !== 'Active') {
        return;
      }
      void ensureAudioService().unlock();
      const validStepIds = new Set(current.recipeSnapshot.steps.map((s) => s.stepId));
      const { state: nextTimerState, timer } = createStepTimer(
        timerStateRef.current,
        { taskId: stepId, durationSeconds, label, autoStart: true },
        validStepIds,
        clock,
      );
      syncTimerState(nextTimerState);
      syncSessionState({
        ...current,
        timerStates: { ...nextTimerState.timers },
      });
      const displayName = getTimerDisplayLabel(timer, current.recipeSnapshot.steps);
      setStatusAnnouncement(`Started ${displayName}.`);
      enqueueAutosave();
    },
    [clock, enqueueAutosave, ensureAudioService, syncSessionState, syncTimerState],
  );

  const pauseStepTimer = useCallback(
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

  const resumeStepTimer = useCallback(
    (timerId: string) => {
      const current = sessionRef.current;
      if (!current || ownershipStateRef.current !== 'owner' || current.status !== 'Active') {
        return;
      }
      void ensureAudioService().unlock();
      const nextTimerState = resumeTimer(timerStateRef.current, timerId, clock);
      syncTimerState(nextTimerState);
      syncSessionState({ ...current, timerStates: { ...nextTimerState.timers } });
      enqueueAutosave();
    },
    [clock, enqueueAutosave, ensureAudioService, syncSessionState, syncTimerState],
  );

  const cancelStepTimer = useCallback(
    (timerId: string) => {
      const current = sessionRef.current;
      if (!current || ownershipStateRef.current !== 'owner') return;
      const nextTimerState = cancelTimer(timerStateRef.current, timerId);
      syncTimerState(nextTimerState);
      syncSessionState({ ...current, timerStates: { ...nextTimerState.timers } });
      setStatusAnnouncement('Timer cancelled.');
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
      setStatusAnnouncement(
        `Timer snoozed for ${Math.max(1, Math.round(snoozeSecs / 60))} minute.`,
      );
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
      setStatusAnnouncement('Timer alert acknowledged.');
      enqueueAutosave();
    },
    [clock, enqueueAutosave, syncSessionState, syncTimerState],
  );

  const openFinishConfirmation = useCallback(() => {
    const current = sessionRef.current;
    if (!current || ownershipStateRef.current !== 'owner' || current.status !== 'Active') {
      return;
    }
    const currentProgress = computeInstructionProgress(
      current.recipeSnapshot.steps,
      current.taskStates,
    );
    if (!currentProgress.canFinishCooking) {
      return;
    }
    setFinishConfirmationOpen(true);
  }, []);

  const dismissFinishConfirmation = useCallback(() => {
    if (completingRef.current) {
      return;
    }
    setFinishConfirmationOpen(false);
  }, []);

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
    syncTimerState(pausedTimers);
    syncSessionState({
      ...current,
      status: 'Paused',
      pausedAt: clock.wallNowIso(),
      timerStates: { ...pausedTimers.timers },
    });
    setFinishConfirmationOpen(false);
    audioServiceRef.current?.stopRepeatingAlert();
    setStatusAnnouncement('Cooking session paused.');
    await flushImmediateSave();
  }, [clock, flushImmediateSave, syncSessionState, syncTimerState]);

  const resumeSession = useCallback(async () => {
    const current = sessionRef.current;
    if (!current || ownershipStateRef.current !== 'owner' || current.status !== 'Paused') {
      return;
    }
    // D13: Countdown timers stay paused until user explicitly resumes them
    syncSessionState({
      ...current,
      status: 'Active',
      pausedAt: null,
    });
    activeTickLastMonoRef.current = clock.monotonicNowMs();
    setStatusAnnouncement('Cooking session resumed.');
    await flushImmediateSave();
  }, [clock, flushImmediateSave, syncSessionState]);

  const exitCooking = useCallback(async (): Promise<string> => {
    const current = sessionRef.current;
    if (current && ownershipStateRef.current === 'owner' && current.status !== 'Completed') {
      const pausedTimers = pauseAllRunningTimers(timerStateRef.current, clock);
      syncTimerState(pausedTimers);
      syncSessionState({
        ...current,
        status: 'Paused',
        pausedAt: clock.wallNowIso(),
        timerStates: { ...pausedTimers.timers },
      });
      setFinishConfirmationOpen(false);
      audioServiceRef.current?.stopRepeatingAlert();
      await flushImmediateSave();
      await lockManagerRef.current?.release();
    }
    return resolveRecipeDetailPath(recipeId, { servings: current?.servings });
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
      syncTimerState(pausedTimers);
      setFinishConfirmationOpen(false);
      audioServiceRef.current?.stopRepeatingAlert();
      pendingSaveRef.current = false;
      clearRetryTimer();
      if (saveInFlightPromiseRef.current) {
        await saveInFlightPromiseRef.current;
      }
      const latest = sessionRef.current ?? current;
      const attemptSoftDelete = async (revision: number) => {
        await sessionsRepo.softDeleteSession(latest.sessionId, revision, {
          now: clock.wallNowIso(),
        });
      };
      try {
        const persisted = await sessionsRepo.getById(latest.sessionId);
        if (persisted && persisted.status !== 'Completed') {
          try {
            await attemptSoftDelete(persisted.revision);
          } catch (err) {
            if (err instanceof RevisionConflictError) {
              const refreshed = await sessionsRepo.getById(latest.sessionId);
              if (refreshed && refreshed.status !== 'Completed') {
                await attemptSoftDelete(refreshed.revision);
              }
            } else {
              throw err;
            }
          }
        }
      } catch {
        // Even if already removed, release lock cleanly and exit.
      }
      await lockManagerRef.current?.release();
      syncSessionState(null);
    }
    return resolveRecipeDetailPath(recipeId, { servings: servingsForReturn });
  }, [clearRetryTimer, clock, recipeId, sessionsRepo, syncSessionState, syncTimerState]);

  const retrySave = useCallback(async () => {
    clearRetryTimer();
    retryAttemptRef.current = 0;
    await flushImmediateSave();
  }, [clearRetryTimer, flushImmediateSave]);

  /**
   * Exactly-once idempotent session finalization triggered strictly by explicit user confirmation.
   * Requires `canFinishCooking` unless `allowIncompleteSteps` is explicitly set via the unfinished-steps
   * final confirmation dialog (in which case at least one completed instruction is still required).
   */
  const completeCookingSession = useCallback(
    async (params: CompleteCookingSessionParams = {}): Promise<boolean> => {
      if (completingRef.current) {
        return false;
      }
      const current = sessionRef.current;
      const expectedOwner = lockManagerRef.current?.getExpectedOwner() ?? null;
      if (
        !current ||
        current.status === 'Completed' ||
        !expectedOwner ||
        ownershipStateRef.current !== 'owner'
      ) {
        return false;
      }

      const preCheckTaskStates = params.completeStepId
        ? finishInstruction(
            current.recipeSnapshot.steps,
            current.taskStates,
            params.completeStepId,
            clock.wallNowIso(),
          )
        : current.taskStates;
      const preCheckProgress = computeInstructionProgress(
        current.recipeSnapshot.steps,
        preCheckTaskStates,
      );
      const isEligible = params.allowIncompleteSteps
        ? preCheckProgress.completedCount >= 1
        : preCheckProgress.canFinishCooking;
      if (!isEligible) {
        return false;
      }

      completingRef.current = true;
      setIsCompleting(true);

      try {
        // Flush any queued autosave first so expectedRevision is exact
        if (saveInFlightRef.current || pendingSaveRef.current) {
          await drainSaveQueue();
        }
        const latestBeforeComplete = sessionRef.current;
        if (
          !latestBeforeComplete ||
          latestBeforeComplete.status === 'Completed' ||
          ownershipStateRef.current !== 'owner'
        ) {
          return false;
        }

        const completionNow = clock.wallNowIso();
        const finalTaskStates = params.completeStepId
          ? finishInstruction(
              latestBeforeComplete.recipeSnapshot.steps,
              latestBeforeComplete.taskStates,
              params.completeStepId,
              completionNow,
            )
          : latestBeforeComplete.taskStates;
        const finalProgress = computeInstructionProgress(
          latestBeforeComplete.recipeSnapshot.steps,
          finalTaskStates,
        );
        if (
          params.allowIncompleteSteps
            ? finalProgress.completedCount < 1
            : !finalProgress.canFinishCooking
        ) {
          return false;
        }

        // Stop/dismiss any remaining active/paused/expired timers cleanly upon confirmed finalization
        const resolvedTimers = resolveAllTimersOnSessionFinish(timerStateRef.current, clock);
        audioServiceRef.current?.stopRepeatingAlert();

        const trimmedNote = (params.finalNote ?? '').trim();
        if (trimmedNote.length > 0) {
          await notesRepo.createNote(
            { sessionId: latestBeforeComplete.sessionId, content: trimmedNote },
            { now: completionNow, expectedOwner },
          );
        }

        const result = await sessionsRepo.completeSession(
          latestBeforeComplete.sessionId,
          latestBeforeComplete.revision,
          {
            activeDurationSeconds: latestBeforeComplete.activeDurationSeconds,
            taskStates: finalTaskStates,
            timerStates: { ...resolvedTimers.timers },
            personalRating: params.personalRating ?? null,
          },
          { now: completionNow, expectedOwner },
        );

        syncTimerState(resolvedTimers);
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
        setFinishConfirmationOpen(false);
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
          setFinishConfirmationOpen(false);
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

  /**
   * Post-completion enrichment: updates the finalized cookingHistory entry's optional 1-5 rating
   * and/or attaches a session note to that historyId without ever creating a duplicate history row.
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

  const progress = useMemo<InstructionProgressSummary>(() => {
    if (!session) {
      return EMPTY_PROGRESS;
    }
    return computeInstructionProgress(session.recipeSnapshot.steps, session.taskStates);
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
    ownershipState,
    ownershipNotice,
    isOwner: ownershipState === 'owner',
    saveState,
    saveErrorMessage,
    timerEngineState,
    expiredTimers,
    progress,
    currentStepId: session?.currentTaskId ?? null,
    finishConfirmationOpen,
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
    focusStep,
    goToPreviousStep,
    goToNextStep,
    finishStepById,
    skipStepById,
    undoStepById,
    createAndStartStepTimer,
    pauseStepTimer,
    resumeStepTimer,
    cancelStepTimer,
    snoozeExpiredTimer,
    dismissExpiredTimer,
    openFinishConfirmation,
    dismissFinishConfirmation,
    adjustServings,
    pauseSession,
    resumeSession,
    exitCooking,
    exitWithoutSaving,
    retrySave,
    completeCookingSession,
    enrichCompletedHistory,
    addSessionNote,
    updateSessionNote,
    deleteSessionNote,
    refreshSessionNotes,
    unlockAudio,
    optInBrowserNotifications,
  };
}
