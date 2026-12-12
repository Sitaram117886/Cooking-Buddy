import { useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { useDatabaseContext } from '@/app/providers/databaseContext';
import { LoadingFallback } from '@/components/common';
import { Button, ConfirmDialog, Container, Dialog } from '@/components/ui';
import { buildRecipeDetailsPath } from '@/constants/routes';
import { useCookingSession } from '@/hooks/useCookingSession';
import { useScreenWakeLock } from '@/hooks/useScreenWakeLock';
import {
  canUndoTask,
  formatTimerDuration,
  getBlockingDependencyIds,
  getNextAvailableTaskId,
  getPreviousTaskId,
  getRemainingTimersForTask,
  getTaskDisplayTitle,
  getTaskSteps,
  hasExpiredTimerForTask,
  sortTasksDeterministically,
} from '@/services/cooking';
import { showWarningToast } from '@/utils/toast';
import {
  ActiveSessionConflictDialog,
  ActiveTaskWorkspace,
  CookingIngredientsPanel,
  CookingStudioHeader,
  CrossTabLockBanner,
  ParallelTasksPanel,
  PreparationScreen,
  RecipeStepsDrawer,
  SessionCompletedView,
  SessionNotesDrawer,
  SessionRecoveryErrorState,
  SkipTaskDialog,
  TimerAlertStack,
} from './components';

export function CookingStudioPage() {
  const { recipeId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { preferences, allergies } = useDatabaseContext();

  const studio = useCookingSession(recipeId, searchParams);

  const wakeLock = useScreenWakeLock(
    studio.phase === 'ready' && studio.isOwner && studio.session?.status === 'Active',
  );

  const [ingredientsOpen, setIngredientsOpen] = useState(false);
  const [stepsOpen, setStepsOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [skipTargetTaskId, setSkipTargetTaskId] = useState<string | null>(null);
  const [earlyCompleteTaskId, setEarlyCompleteTaskId] = useState<string | null>(null);
  const [exitDialogOpen, setExitDialogOpen] = useState(false);
  const [isExitingWithoutSaving, setIsExitingWithoutSaving] = useState(false);

  const orderedTasks = useMemo(
    () => (studio.session ? sortTasksDeterministically(studio.session.recipeSnapshot.tasks) : []),
    [studio.session],
  );

  const activeTask = useMemo(() => {
    if (!studio.session || orderedTasks.length === 0) return null;
    return orderedTasks.find((t) => t.taskId === studio.currentTaskId) ?? orderedTasks[0] ?? null;
  }, [orderedTasks, studio.currentTaskId, studio.session]);

  const activeTaskSteps = useMemo(() => {
    if (!studio.session || !activeTask) return [];
    return getTaskSteps(studio.session.recipeSnapshot, activeTask.taskId);
  }, [activeTask, studio.session]);

  const activeTaskState = useMemo(() => {
    if (!studio.session || !activeTask) return null;
    return (
      studio.session.taskStates[activeTask.taskId] ?? {
        taskId: activeTask.taskId,
        status: 'Waiting' as const,
        completedAt: null,
        skippedAt: null,
      }
    );
  }, [activeTask, studio.session]);

  const activeStepId = useMemo(() => {
    if (!activeTask || activeTaskSteps.length === 0) return activeTask?.stepId ?? null;
    const idx = Math.min(
      Math.max(0, activeTaskState?.currentInstructionIndex ?? 0),
      activeTaskSteps.length - 1,
    );
    return activeTaskSteps[idx]?.stepId ?? activeTask.stepId;
  }, [activeTask, activeTaskState?.currentInstructionIndex, activeTaskSteps]);

  const activeTaskTimers = useMemo(() => {
    if (!activeTask) return [];
    return Object.values(studio.timerEngineState.timers).filter(
      (t) => t.taskId === activeTask.taskId,
    );
  }, [activeTask, studio.timerEngineState.timers]);

  const activeTaskHasExpiredTimer = useMemo(() => {
    if (!activeTask) return false;
    return hasExpiredTimerForTask(studio.timerEngineState.timers, activeTask.taskId);
  }, [activeTask, studio.timerEngineState.timers]);

  /**
   * S7-UX-D3 (Option A): Show the 2:1 parallel right panel ONLY when non-focused parallel /
   * workable or finished multi-task items exist. When none exist (including all single-task
   * recipes), the main task expands cleanly across the available workspace.
   */
  const hasParallelPanelContent = useMemo(() => {
    if (!studio.session || orderedTasks.length <= 1 || !activeTask) {
      return false;
    }
    return orderedTasks.some((t) => {
      if (t.taskId === activeTask.taskId) return false;
      const st = studio.session!.taskStates[t.taskId]?.status;
      return (
        st === 'Active' ||
        st === 'Ready' ||
        st === 'Completed' ||
        st === 'Skipped' ||
        hasExpiredTimerForTask(studio.timerEngineState.timers, t.taskId)
      );
    });
  }, [activeTask, orderedTasks, studio.session, studio.timerEngineState.timers]);

  const activeClocksCount = useMemo(() => {
    if (!studio.session) return 0;
    const runningStopwatches = Object.values(studio.session.taskStates).filter(
      (s) => s.status === 'Active' && Boolean(s.stopwatchRunning),
    ).length;
    const runningTimers = Object.values(studio.timerEngineState.timers).filter(
      (t) => t.status === 'Running',
    ).length;
    return runningStopwatches + runningTimers;
  }, [studio.session, studio.timerEngineState.timers]);

  const blockingDepLabels = useMemo(() => {
    if (!studio.session || !activeTask) return [];
    const ids = getBlockingDependencyIds(
      studio.session.recipeSnapshot.tasks,
      studio.session.taskStates,
      activeTask.taskId,
    );
    return ids.map((id) => {
      const match = orderedTasks.find((t) => t.taskId === id);
      return match ? getTaskDisplayTitle(match) : id;
    });
  }, [activeTask, orderedTasks, studio.session]);

  const undoEligibility = useMemo(() => {
    if (!studio.session || !activeTask) {
      return { allowed: false, blockingTaskIds: [], reason: null };
    }
    return canUndoTask(
      studio.session.recipeSnapshot.tasks,
      studio.session.taskStates,
      studio.timerEngineState.timers,
      activeTask.taskId,
    );
  }, [activeTask, studio.session, studio.timerEngineState.timers]);

  if (studio.phase === 'loading') {
    return (
      <Container className="py-6" aria-busy="true" aria-label="Loading Cooking Studio">
        <LoadingFallback />
      </Container>
    );
  }

  if (studio.phase === 'preparing' && studio.preparedPreview) {
    return (
      <PreparationScreen
        preview={studio.preparedPreview}
        countdownSeconds={studio.prepCountdownSeconds}
        onSkipAndStart={() => void studio.skipPreparation()}
        onCancelBackToRecipe={() =>
          navigate(buildRecipeDetailsPath(recipeId, { servings: studio.preparedPreview?.servings }))
        }
      />
    );
  }

  if (studio.phase === 'active_conflict' && studio.existingActiveSession) {
    return (
      <ActiveSessionConflictDialog
        existingSession={studio.existingActiveSession}
        onResumeExisting={() => void studio.resumeExistingActiveSession()}
        onPauseAndStartNew={() => void studio.pauseExistingAndStartNewSession()}
        onBackToRecipe={() => navigate(buildRecipeDetailsPath(recipeId))}
      />
    );
  }

  if (
    studio.phase === 'invalid_session' ||
    studio.phase === 'recipe_unavailable' ||
    studio.phase === 'corrupted_snapshot' ||
    studio.phase === 'storage_unavailable'
  ) {
    return (
      <SessionRecoveryErrorState
        variant={studio.phase}
        recipeId={recipeId}
        details={studio.corruptedIssues}
        onStartFresh={() => void studio.startFreshSessionFromInvalid()}
        onDiscardAndStartFresh={() => void studio.discardCorruptedSessionAndStartFresh()}
      />
    );
  }

  if (studio.phase === 'completed' && studio.completedResult) {
    return (
      <SessionCompletedView
        session={studio.completedResult.session}
        history={studio.completedResult.history}
        onEnrichHistory={studio.enrichCompletedHistory}
        onUndoFinalTask={studio.undoFinalTaskCompletion}
      />
    );
  }

  if (!studio.session || !activeTask || !activeTaskState) {
    return <SessionRecoveryErrorState variant="storage_unavailable" recipeId={recipeId} />;
  }

  const session = studio.session;
  const skipTargetTask = skipTargetTaskId
    ? (orderedTasks.find((t) => t.taskId === skipTargetTaskId) ?? null)
    : null;

  const earlyCompleteTargetTask = earlyCompleteTaskId
    ? (orderedTasks.find((t) => t.taskId === earlyCompleteTaskId) ?? null)
    : null;
  const earlyCompleteRemainingTimers = earlyCompleteTaskId
    ? getRemainingTimersForTask(studio.timerEngineState.timers, earlyCompleteTaskId)
    : [];
  const earlyCompleteMaxRemainingSec = earlyCompleteRemainingTimers.reduce(
    (max, t) => Math.max(max, t.remainingSeconds),
    0,
  );

  const canGoPreviousTask = getPreviousTaskId(orderedTasks, activeTask.taskId) !== null;
  const canGoNextAvailableTask =
    getNextAvailableTaskId(orderedTasks, session.taskStates, activeTask.taskId) !== null;

  const singleTaskInstructionProgress =
    orderedTasks.length === 1 && activeTaskSteps.length > 1
      ? {
          current: Math.min(
            activeTaskSteps.length,
            Math.max(1, (activeTaskState.currentInstructionIndex ?? 0) + 1),
          ),
          total: activeTaskSteps.length,
        }
      : null;

  /**
   * Stage 7 UX Spec §5.5:
   * - If the task still has a Running or Paused countdown timer with remaining time, show an
   *   explicit Early Completion Confirmation dialog.
   * - If the timer has already expired (or no timer exists), complete immediately without warning.
   */
  const handleRequestCompleteTask = (taskId: string) => {
    const remaining = getRemainingTimersForTask(studio.timerEngineState.timers, taskId);
    if (remaining.length > 0) {
      setEarlyCompleteTaskId(taskId);
      return;
    }
    studio.completeTaskById(taskId);
  };

  const handleConfirmEarlyComplete = () => {
    if (earlyCompleteTaskId) {
      studio.completeTaskById(earlyCompleteTaskId);
    }
    setEarlyCompleteTaskId(null);
  };

  const handleConfirmExitAndSave = async () => {
    setExitDialogOpen(false);
    const dest = await studio.exitCooking();
    navigate(dest);
  };

  const handleConfirmExitWithoutSaving = async () => {
    setIsExitingWithoutSaving(true);
    try {
      const dest = await studio.exitWithoutSaving();
      setExitDialogOpen(false);
      navigate(dest);
    } finally {
      setIsExitingWithoutSaving(false);
    }
  };

  const handleExitRequest = () => {
    if (!studio.isOwner || session.status === 'Completed') {
      void handleConfirmExitAndSave();
      return;
    }
    setExitDialogOpen(true);
  };

  const handleUndo = (taskId: string) => {
    const res = studio.undoTaskById(taskId);
    if (!res.ok) {
      showWarningToast(res.reason);
    }
  };

  return (
    <Container className="space-y-4 py-4 sm:py-6">
      {/* Screen-reader assertive/polite status announcements */}
      <div className="sr-only" aria-live="assertive" aria-atomic="true">
        {studio.statusAnnouncement}
      </div>

      {/* D12 / S7-D5 Cross-Tab Ownership Banner */}
      <CrossTabLockBanner
        ownershipState={studio.ownershipState}
        notice={studio.ownershipNotice}
        onTakeOver={() => void studio.takeOverOwnership()}
      />

      {/* D10 / S7-D3 Simultaneous Expired Timer Alert Stack (separate from Sonner AppToaster) */}
      <TimerAlertStack
        expiredTimers={studio.expiredTimers}
        tasks={orderedTasks}
        snoozeDurationSeconds={studio.notificationSettings?.snoozeDurationSeconds ?? 60}
        isOwner={studio.isOwner}
        audioStatus={studio.audioStatus}
        browserNotificationPermission={studio.browserNotificationPermission}
        onDismissTimer={studio.dismissExpiredTimer}
        onSnoozeTimer={studio.snoozeExpiredTimer}
        onViewTask={studio.focusTask}
        onUnlockAudio={() => void studio.unlockAudio()}
        onOptInBrowserNotifications={() => void studio.optInBrowserNotifications()}
      />

      {/* Studio Header, Golden Chef-Hat Progress & Preserved Ingredients/Instructions/Notes Drawers */}
      <CookingStudioHeader
        recipeName={session.recipeSnapshot.name}
        originalRecipeName={session.recipeSnapshot.originalRecipeName}
        status={session.status}
        servings={session.servings}
        progress={studio.progress}
        activeClocksCount={activeClocksCount}
        singleTaskInstructionProgress={singleTaskInstructionProgress}
        isOwner={studio.isOwner}
        saveState={studio.saveState}
        saveErrorMessage={studio.saveErrorMessage}
        wakeLockActive={wakeLock.isActive}
        sessionNotesCount={studio.sessionNotes.length}
        onPauseSession={() => void studio.pauseSession()}
        onResumeSession={() => void studio.resumeSession()}
        onExitCooking={handleExitRequest}
        onRetrySave={() => void studio.retrySave()}
        onOpenIngredients={() => setIngredientsOpen(true)}
        onOpenSteps={() => setStepsOpen(true)}
        onOpenNotes={() => setNotesOpen(true)}
      />

      {/* Dynamic Responsive Workspace (S7-UX-D3 Option A: full-width when no parallel work; 2:1 on desktop when parallel work exists) */}
      <div
        data-testid="cooking-workspace-grid"
        data-layout-mode={hasParallelPanelContent ? 'split-2-1' : 'single-expanded'}
        className={
          hasParallelPanelContent
            ? 'grid grid-cols-1 gap-5 transition-all duration-300 motion-reduce:transition-none lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)] lg:items-start'
            : 'mx-auto w-full max-w-4xl transition-all duration-300 motion-reduce:transition-none'
        }
      >
        <ActiveTaskWorkspace
          task={activeTask}
          taskSteps={activeTaskSteps}
          taskState={activeTaskState}
          totalTasks={orderedTasks.length}
          blockingDependencyLabels={blockingDepLabels}
          linkedTimers={activeTaskTimers}
          hasExpiredTimer={activeTaskHasExpiredTimer}
          tips={session.recipeSnapshot.tips}
          warnings={session.recipeSnapshot.warnings}
          isSessionActive={session.status === 'Active'}
          isOwner={studio.isOwner}
          canGoPreviousTask={canGoPreviousTask}
          canGoNextAvailableTask={canGoNextAvailableTask}
          undoBlockedReason={
            activeTaskState.status === 'Completed' || activeTaskState.status === 'Skipped'
              ? undoEligibility.reason
              : null
          }
          onStartTask={studio.startTaskById}
          onPauseStopwatch={studio.pauseTaskStopwatchById}
          onResumeStopwatch={studio.resumeTaskStopwatchById}
          onPrevInstruction={studio.goToPrevInstruction}
          onNextInstruction={studio.goToNextInstruction}
          onCompleteTask={handleRequestCompleteTask}
          onRequestSkipTask={(taskId) => setSkipTargetTaskId(taskId)}
          onUndoTask={handleUndo}
          onPreviousTask={studio.goToPreviousTask}
          onNextAvailableTask={studio.goToNextAvailableTask}
          onCreateAndStartTimer={studio.createAndStartTaskTimer}
          onStartTimer={studio.startTaskTimer}
          onPauseTimer={studio.pauseTaskTimer}
          onResumeTimer={studio.resumeTaskTimer}
          onResetTimer={studio.resetTaskTimer}
          onCancelTimer={studio.cancelTaskTimer}
        />

        {hasParallelPanelContent && (
          <ParallelTasksPanel
            snapshot={session.recipeSnapshot}
            tasks={orderedTasks}
            taskStates={session.taskStates}
            timerStates={studio.timerEngineState.timers}
            currentTaskId={activeTask.taskId}
            isOwner={studio.isOwner}
            isSessionActive={session.status === 'Active'}
            onSelectTask={studio.focusTask}
            onPauseTimer={studio.pauseTaskTimer}
            onResumeTimer={studio.resumeTaskTimer}
            onPauseStopwatch={studio.pauseTaskStopwatchById}
            onResumeStopwatch={studio.resumeTaskStopwatchById}
          />
        )}
      </div>

      {/* Preserved On-Demand Drawers (never interrupt active stopwatches or timers) */}
      <CookingIngredientsPanel
        isOpen={ingredientsOpen}
        onClose={() => setIngredientsOpen(false)}
        snapshot={session.recipeSnapshot}
        servings={session.servings}
        isOwner={studio.isOwner}
        measurementSystem={preferences?.measurementSystem ?? 'metric'}
        activeUserAllergies={allergies}
        dislikedIngredients={preferences?.dislikedIngredients ?? []}
        onChangeServings={studio.adjustServings}
      />

      <RecipeStepsDrawer
        isOpen={stepsOpen}
        onClose={() => setStepsOpen(false)}
        snapshot={session.recipeSnapshot}
        activeStepId={activeStepId}
      />

      <SessionNotesDrawer
        isOpen={notesOpen}
        onClose={() => setNotesOpen(false)}
        notes={studio.sessionNotes}
        isOwner={studio.isOwner}
        onAddNote={studio.addSessionNote}
        onUpdateNote={studio.updateSessionNote}
        onDeleteNote={studio.deleteSessionNote}
        onRefreshNotes={studio.refreshSessionNotes}
      />

      {/* Early Completion Confirmation Dialog (Stage 7 UX Spec §5.5) */}
      <ConfirmDialog
        isOpen={earlyCompleteTaskId !== null}
        onClose={() => setEarlyCompleteTaskId(null)}
        onConfirm={handleConfirmEarlyComplete}
        tone="caution"
        title="Complete task early?"
        description={
          earlyCompleteTargetTask
            ? `"${getTaskDisplayTitle(earlyCompleteTargetTask)}" still has ${formatTimerDuration(earlyCompleteMaxRemainingSec)} remaining on its timer. Completing it early will stop and discard the remaining countdown.`
            : 'This task still has remaining time on its timer. Completing it early will stop and discard the remaining countdown.'
        }
        cancelLabel="Keep Cooking"
        confirmLabel="Complete Task Early"
      />

      {/* Exact Blueprint §8.2 Skip Confirmation Dialog */}
      <SkipTaskDialog
        isOpen={skipTargetTaskId !== null}
        taskOrder={skipTargetTask?.order ?? null}
        onClose={() => setSkipTargetTaskId(null)}
        onConfirmSkip={() => {
          if (skipTargetTaskId) {
            studio.skipTaskById(skipTargetTaskId);
          }
          setSkipTargetTaskId(null);
        }}
      />

      {/* Blueprint §8.4 + S7-UX-D2 (Option A) Exit Cooking Dialog */}
      <Dialog
        isOpen={exitDialogOpen}
        onClose={() => {
          if (!isExitingWithoutSaving) setExitDialogOpen(false);
        }}
        title="Exit Cooking Studio?"
        description="Save your session to resume later, stay here to keep cooking, or exit without saving this unfinished session."
        size="md"
        closeOnBackdropClick={!isExitingWithoutSaving}
        closeOnEscape={!isExitingWithoutSaving}
        showCloseButton={!isExitingWithoutSaving}
        footer={
          <>
            <Button
              type="button"
              variant="destructive"
              size="md"
              isLoading={isExitingWithoutSaving}
              onClick={() => void handleConfirmExitWithoutSaving()}
            >
              Exit Without Saving
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={isExitingWithoutSaving}
              onClick={() => setExitDialogOpen(false)}
            >
              Continue Cooking
            </Button>
            <Button
              type="button"
              variant="primary"
              size="md"
              disabled={isExitingWithoutSaving}
              onClick={() => void handleConfirmExitAndSave()}
            >
              Exit &amp; Save
            </Button>
          </>
        }
      >
        <div className="space-y-2 text-sm text-[var(--color-text-secondary)]">
          <p>
            Choose <strong>Exit &amp; Save</strong> to pause timers and resume right where you left
            off.
          </p>
          <p className="text-xs text-[var(--color-text-muted)]">
            Choosing <strong>Exit Without Saving</strong> removes this unfinished session and its
            notes without creating a Cooking History entry (recoverable for 30 days in Settings →
            Data Management → Recently Deleted).
          </p>
        </div>
      </Dialog>
    </Container>
  );
}

export default CookingStudioPage;
