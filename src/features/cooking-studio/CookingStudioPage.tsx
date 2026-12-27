import { useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { useDatabaseContext } from '@/app/providers/databaseContext';
import { LoadingFallback } from '@/components/common';
import { Button, ConfirmDialog, Container, Dialog } from '@/components/ui';
import { resolveRecipeDetailPath } from '@/constants/routes';
import { useCookingSession } from '@/hooks/useCookingSession';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useScreenWakeLock } from '@/hooks/useScreenWakeLock';
import {
  getIncompleteOtherSteps,
  getNextStepId,
  getPreviousStepId,
  getRunningTimersForStep,
  getTimerDisplayLabel,
  getVisibleTimersSorted,
  hasExpiredTimerForTask,
  isFinalStep,
  sortStepsDeterministically,
} from '@/services/cooking';
import {
  ActiveSessionConflictDialog,
  ActiveTimersPanel,
  CookingIngredientsPanel,
  CookingStudioHeader,
  CrossTabLockBanner,
  FloatingMobileTimerIndicator,
  InstructionLadder,
  InstructionWorkspace,
  PreparationScreen,
  RecipeStepsDrawer,
  RunningTimerFinishStepDialog,
  SessionCompletedView,
  SessionNotesDrawer,
  SessionRecoveryErrorState,
  SkipTaskDialog,
  TimerAlertStack,
  TimerStepCompletionDialog,
  UnfinishedStepsFinishDialog,
} from './components';

export function CookingStudioPage() {
  const { recipeId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { preferences, allergies } = useDatabaseContext();

  const studio = useCookingSession(recipeId, searchParams);

  const documentRecipeName =
    studio.session?.recipeSnapshot.name ??
    studio.preparedPreview?.recipeName ??
    studio.completedResult?.session.recipeSnapshot.name ??
    null;
  useDocumentTitle(
    documentRecipeName ? `Cooking Studio — ${documentRecipeName}` : 'Cooking Studio',
  );

  const wakeLock = useScreenWakeLock(
    studio.phase === 'ready' && studio.isOwner && studio.session?.status === 'Active',
  );

  const [ingredientsOpen, setIngredientsOpen] = useState(false);
  const [stepsOpen, setStepsOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [skipTargetStepId, setSkipTargetStepId] = useState<string | null>(null);
  const [timerCompletePrompt, setTimerCompletePrompt] = useState<{
    readonly sessionId: string;
    readonly stepId: string;
    readonly stepOrder: number | null;
    readonly timerLabel: string | null;
  } | null>(null);
  const [runningTimerFinishPrompt, setRunningTimerFinishPrompt] = useState<{
    readonly sessionId: string;
    readonly stepId: string;
    readonly stepOrder: number;
  } | null>(null);
  const [unfinishedStepsPrompt, setUnfinishedStepsPrompt] = useState<{
    readonly sessionId: string;
    readonly finalStepId: string;
    readonly finalStepOrder: number;
    readonly markFinalStepOnConfirm: boolean;
  } | null>(null);
  const [exitDialogOpen, setExitDialogOpen] = useState(false);
  const [isExitingWithoutSaving, setIsExitingWithoutSaving] = useState(false);

  const orderedSteps = useMemo(
    () => (studio.session ? sortStepsDeterministically(studio.session.recipeSnapshot.steps) : []),
    [studio.session],
  );

  const activeStep = useMemo(() => {
    if (!studio.session || orderedSteps.length === 0) return null;
    return orderedSteps.find((s) => s.stepId === studio.currentStepId) ?? orderedSteps[0] ?? null;
  }, [orderedSteps, studio.currentStepId, studio.session]);

  const activeStepState = useMemo(() => {
    if (!studio.session || !activeStep) return null;
    return (
      studio.session.taskStates[activeStep.stepId] ?? {
        taskId: activeStep.stepId,
        status: 'Ready' as const,
        completedAt: null,
        skippedAt: null,
      }
    );
  }, [activeStep, studio.session]);

  const visibleTimers = useMemo(
    () => getVisibleTimersSorted(studio.timerEngineState.timers),
    [studio.timerEngineState.timers],
  );

  const hasVisibleTimers = visibleTimers.length > 0;

  const runningTimersCount = useMemo(
    () => visibleTimers.filter((t) => t.status === 'Running').length,
    [visibleTimers],
  );

  const activeStepHasExpiredTimer = useMemo(() => {
    if (!activeStep) return false;
    return hasExpiredTimerForTask(studio.timerEngineState.timers, activeStep.stepId);
  }, [activeStep, studio.timerEngineState.timers]);

  // Clear any open timer step-completion prompt if ownership, active status, session, or step
  // state changes so an already-completed/skipped step can never be overwritten or re-prompted.
  const promptStepStatus = timerCompletePrompt
    ? studio.session?.taskStates[timerCompletePrompt.stepId]?.status
    : undefined;
  if (
    timerCompletePrompt !== null &&
    (!studio.isOwner ||
      studio.session?.status !== 'Active' ||
      studio.session?.sessionId !== timerCompletePrompt.sessionId ||
      promptStepStatus === 'Completed' ||
      promptStepStatus === 'Skipped')
  ) {
    setTimerCompletePrompt(null);
  }

  // Clear running-timer finish prompt if ownership, session, step status, or running timers change.
  const runningTimersForPrompt = useMemo(
    () =>
      runningTimerFinishPrompt
        ? getRunningTimersForStep(studio.timerEngineState.timers, runningTimerFinishPrompt.stepId)
        : [],
    [runningTimerFinishPrompt, studio.timerEngineState.timers],
  );
  const runningPromptStepStatus = runningTimerFinishPrompt
    ? studio.session?.taskStates[runningTimerFinishPrompt.stepId]?.status
    : undefined;
  if (
    runningTimerFinishPrompt !== null &&
    (!studio.isOwner ||
      studio.session?.status !== 'Active' ||
      studio.session?.sessionId !== runningTimerFinishPrompt.sessionId ||
      runningPromptStepStatus === 'Completed' ||
      runningTimersForPrompt.length === 0)
  ) {
    setRunningTimerFinishPrompt(null);
  }

  // Clear unfinished-steps final prompt if ownership, session, or remaining steps change (while idle).
  const unfinishedStepsForPrompt = useMemo(
    () =>
      unfinishedStepsPrompt && studio.session
        ? getIncompleteOtherSteps(
            orderedSteps,
            studio.session.taskStates,
            unfinishedStepsPrompt.finalStepId,
          )
        : [],
    [orderedSteps, studio.session, unfinishedStepsPrompt],
  );
  if (
    unfinishedStepsPrompt !== null &&
    !studio.isCompleting &&
    (!studio.isOwner ||
      studio.session?.status !== 'Active' ||
      studio.session?.sessionId !== unfinishedStepsPrompt.sessionId ||
      unfinishedStepsForPrompt.length === 0)
  ) {
    setUnfinishedStepsPrompt(null);
  }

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
          navigate(
            resolveRecipeDetailPath(recipeId, { servings: studio.preparedPreview?.servings }),
          )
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
        onBackToRecipe={() => navigate(resolveRecipeDetailPath(recipeId))}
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
      />
    );
  }

  if (!studio.session || !activeStep || !activeStepState) {
    return <SessionRecoveryErrorState variant="storage_unavailable" recipeId={recipeId} />;
  }

  const session = studio.session;
  const skipTargetStep = skipTargetStepId
    ? (orderedSteps.find((s) => s.stepId === skipTargetStepId) ?? null)
    : null;

  const canGoPrevious = getPreviousStepId(orderedSteps, activeStep.stepId) !== null;
  const canGoNext = getNextStepId(orderedSteps, activeStep.stepId) !== null;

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

  const handleDismissExpiredTimer = (timerId: string) => {
    const timer = studio.timerEngineState.timers[timerId];
    studio.dismissExpiredTimer(timerId);

    if (!timer || timer.status !== 'Expired' || !studio.isOwner || session.status !== 'Active') {
      return;
    }

    const originStep = orderedSteps.find((s) => s.stepId === timer.taskId) ?? null;
    if (!originStep) {
      return;
    }

    const currentStatus = session.taskStates[originStep.stepId]?.status;
    if (currentStatus === 'Completed' || currentStatus === 'Skipped') {
      return;
    }

    setTimerCompletePrompt({
      sessionId: session.sessionId,
      stepId: originStep.stepId,
      stepOrder: originStep.order,
      timerLabel: getTimerDisplayLabel(timer, orderedSteps),
    });
  };

  const isTimerCompletePromptOpen =
    timerCompletePrompt !== null &&
    studio.isOwner &&
    session.status === 'Active' &&
    session.sessionId === timerCompletePrompt.sessionId &&
    session.taskStates[timerCompletePrompt.stepId]?.status !== 'Completed' &&
    session.taskStates[timerCompletePrompt.stepId]?.status !== 'Skipped';

  const handleRequestFinishStep = (stepId: string) => {
    if (!studio.isOwner || session.status !== 'Active' || studio.isCompleting) {
      return;
    }
    if (session.taskStates[stepId]?.status === 'Completed') {
      return;
    }
    const targetStep = orderedSteps.find((s) => s.stepId === stepId);
    if (!targetStep) {
      return;
    }

    // Issue 2 safeguard first: warn before completing a step whose timer is still running
    const stepRunningTimers = getRunningTimersForStep(studio.timerEngineState.timers, stepId);
    if (stepRunningTimers.length > 0) {
      setUnfinishedStepsPrompt(null);
      setRunningTimerFinishPrompt({
        sessionId: session.sessionId,
        stepId,
        stepOrder: targetStep.order,
      });
      return;
    }

    // Issue 1 safeguard: finishing the final step while earlier steps remain incomplete
    if (isFinalStep(orderedSteps, stepId)) {
      const incompleteOthers = getIncompleteOtherSteps(orderedSteps, session.taskStates, stepId);
      if (incompleteOthers.length > 0) {
        setUnfinishedStepsPrompt({
          sessionId: session.sessionId,
          finalStepId: stepId,
          finalStepOrder: targetStep.order,
          markFinalStepOnConfirm: true,
        });
        return;
      }
    }

    studio.finishStepById(stepId);
  };

  const handleConfirmRunningTimerFinishStep = () => {
    if (!runningTimerFinishPrompt) {
      return;
    }
    const { stepId, stepOrder } = runningTimerFinishPrompt;
    setRunningTimerFinishPrompt(null);
    if (!studio.isOwner || session.status !== 'Active' || studio.isCompleting) {
      return;
    }
    if (session.taskStates[stepId]?.status === 'Completed') {
      return;
    }

    const incompleteOthers = isFinalStep(orderedSteps, stepId)
      ? getIncompleteOtherSteps(orderedSteps, session.taskStates, stepId)
      : [];

    if (incompleteOthers.length > 0) {
      // Complete this final step and cancel ONLY its running timer(s), keep focus here,
      // and immediately present the unfinished-steps confirmation without duplicate dialogs.
      studio.finishStepById(stepId, {
        cancelStepRunningTimers: true,
        advanceFocus: false,
        openFinishConfirmationIfReady: false,
      });
      setUnfinishedStepsPrompt({
        sessionId: session.sessionId,
        finalStepId: stepId,
        finalStepOrder: stepOrder,
        markFinalStepOnConfirm: false,
      });
      return;
    }

    studio.finishStepById(stepId, { cancelStepRunningTimers: true });
  };

  const handleReviewRemainingSteps = () => {
    if (studio.isCompleting) {
      return;
    }
    const firstIncomplete = unfinishedStepsForPrompt[0];
    setUnfinishedStepsPrompt(null);
    if (firstIncomplete) {
      studio.focusStep(firstIncomplete.stepId);
    }
  };

  const handleJumpToIncompleteStep = (stepId: string) => {
    if (studio.isCompleting) {
      return;
    }
    setUnfinishedStepsPrompt(null);
    studio.focusStep(stepId);
  };

  const handleConfirmFinishWithUnfinishedSteps = async () => {
    if (!unfinishedStepsPrompt || studio.isCompleting) {
      return;
    }
    const { finalStepId, markFinalStepOnConfirm } = unfinishedStepsPrompt;
    const ok = await studio.completeCookingSession({
      allowIncompleteSteps: true,
      completeStepId: markFinalStepOnConfirm ? finalStepId : undefined,
    });
    if (ok) {
      setUnfinishedStepsPrompt(null);
    }
  };

  const handleConfirmTimerStepComplete = () => {
    if (!timerCompletePrompt) {
      return;
    }
    const latestStatus = session.taskStates[timerCompletePrompt.stepId]?.status;
    const targetStepId = timerCompletePrompt.stepId;
    setTimerCompletePrompt(null);
    if (
      !studio.isOwner ||
      session.status !== 'Active' ||
      latestStatus === 'Completed' ||
      latestStatus === 'Skipped'
    ) {
      return;
    }
    handleRequestFinishStep(targetStepId);
  };

  const finishConfirmDescription = (() => {
    const parts: string[] = [
      `You completed ${studio.progress.completedCount} of ${studio.progress.totalSteps} instructions`,
    ];
    if (studio.progress.skippedCount > 0) {
      parts[0] += ` (${studio.progress.skippedCount} skipped)`;
    }
    parts[0] += '.';
    if (visibleTimers.length > 0) {
      parts.push(
        `${visibleTimers.length} active ${visibleTimers.length === 1 ? 'timer' : 'timers'} will be stopped when you finish.`,
      );
    }
    parts.push(
      'Choose Finish Cooking to save this session to Cooking History, or Not Yet to keep reviewing.',
    );
    return parts.join(' ');
  })();

  const handleScrollToTimer = (timerId: string) => {
    const target =
      document.querySelector(`[data-testid="active-timer-card-${timerId}"]`) ??
      document.querySelector('[data-testid="active-timers-panel"]');
    if (!target || typeof target.scrollIntoView !== 'function') {
      return;
    }
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
      block: 'center',
    });
  };

  return (
    <Container className="space-y-4 py-4 sm:py-6">
      {/* Screen-reader live status announcements */}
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
        steps={orderedSteps}
        snoozeDurationSeconds={studio.notificationSettings?.snoozeDurationSeconds ?? 60}
        isOwner={studio.isOwner}
        audioStatus={studio.audioStatus}
        browserNotificationPermission={studio.browserNotificationPermission}
        onDismissTimer={handleDismissExpiredTimer}
        onSnoozeTimer={studio.snoozeExpiredTimer}
        onViewStep={studio.focusStep}
        onUnlockAudio={() => void studio.unlockAudio()}
        onOptInBrowserNotifications={() => void studio.optInBrowserNotifications()}
      />

      {/* Studio Header, Instruction-Based Golden Chef-Hat Progress & Preserved Drawers */}
      <CookingStudioHeader
        recipeName={session.recipeSnapshot.name}
        originalRecipeName={session.recipeSnapshot.originalRecipeName}
        status={session.status}
        servings={session.servings}
        progress={studio.progress}
        runningTimersCount={runningTimersCount}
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

      {/* Workspace: Left Numbered Instruction Ladder + Main Workspace + Conditional Active Timers Panel */}
      <div
        data-testid="cooking-workspace-grid"
        data-layout-mode={hasVisibleTimers ? 'split-2-1' : 'single-expanded'}
        className={
          hasVisibleTimers
            ? 'grid grid-cols-1 gap-4 transition-all duration-300 motion-reduce:transition-none lg:grid-cols-[56px_minmax(0,2fr)_minmax(260px,1fr)] lg:items-start lg:gap-5'
            : 'grid grid-cols-1 gap-4 transition-all duration-300 motion-reduce:transition-none lg:grid-cols-[56px_minmax(0,1fr)] lg:items-start lg:gap-5'
        }
      >
        <InstructionLadder
          steps={orderedSteps}
          stepStates={session.taskStates}
          timerStates={studio.timerEngineState.timers}
          currentStepId={activeStep.stepId}
          onSelectStep={studio.focusStep}
        />

        <InstructionWorkspace
          step={activeStep}
          stepState={activeStepState}
          totalSteps={orderedSteps.length}
          hasExpiredTimer={activeStepHasExpiredTimer}
          canFinishCooking={studio.progress.canFinishCooking}
          allSkipped={studio.progress.allSkipped}
          tips={session.recipeSnapshot.tips}
          warnings={session.recipeSnapshot.warnings}
          isSessionActive={session.status === 'Active'}
          isOwner={studio.isOwner}
          canGoPrevious={canGoPrevious}
          canGoNext={canGoNext}
          onFinishStep={handleRequestFinishStep}
          onRequestSkipStep={(stepId) => setSkipTargetStepId(stepId)}
          onUndoStep={studio.undoStepById}
          onCreateAndStartTimer={studio.createAndStartStepTimer}
          onPreviousStep={studio.goToPreviousStep}
          onNextStep={studio.goToNextStep}
          onOpenFinishConfirmation={studio.openFinishConfirmation}
        />

        {hasVisibleTimers && (
          <ActiveTimersPanel
            steps={orderedSteps}
            timerStates={studio.timerEngineState.timers}
            snoozeDurationSeconds={studio.notificationSettings?.snoozeDurationSeconds ?? 60}
            isOwner={studio.isOwner}
            isSessionActive={session.status === 'Active'}
            onJumpToStep={studio.focusStep}
            onPauseTimer={studio.pauseStepTimer}
            onResumeTimer={studio.resumeStepTimer}
            onCancelTimer={studio.cancelStepTimer}
            onSnoozeTimer={studio.snoozeExpiredTimer}
            onDismissTimer={handleDismissExpiredTimer}
          />
        )}
      </div>

      {/* Mobile-only left-edge floating indicators for active/running timers (UX-D5) */}
      <FloatingMobileTimerIndicator
        timerStates={studio.timerEngineState.timers}
        steps={orderedSteps}
        onSelectTimer={handleScrollToTimer}
      />

      {/* Preserved On-Demand Drawers (never interrupt active timers) */}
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
        activeStepId={activeStep.stepId}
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

      {/* Skip Step Confirmation Dialog */}
      <SkipTaskDialog
        isOpen={skipTargetStepId !== null}
        stepOrder={skipTargetStep?.order ?? null}
        onClose={() => setSkipTargetStepId(null)}
        onConfirmSkip={() => {
          if (skipTargetStepId) {
            studio.skipStepById(skipTargetStepId);
          }
          setSkipTargetStepId(null);
        }}
      />

      {/* Timer Dismissal Step-Completion Confirmation ("Did you complete this step?") */}
      <TimerStepCompletionDialog
        isOpen={isTimerCompletePromptOpen}
        stepOrder={timerCompletePrompt?.stepOrder ?? null}
        timerLabel={timerCompletePrompt?.timerLabel ?? null}
        onNotYet={() => setTimerCompletePrompt(null)}
        onConfirmComplete={handleConfirmTimerStepComplete}
      />

      {/* Running-Timer Step-Completion Safeguard (Issue 2) */}
      <RunningTimerFinishStepDialog
        isOpen={runningTimerFinishPrompt !== null && runningTimersForPrompt.length > 0}
        stepOrder={runningTimerFinishPrompt?.stepOrder ?? null}
        steps={orderedSteps}
        runningTimers={runningTimersForPrompt}
        onCancel={() => setRunningTimerFinishPrompt(null)}
        onConfirmFinishStep={handleConfirmRunningTimerFinishStep}
      />

      {/* Unfinished-Steps Final-Step Completion Safeguard (Issue 1) */}
      <UnfinishedStepsFinishDialog
        isOpen={
          unfinishedStepsPrompt !== null &&
          (unfinishedStepsForPrompt.length > 0 || studio.isCompleting)
        }
        finalStepOrder={unfinishedStepsPrompt?.finalStepOrder ?? null}
        incompleteSteps={unfinishedStepsForPrompt}
        tasks={session.recipeSnapshot.tasks}
        timerStates={studio.timerEngineState.timers}
        totalActiveTimersCount={visibleTimers.length}
        isCompleting={studio.isCompleting}
        onDismiss={() => setUnfinishedStepsPrompt(null)}
        onReviewRemaining={handleReviewRemainingSteps}
        onJumpToStep={handleJumpToIncompleteStep}
        onConfirmFinishAnyway={() => void handleConfirmFinishWithUnfinishedSteps()}
      />

      {/* Mandatory Final Recipe Completion Confirmation ("Are you ready to finish cooking?") */}
      <ConfirmDialog
        isOpen={studio.finishConfirmationOpen}
        onClose={studio.dismissFinishConfirmation}
        onConfirm={() => void studio.completeCookingSession()}
        isConfirming={studio.isCompleting}
        tone="positive"
        title="Are you ready to finish cooking?"
        description={finishConfirmDescription}
        cancelLabel="Not Yet"
        confirmLabel="Finish Cooking"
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
