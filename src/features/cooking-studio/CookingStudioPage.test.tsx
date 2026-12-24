import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RootLayout } from '@/app/layouts/RootLayout';
import type {
  AllergyPreferenceRecord,
  CookingHistoryRecord,
  CookingSessionRecord,
  SnapshotStep,
  TimerStateRecord,
} from '@/database/types';
import * as useCookingSessionModule from '@/hooks/useCookingSession';
import { buildLegacyV1Snapshot } from '../../../tests/fixtures/cookingStudioFixtures';
import { CookingStudioPage } from './CookingStudioPage';
import {
  ActiveTimersPanel,
  BROWSER_CLOSE_PAUSE_NOTICE,
  ChefHatProgressBar,
  CompletionCelebration,
  CookingIngredientsPanel,
  CookingStudioHeader,
  CrossTabLockBanner,
  InstructionLadder,
  InstructionWorkspace,
  PreparationScreen,
  resetCelebratedHistoryIdsForTests,
  SessionCompletedView,
  SKIP_STEP_WARNING_TEXT,
  SkipTaskDialog,
  StepTimerCreator,
  TimerAlertStack,
  TimerStepCompletionDialog,
} from './components';

const SAMPLE_STEPS: SnapshotStep[] = [
  {
    stepId: 'step-1',
    order: 1,
    text: 'Pour milk into serving cups and add sugar.',
    durationSeconds: null,
    durationSource: 'unspecified',
  },
  {
    stepId: 'step-2',
    order: 2,
    text: 'Heat milk until simmering and whisk in coffee.',
    durationSeconds: null,
    durationSource: 'unspecified',
  },
  {
    stepId: 'step-3',
    order: 3,
    text: 'Froth gently and serve hot.',
    durationSeconds: null,
    durationSource: 'unspecified',
  },
  {
    stepId: 'step-4',
    order: 4,
    text: 'Dust with cocoa powder if desired.',
    durationSeconds: null,
    durationSource: 'unspecified',
  },
];

describe('Cooking Studio V1 Instruction-Driven UI Components (Units 3 & 4)', () => {
  beforeEach(() => {
    resetCelebratedHistoryIdsForTests();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders instruction-based Chef-Hat progress (completed vs skipped), header controls, browser-close notice, and Skip Step dialog', () => {
    const onConfirmSkip = vi.fn();
    render(
      <div>
        <CookingStudioHeader
          recipeName="Synthetic Paneer Masala"
          status="Active"
          servings={4}
          progress={{
            totalSteps: 10,
            completedCount: 3,
            skippedCount: 2,
            pendingCount: 5,
            completedPercent: 30,
            skippedPercent: 20,
            percentComplete: 30,
            allTerminal: false,
            canFinishCooking: false,
            allSkipped: false,
          }}
          runningTimersCount={2}
          isOwner={true}
          saveState="saved"
          saveErrorMessage={null}
          wakeLockActive={true}
          sessionNotesCount={1}
          onPauseSession={vi.fn()}
          onResumeSession={vi.fn()}
          onExitCooking={vi.fn()}
          onRetrySave={vi.fn()}
          onOpenIngredients={vi.fn()}
          onOpenSteps={vi.fn()}
          onOpenNotes={vi.fn()}
        />
        <SkipTaskDialog
          isOpen={true}
          stepOrder={2}
          onClose={vi.fn()}
          onConfirmSkip={onConfirmSkip}
        />
      </div>,
    );

    expect(screen.getByTestId('browser-close-notice')).toHaveTextContent(
      BROWSER_CLOSE_PAUSE_NOTICE,
    );
    expect(screen.getByText(SKIP_STEP_WARNING_TEXT)).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '30');
    expect(screen.getByTestId('chef-hat-progress-label')).toHaveTextContent(
      '3 of 10 completed (2 skipped)',
    );
    expect(screen.getByTestId('chef-hat-completed-trail')).toHaveStyle({ width: '30%' });
    expect(screen.getByTestId('chef-hat-skipped-segment')).toHaveStyle({ width: '20%' });
    expect(screen.getByTestId('chef-hat-pointer')).toBeInTheDocument();
    expect(screen.getByTestId('active-timers-indicator')).toHaveTextContent('2 timers running');
    expect(screen.getByRole('button', { name: /^Ingredients$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Instructions$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Notes \(1\)$/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Skip Step' }));
    expect(onConfirmSkip).toHaveBeenCalledTimes(1);
  });

  it('ChefHatProgressBar omits skipped segment and parenthetical when skippedCount is 0', () => {
    render(
      <ChefHatProgressBar
        progress={{
          totalSteps: 8,
          completedCount: 4,
          skippedCount: 0,
          pendingCount: 4,
          completedPercent: 50,
          skippedPercent: 0,
          percentComplete: 50,
          allTerminal: false,
          canFinishCooking: false,
          allSkipped: false,
        }}
      />,
    );

    expect(screen.getByTestId('chef-hat-progress-label')).toHaveTextContent('4 of 8 completed');
    expect(screen.getByTestId('chef-hat-progress-percent')).toHaveTextContent('50%');
    expect(screen.queryByTestId('chef-hat-skipped-segment')).not.toBeInTheDocument();
  });

  it('InstructionLadder displays completed (green), current (gold), upcoming (muted), skipped (distinct muted) states and timer pips without changing status on click', () => {
    const onSelectStep = vi.fn();
    render(
      <InstructionLadder
        steps={SAMPLE_STEPS}
        stepStates={{
          'step-1': {
            taskId: 'step-1',
            status: 'Completed',
            completedAt: '2026-12-13T10:01:00.000Z',
            skippedAt: null,
          },
          'step-2': { taskId: 'step-2', status: 'Ready', completedAt: null, skippedAt: null },
          'step-3': {
            taskId: 'step-3',
            status: 'Skipped',
            completedAt: null,
            skippedAt: '2026-12-13T10:02:00.000Z',
          },
          'step-4': { taskId: 'step-4', status: 'Ready', completedAt: null, skippedAt: null },
        }}
        timerStates={{
          'tmr-run': {
            timerId: 'tmr-run',
            taskId: 'step-2',
            totalDurationSeconds: 300,
            remainingSeconds: 180,
            status: 'Running',
            lastSavedAt: '2026-12-13T10:02:00.000Z',
            snoozeCount: 0,
          },
          'tmr-exp': {
            timerId: 'tmr-exp',
            taskId: 'step-4',
            totalDurationSeconds: 60,
            remainingSeconds: 0,
            status: 'Expired',
            lastSavedAt: '2026-12-13T10:02:00.000Z',
            snoozeCount: 0,
          },
        }}
        currentStepId="step-2"
        onSelectStep={onSelectStep}
      />,
    );

    expect(screen.getByTestId('ladder-step-1')).toHaveAttribute('data-step-state', 'completed');
    expect(screen.getByTestId('ladder-step-2')).toHaveAttribute('data-step-state', 'current');
    expect(screen.getByTestId('ladder-step-2')).toHaveAttribute('aria-current', 'step');
    expect(screen.getByTestId('ladder-step-3')).toHaveAttribute('data-step-state', 'skipped');
    expect(screen.getByTestId('ladder-step-4')).toHaveAttribute('data-step-state', 'pending');

    expect(screen.getByTestId('ladder-timer-dot-2')).toBeInTheDocument();
    expect(screen.getByTestId('ladder-timer-expired-dot-4')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('ladder-step-1'));
    expect(onSelectStep).toHaveBeenCalledWith('step-1');
  });

  it('StepTimerCreator defaults to 5 minutes, supports 5/10/15/20/30/45m presets without auto-starting, validates custom duration, and omits voice controls', () => {
    const onCreate = vi.fn();
    render(
      <StepTimerCreator
        step={SAMPLE_STEPS[1]!}
        isSessionActive={true}
        isOwner={true}
        onCreateAndStartTimer={onCreate}
      />,
    );

    expect(screen.getByText('Need a timer for this step?')).toBeInTheDocument();
    const minInput = screen.getByLabelText('Timer minutes') as HTMLInputElement;
    const secInput = screen.getByLabelText('Timer seconds') as HTMLInputElement;
    expect(minInput.value).toBe('5');
    expect(secInput.value).toBe('0');
    expect(screen.getByTestId('timer-preset-5m')).toHaveAttribute('aria-pressed', 'true');

    // All 6 quick presets exist; clicking populates draft ONLY without starting a timer
    for (const preset of [5, 10, 15, 20, 30, 45]) {
      const btn = screen.getByTestId(`timer-preset-${preset}m`);
      fireEvent.click(btn);
      expect(minInput.value).toBe(String(preset));
      expect(secInput.value).toBe('0');
    }
    expect(onCreate).not.toHaveBeenCalled();

    // Rejects 0:00 cleanly with accessible alert
    fireEvent.change(minInput, { target: { value: '0' } });
    fireEvent.change(secInput, { target: { value: '0' } });
    fireEvent.click(screen.getByTestId('start-step-timer-button'));
    expect(screen.getByRole('alert')).toHaveTextContent(/between 1 second/i);
    expect(onCreate).not.toHaveBeenCalled();

    // Custom duration + optional label creates timer on explicit Start Timer click
    fireEvent.change(minInput, { target: { value: '2' } });
    fireEvent.change(secInput, { target: { value: '30' } });
    fireEvent.change(screen.getByLabelText('Timer name'), { target: { value: 'Simmer milk' } });
    fireEvent.click(screen.getByTestId('start-step-timer-button'));
    expect(onCreate).toHaveBeenCalledWith('step-2', 150, 'Simmer milk');
    // Resets back to 5-minute default
    expect(minInput.value).toBe('5');
    expect(secInput.value).toBe('0');

    // Zero voice controls in V1
    expect(screen.queryByRole('button', { name: /voice|microphone|mic/i })).not.toBeInTheDocument();
  });

  it('InstructionWorkspace arranges controls in exact approved order, supports Undo completion / Undo skip, removes stopwatch UI, and respects read-only ownership', () => {
    const onFinish = vi.fn();
    const onSkip = vi.fn();
    const onUndo = vi.fn();
    const onPrev = vi.fn();
    const onNext = vi.fn();

    const { rerender } = render(
      <InstructionWorkspace
        step={SAMPLE_STEPS[1]!}
        stepState={{ taskId: 'step-2', status: 'Ready', completedAt: null, skippedAt: null }}
        totalSteps={4}
        hasExpiredTimer={true}
        canFinishCooking={false}
        allSkipped={false}
        tips={[]}
        warnings={[]}
        isSessionActive={true}
        isOwner={true}
        canGoPrevious={true}
        canGoNext={true}
        onFinishStep={onFinish}
        onRequestSkipStep={onSkip}
        onUndoStep={onUndo}
        onCreateAndStartTimer={vi.fn()}
        onPreviousStep={onPrev}
        onNextStep={onNext}
        onOpenFinishConfirmation={vi.fn()}
      />,
    );

    // Zero stopwatch UI
    expect(screen.queryByTestId('task-stopwatch')).not.toBeInTheDocument();
    // Neon-blue expiry indicator on originating step
    expect(screen.getByTestId('main-instruction-workspace')).toHaveAttribute(
      'data-timer-expired',
      'true',
    );
    expect(screen.getByTestId('main-step-expired-badge')).toHaveTextContent(
      'Timer Finished — Action Needed',
    );

    // Exact DOM order: status controls -> timer creator -> navigation controls
    const statusControls = screen.getByTestId('step-status-controls');
    const timerCreator = screen.getByTestId('step-timer-creator');
    const navControls = screen.getByTestId('step-navigation-controls');
    expect(
      statusControls.compareDocumentPosition(timerCreator) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      timerCreator.compareDocumentPosition(navControls) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    fireEvent.click(screen.getByTestId('finish-step-button'));
    expect(onFinish).toHaveBeenCalledWith('step-2');
    fireEvent.click(screen.getByTestId('skip-step-button'));
    expect(onSkip).toHaveBeenCalledWith('step-2');
    fireEvent.click(screen.getByTestId('previous-step-button'));
    expect(onPrev).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId('next-step-button'));
    expect(onNext).toHaveBeenCalledTimes(1);

    // Completed instruction replaces Finish This Step with Undo completion
    rerender(
      <InstructionWorkspace
        step={SAMPLE_STEPS[1]!}
        stepState={{
          taskId: 'step-2',
          status: 'Completed',
          completedAt: '2026-12-13T10:05:00.000Z',
          skippedAt: null,
        }}
        totalSteps={4}
        hasExpiredTimer={false}
        canFinishCooking={false}
        allSkipped={false}
        tips={[]}
        warnings={[]}
        isSessionActive={true}
        isOwner={true}
        canGoPrevious={true}
        canGoNext={true}
        onFinishStep={onFinish}
        onRequestSkipStep={onSkip}
        onUndoStep={onUndo}
        onCreateAndStartTimer={vi.fn()}
        onPreviousStep={onPrev}
        onNextStep={onNext}
        onOpenFinishConfirmation={vi.fn()}
      />,
    );
    expect(screen.queryByTestId('finish-step-button')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('undo-completion-button'));
    expect(onUndo).toHaveBeenCalledWith('step-2');

    // Skipped instruction shows Undo skip; read-only disables mutation
    rerender(
      <div>
        <CrossTabLockBanner ownershipState="read_only" notice={null} onTakeOver={vi.fn()} />
        <InstructionWorkspace
          step={SAMPLE_STEPS[1]!}
          stepState={{
            taskId: 'step-2',
            status: 'Skipped',
            completedAt: null,
            skippedAt: '2026-12-13T10:05:00.000Z',
          }}
          totalSteps={4}
          hasExpiredTimer={false}
          canFinishCooking={false}
          allSkipped={true}
          tips={[]}
          warnings={[]}
          isSessionActive={true}
          isOwner={false}
          canGoPrevious={true}
          canGoNext={true}
          onFinishStep={onFinish}
          onRequestSkipStep={onSkip}
          onUndoStep={onUndo}
          onCreateAndStartTimer={vi.fn()}
          onPreviousStep={onPrev}
          onNextStep={onNext}
          onOpenFinishConfirmation={vi.fn()}
        />
      </div>,
    );
    expect(screen.getByTestId('undo-skip-button')).toBeDisabled();
    expect(screen.getByTestId('all-skipped-notice')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Take Over/i })).toBeEnabled();
  });

  it('ActiveTimersPanel collapses when empty and renders independent running, paused, and simultaneous neon-blue expired timer cards', () => {
    const { container: emptyContainer } = render(
      <ActiveTimersPanel
        steps={SAMPLE_STEPS}
        timerStates={{}}
        snoozeDurationSeconds={60}
        isOwner={true}
        isSessionActive={true}
        onJumpToStep={vi.fn()}
        onPauseTimer={vi.fn()}
        onResumeTimer={vi.fn()}
        onCancelTimer={vi.fn()}
        onSnoozeTimer={vi.fn()}
        onDismissTimer={vi.fn()}
      />,
    );
    expect(emptyContainer).toBeEmptyDOMElement();

    const onJump = vi.fn();
    const onPause = vi.fn();
    const onResume = vi.fn();
    const onCancel = vi.fn();
    const onSnooze = vi.fn();
    const onDismiss = vi.fn();

    render(
      <ActiveTimersPanel
        steps={SAMPLE_STEPS}
        timerStates={{
          'tmr-exp-1': {
            timerId: 'tmr-exp-1',
            taskId: 'step-1',
            label: 'Boil milk',
            totalDurationSeconds: 120,
            remainingSeconds: 0,
            status: 'Expired',
            lastSavedAt: '2026-12-13T10:02:00.000Z',
            snoozeCount: 0,
          },
          'tmr-run-2': {
            timerId: 'tmr-run-2',
            taskId: 'step-2',
            totalDurationSeconds: 300,
            remainingSeconds: 215,
            status: 'Running',
            lastSavedAt: '2026-12-13T10:03:00.000Z',
            snoozeCount: 0,
          },
          'tmr-pause-3': {
            timerId: 'tmr-pause-3',
            taskId: 'step-3',
            label: 'Rest froth',
            totalDurationSeconds: 60,
            remainingSeconds: 40,
            status: 'Paused',
            lastSavedAt: '2026-12-13T10:04:00.000Z',
            snoozeCount: 0,
          },
        }}
        snoozeDurationSeconds={60}
        isOwner={true}
        isSessionActive={true}
        onJumpToStep={onJump}
        onPauseTimer={onPause}
        onResumeTimer={onResume}
        onCancelTimer={onCancel}
        onSnoozeTimer={onSnooze}
        onDismissTimer={onDismiss}
      />,
    );

    expect(screen.getByTestId('active-timers-panel')).toBeInTheDocument();
    expect(screen.getByTestId('active-timer-card-tmr-exp-1')).toHaveAttribute(
      'data-timer-expired',
      'true',
    );
    expect(screen.getByTestId('active-timer-card-tmr-exp-1').className).toContain(
      'cb-task-expired-glow',
    );
    expect(screen.getByTestId('active-timer-remaining-tmr-run-2')).toHaveTextContent('03:35');

    fireEvent.click(screen.getByRole('button', { name: 'Jump to Step 2' }));
    expect(onJump).toHaveBeenCalledWith('step-2');

    fireEvent.click(screen.getByRole('button', { name: 'Pause Step 2 Timer' }));
    expect(onPause).toHaveBeenCalledWith('tmr-run-2');

    fireEvent.click(screen.getByRole('button', { name: 'Resume Rest froth' }));
    expect(onResume).toHaveBeenCalledWith('tmr-pause-3');

    fireEvent.click(screen.getByRole('button', { name: 'Cancel Rest froth' }));
    expect(onCancel).toHaveBeenCalledWith('tmr-pause-3');

    fireEvent.click(screen.getByRole('button', { name: 'Acknowledge Boil milk' }));
    expect(onDismiss).toHaveBeenCalledWith('tmr-exp-1');

    fireEvent.click(screen.getByRole('button', { name: 'Snooze Boil milk' }));
    expect(onSnooze).toHaveBeenCalledWith('tmr-exp-1');
  });

  it('renders PreparationScreen with clean green countdown number (no circular ring), Skip & Start Cooking, and Back to Recipe Details', () => {
    const onSkip = vi.fn();
    const onCancel = vi.fn();
    render(
      <PreparationScreen
        preview={{
          recipeId: 'cb-in-04100',
          recipeName: 'Coffee Recipe With Instant Coffee Powder',
          originalRecipeName: null,
          cuisineDisplay: 'Indian',
          courseDisplay: 'Beverage',
          servings: 2,
          totalSteps: 8,
        }}
        countdownSeconds={10}
        onSkipAndStart={onSkip}
        onCancelBackToRecipe={onCancel}
      />,
    );

    expect(screen.getByTestId('cooking-prep-screen')).toBeInTheDocument();
    const countdownValue = screen.getByTestId('prep-countdown-value');
    expect(countdownValue).toHaveTextContent('10');
    expect(countdownValue.className).toContain('text-[var(--color-accent-secondary)]');

    const countdownContainer = screen.getByTestId('prep-countdown-container');
    expect(countdownContainer.className).not.toContain('rounded-full');
    expect(countdownContainer.className).not.toMatch(/border-/);
    expect(countdownContainer.querySelector('svg')).toBeNull();
    expect(countdownContainer).toHaveTextContent(/^10$/);

    expect(screen.getByText(/8 instructions/i)).toBeInTheDocument();
    expect(screen.getByText(/Gather your ingredients and cookware/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Skip & Start Cooking/i }));
    expect(onSkip).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: /Back to Recipe Details/i }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('TimerStepCompletionDialog renders exact title and Not Yet / Yes, Complete actions', () => {
    const onNotYet = vi.fn();
    const onConfirm = vi.fn();
    render(
      <TimerStepCompletionDialog
        isOpen={true}
        stepOrder={2}
        timerLabel="Simmer gravy"
        onNotYet={onNotYet}
        onConfirmComplete={onConfirm}
      />,
    );

    const dialog = screen.getByRole('dialog', { name: 'Did you complete this step?' });
    expect(dialog).toHaveTextContent(/Step 2/i);
    expect(dialog).toHaveTextContent(/Simmer gravy/i);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Not Yet' }));
    expect(onNotYet).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Yes, Complete' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('CookingStudioPage timer dismissal prompts "Did you complete this step?", handles Not Yet vs Yes, Complete, preserves other timers, and never overwrites completed/skipped steps', () => {
    const snapshot = buildLegacyV1Snapshot();
    const finishStepById = vi.fn();
    const dismissExpiredTimer = vi.fn();
    const undoStepById = vi.fn();

    const makeMockStudio = (
      overrides?: Partial<useCookingSessionModule.UseCookingSessionResult>,
    ): useCookingSessionModule.UseCookingSessionResult => {
      const baseSession: CookingSessionRecord = {
        sessionId: 'sess-timer-confirm',
        recipeId: snapshot.recipeId,
        status: 'Active',
        servings: 4,
        startedAt: '2026-12-13T10:00:00.000Z',
        lastUpdatedAt: '2026-12-13T10:01:00.000Z',
        pausedAt: null,
        completedAt: null,
        activeDurationSeconds: 60,
        taskStates: {
          'step-1': { taskId: 'step-1', status: 'Ready', completedAt: null, skippedAt: null },
          'step-2': {
            taskId: 'step-2',
            status: 'Skipped',
            completedAt: null,
            skippedAt: '2026-12-13T10:00:30.000Z',
          },
          'step-3': {
            taskId: 'step-3',
            status: 'Completed',
            completedAt: '2026-12-13T10:00:45.000Z',
            skippedAt: null,
          },
          'step-4': { taskId: 'step-4', status: 'Ready', completedAt: null, skippedAt: null },
        },
        timerStates: {
          'tmr-step-1': {
            timerId: 'tmr-step-1',
            taskId: 'step-1',
            label: 'Saute onions',
            totalDurationSeconds: 120,
            remainingSeconds: 0,
            status: 'Expired',
            lastSavedAt: '2026-12-13T10:01:00.000Z',
            snoozeCount: 0,
          },
          'tmr-step-2': {
            timerId: 'tmr-step-2',
            taskId: 'step-2',
            label: 'Skipped step timer',
            totalDurationSeconds: 60,
            remainingSeconds: 0,
            status: 'Expired',
            lastSavedAt: '2026-12-13T10:01:00.000Z',
            snoozeCount: 0,
          },
          'tmr-step-4-running': {
            timerId: 'tmr-step-4-running',
            taskId: 'step-4',
            label: 'Boil rice',
            totalDurationSeconds: 300,
            remainingSeconds: 240,
            status: 'Running',
            lastSavedAt: '2026-12-13T10:01:00.000Z',
            snoozeCount: 0,
          },
        },
        currentTaskId: 'step-4',
        recipeSnapshot: snapshot,
        sessionDataVersion: 1,
        deletedAt: null,
        revision: 2,
      };

      const session = overrides?.session ?? baseSession;
      const timerStates = session?.timerStates ?? {};
      const expired = Object.values(timerStates).filter((t) => t.status === 'Expired');

      return {
        phase: 'ready',
        preparedPreview: null,
        prepCountdownSeconds: 10,
        session,
        existingActiveSession: null,
        corruptedSessionId: null,
        corruptedIssues: [],
        invalidSessionReason: null,
        completedResult: null,
        ownershipState: 'owner',
        ownershipNotice: null,
        isOwner: true,
        saveState: 'saved',
        saveErrorMessage: null,
        timerEngineState: { timers: timerStates, anchors: {} },
        expiredTimers: expired,
        progress: {
          totalSteps: 4,
          completedCount: 1,
          skippedCount: 1,
          pendingCount: 2,
          completedPercent: 25,
          skippedPercent: 25,
          percentComplete: 25,
          allTerminal: false,
          canFinishCooking: false,
          allSkipped: false,
        },
        currentStepId: 'step-4',
        finishConfirmationOpen: false,
        notificationSettings: null,
        audioStatus: { isPlaying: false, audioBlocked: false, audioUnavailable: false },
        browserNotificationPermission: 'granted',
        sessionNotes: [],
        isCompleting: false,
        statusAnnouncement: '',
        skipPreparation: vi.fn(async () => {}),
        resumeExistingActiveSession: vi.fn(async () => {}),
        pauseExistingAndStartNewSession: vi.fn(async () => {}),
        startFreshSessionFromInvalid: vi.fn(async () => {}),
        discardCorruptedSessionAndStartFresh: vi.fn(async () => {}),
        takeOverOwnership: vi.fn(async () => null),
        focusStep: vi.fn(),
        goToPreviousStep: vi.fn(),
        goToNextStep: vi.fn(),
        finishStepById,
        skipStepById: vi.fn(),
        undoStepById,
        createAndStartStepTimer: vi.fn(),
        pauseStepTimer: vi.fn(),
        resumeStepTimer: vi.fn(),
        cancelStepTimer: vi.fn(),
        snoozeExpiredTimer: vi.fn(),
        dismissExpiredTimer,
        openFinishConfirmation: vi.fn(),
        dismissFinishConfirmation: vi.fn(),
        adjustServings: vi.fn(),
        pauseSession: vi.fn(async () => {}),
        resumeSession: vi.fn(async () => {}),
        exitCooking: vi.fn(async () => '/'),
        exitWithoutSaving: vi.fn(async () => '/'),
        retrySave: vi.fn(async () => {}),
        completeCookingSession: vi.fn(async () => true),
        enrichCompletedHistory: vi.fn(async () => true),
        addSessionNote: vi.fn(async () => null),
        updateSessionNote: vi.fn(async () => null),
        deleteSessionNote: vi.fn(async () => null),
        refreshSessionNotes: vi.fn(async () => {}),
        unlockAudio: vi.fn(async () => true),
        optInBrowserNotifications: vi.fn(async () => 'granted' as const),
        ...overrides,
      };
    };

    const mockStudio = makeMockStudio();
    const hookSpy = vi
      .spyOn(useCookingSessionModule, 'useCookingSession')
      .mockReturnValue(mockStudio);

    const { rerender } = render(
      <MemoryRouter initialEntries={[`/recipes/${snapshot.recipeId}/cook`]}>
        <CookingStudioPage />
      </MemoryRouter>,
    );

    // WCAG 2.4.2: CookingStudioPage sets a descriptive document.title
    expect(document.title).toContain('Cooking Studio');
    expect(document.title).toContain(snapshot.name);

    // 1. Dismissing an expired timer on an already-Skipped step NEVER prompts or overwrites it
    const skippedAlert = screen.getByTestId('timer-alert-tmr-step-2');
    fireEvent.click(within(skippedAlert).getByRole('button', { name: 'Dismiss' }));
    expect(dismissExpiredTimer).toHaveBeenCalledWith('tmr-step-2');
    expect(
      screen.queryByRole('dialog', { name: 'Did you complete this step?' }),
    ).not.toBeInTheDocument();
    expect(finishStepById).not.toHaveBeenCalled();

    // 2. Dismissing an expired timer on pending step-1 acknowledges timer AND opens confirmation
    const pendingAlert = screen.getByTestId('timer-alert-tmr-step-1');
    fireEvent.click(within(pendingAlert).getByRole('button', { name: 'Dismiss' }));
    expect(dismissExpiredTimer).toHaveBeenCalledWith('tmr-step-1');
    expect(finishStepById).not.toHaveBeenCalled();

    const confirmDialog = screen.getByRole('dialog', { name: 'Did you complete this step?' });
    expect(confirmDialog).toHaveTextContent(/Step 1/i);
    // Other running timer remains visible and untouched
    expect(screen.getByTestId('active-timer-card-tmr-step-4-running')).toBeInTheDocument();

    // 3. Selecting "Not Yet" closes dialog without calling finishStepById
    fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Not Yet' }));
    expect(
      screen.queryByRole('dialog', { name: 'Did you complete this step?' }),
    ).not.toBeInTheDocument();
    expect(finishStepById).not.toHaveBeenCalled();

    // 4. Re-trigger Dismiss and select "Yes, Complete" -> marks ONLY originating step-1 completed
    fireEvent.click(within(pendingAlert).getByRole('button', { name: 'Dismiss' }));
    const confirmDialog2 = screen.getByRole('dialog', { name: 'Did you complete this step?' });
    fireEvent.click(within(confirmDialog2).getByRole('button', { name: 'Yes, Complete' }));
    expect(finishStepById).toHaveBeenCalledTimes(1);
    expect(finishStepById).toHaveBeenCalledWith('step-1');

    // 5. If step-1 becomes Skipped while confirmation dialog is open, dialog closes safely without overwriting
    fireEvent.click(within(pendingAlert).getByRole('button', { name: 'Dismiss' }));
    expect(screen.getByRole('dialog', { name: 'Did you complete this step?' })).toBeInTheDocument();

    const updatedSession: CookingSessionRecord = {
      ...mockStudio.session!,
      taskStates: {
        ...mockStudio.session!.taskStates,
        'step-1': {
          taskId: 'step-1',
          status: 'Skipped',
          completedAt: null,
          skippedAt: '2026-12-13T10:02:00.000Z',
        },
      },
    };
    hookSpy.mockReturnValue(makeMockStudio({ session: updatedSession }));
    rerender(
      <MemoryRouter initialEntries={[`/recipes/${snapshot.recipeId}/cook`]}>
        <CookingStudioPage />
      </MemoryRouter>,
    );
    expect(
      screen.queryByRole('dialog', { name: 'Did you complete this step?' }),
    ).not.toBeInTheDocument();
    expect(finishStepById).toHaveBeenCalledTimes(1);
  });

  it('renders simultaneous alerts in TimerAlertStack with isolated Dismiss, Snooze, View Step, and autoplay fallback', () => {
    const expiredTimers: TimerStateRecord[] = [
      {
        timerId: 'tmr-1',
        taskId: 'step-2',
        label: 'Simmer gravy',
        totalDurationSeconds: 300,
        remainingSeconds: 0,
        status: 'Expired',
        lastSavedAt: '2026-12-13T10:05:00.000Z',
        snoozeCount: 0,
      },
      {
        timerId: 'tmr-2',
        taskId: 'step-3',
        totalDurationSeconds: 120,
        remainingSeconds: 0,
        status: 'Expired',
        lastSavedAt: '2026-12-13T10:05:00.000Z',
        snoozeCount: 1,
      },
    ];
    const onDismiss = vi.fn();
    const onSnooze = vi.fn();
    const onViewStep = vi.fn();
    const onUnlockAudio = vi.fn();

    render(
      <TimerAlertStack
        expiredTimers={expiredTimers}
        steps={SAMPLE_STEPS}
        snoozeDurationSeconds={60}
        isOwner={true}
        audioStatus={{ isPlaying: true, audioBlocked: true, audioUnavailable: false }}
        browserNotificationPermission="default"
        onDismissTimer={onDismiss}
        onSnoozeTimer={onSnooze}
        onViewStep={onViewStep}
        onUnlockAudio={onUnlockAudio}
        onOptInBrowserNotifications={vi.fn()}
      />,
    );

    expect(screen.getByTestId('timer-alert-tmr-1')).toHaveTextContent('Simmer gravy (Step 2)');
    expect(screen.getByTestId('timer-alert-tmr-2')).toHaveTextContent('Step 3 Timer');
    fireEvent.click(screen.getByRole('button', { name: /Enable Alert Sound/i }));
    expect(onUnlockAudio).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getAllByRole('button', { name: /View Step/i })[0]!);
    expect(onViewStep).toHaveBeenCalledWith('step-2');
    fireEvent.click(screen.getAllByRole('button', { name: /Dismiss/i })[0]!);
    expect(onDismiss).toHaveBeenCalledWith('tmr-1');
    fireEvent.click(screen.getAllByRole('button', { name: /Snooze \+1m/i })[1]!);
    expect(onSnooze).toHaveBeenCalledWith('tmr-2');
  });

  it('scales ingredients from immutable original snapshot quantities (S7-D2) and displays snapshot allergy conflicts + disclaimer', () => {
    const snapshot = buildLegacyV1Snapshot();
    const dairyPref: AllergyPreferenceRecord = {
      allergyId: 'al-1',
      allergenId: 'alg-dairy',
      severity: 'severe',
      notes: null,
      createdAt: '2026-12-12T00:00:00.000Z',
      updatedAt: '2026-12-12T00:00:00.000Z',
      deletedAt: null,
      revision: 1,
    };

    render(
      <MemoryRouter>
        <CookingIngredientsPanel
          isOpen={true}
          onClose={vi.fn()}
          snapshot={snapshot}
          servings={8}
          isOwner={true}
          measurementSystem="metric"
          activeUserAllergies={[dairyPref]}
          dislikedIngredients={[]}
          onChangeServings={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText(/400\s*(g|grams)/i)).toBeInTheDocument();
    expect(screen.getByText(/Adjust to taste/i)).toBeInTheDocument();
    expect(screen.getByText(/Confirmed allergy conflict/i)).toBeInTheDocument();
    expect(screen.getByText(/cannot guarantee allergy safety/i)).toBeInTheDocument();
  });

  it('CompletionCelebration plays strictly once per historyId and respects prefers-reduced-motion', () => {
    const { unmount } = render(<CompletionCelebration historyId="hist-once-1" />);
    expect(screen.getByTestId('completion-celebration-canvas')).toBeInTheDocument();
    unmount();

    render(<CompletionCelebration historyId="hist-once-1" />);
    expect(screen.queryByTestId('completion-celebration-canvas')).not.toBeInTheDocument();

    const originalMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    try {
      render(<CompletionCelebration historyId="hist-reduced-2" />);
      expect(screen.getByTestId('completion-celebration-reduced')).toBeInTheDocument();
      expect(screen.queryByTestId('completion-celebration-canvas')).not.toBeInTheDocument();
    } finally {
      window.matchMedia = originalMatchMedia;
    }
  });

  it('SessionCompletedView renders one-shot celebration and optional rating/note enrichment WITHOUT exposing post-finalization Undo', async () => {
    const snapshot = buildLegacyV1Snapshot();
    const session: CookingSessionRecord = {
      sessionId: 'sess-done-1',
      recipeId: snapshot.recipeId,
      status: 'Completed',
      servings: 4,
      startedAt: '2026-12-13T10:00:00.000Z',
      lastUpdatedAt: '2026-12-13T10:20:00.000Z',
      pausedAt: null,
      completedAt: '2026-12-13T10:20:00.000Z',
      activeDurationSeconds: 1200,
      taskStates: {
        'step-1': {
          taskId: 'step-1',
          status: 'Completed',
          completedAt: '2026-12-13T10:05:00.000Z',
          skippedAt: null,
        },
        'step-2': {
          taskId: 'step-2',
          status: 'Completed',
          completedAt: '2026-12-13T10:12:00.000Z',
          skippedAt: null,
        },
        'step-3': {
          taskId: 'step-3',
          status: 'Skipped',
          completedAt: null,
          skippedAt: '2026-12-13T10:14:00.000Z',
        },
        'step-4': {
          taskId: 'step-4',
          status: 'Completed',
          completedAt: '2026-12-13T10:20:00.000Z',
          skippedAt: null,
        },
      },
      timerStates: {},
      currentTaskId: 'step-4',
      recipeSnapshot: snapshot,
      sessionDataVersion: 1,
      deletedAt: null,
      revision: 5,
    };
    const history: CookingHistoryRecord = {
      historyId: 'hist-1',
      sessionId: session.sessionId,
      recipeId: session.recipeId,
      completedAt: '2026-12-13T10:20:00.000Z',
      servings: 4,
      activeDurationSeconds: 1200,
      personalRating: null,
      createdAt: '2026-12-13T10:20:00.000Z',
      updatedAt: '2026-12-13T10:20:00.000Z',
      deletedAt: null,
      revision: 1,
    };

    const onEnrich = vi.fn(async () => true);

    render(
      <MemoryRouter>
        <SessionCompletedView session={session} history={history} onEnrichHistory={onEnrich} />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('session-completed-view')).toBeInTheDocument();
    expect(screen.getByTestId('completion-celebration-canvas')).toBeInTheDocument();
    expect(screen.getByText(/3 completed · 1 skipped/i)).toBeInTheDocument();
    // Finalized sessions MUST NOT expose post-finalization Undo
    expect(screen.queryByTestId('undo-final-task-button')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /undo/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Rate 5 out of 5' }));
    fireEvent.change(screen.getByLabelText(/Add a session note/i), {
      target: { value: 'Turned out rich and aromatic.' },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save Summary Details' }));
      await Promise.resolve();
    });
    expect(onEnrich).toHaveBeenCalledWith({
      personalRating: 5,
      noteContent: 'Turned out rich and aromatic.',
    });
  });

  it('displays exact Blueprint §8.4 active-session offline message in RootLayout on Cooking Studio route', () => {
    const originalOnLine = Object.getOwnPropertyDescriptor(navigator, 'onLine');
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });

    try {
      const router = createMemoryRouter(
        [
          {
            path: '/',
            Component: RootLayout,
            children: [
              {
                path: 'recipes/:recipeId/cook',
                Component: () => <div>Studio Content</div>,
              },
            ],
          },
        ],
        { initialEntries: ['/recipes/cb-in-00001/cook'] },
      );

      render(<RouterProvider router={router} />);

      expect(
        screen.getByText("You're offline — your cooking session is saved locally."),
      ).toBeInTheDocument();
    } finally {
      if (originalOnLine) {
        Object.defineProperty(navigator, 'onLine', originalOnLine);
      } else {
        Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
      }
    }
  });

  it('applies strictly mobile-only (<640px) compact single-line classes to InstructionWorkspace action buttons while preserving desktop size="lg" and callbacks (Unit 3 Req A)', () => {
    const onFinishStep = vi.fn();
    const onRequestSkipStep = vi.fn();

    render(
      <InstructionWorkspace
        step={SAMPLE_STEPS[0]!}
        stepState={{ taskId: 'step-1', status: 'Ready', completedAt: null, skippedAt: null }}
        totalSteps={SAMPLE_STEPS.length}
        hasExpiredTimer={false}
        canFinishCooking={false}
        allSkipped={false}
        tips={[]}
        warnings={[]}
        isSessionActive={true}
        isOwner={true}
        canGoPrevious={false}
        canGoNext={true}
        onFinishStep={onFinishStep}
        onRequestSkipStep={onRequestSkipStep}
        onUndoStep={vi.fn()}
        onCreateAndStartTimer={vi.fn()}
        onPreviousStep={vi.fn()}
        onNextStep={vi.fn()}
        onOpenFinishConfirmation={vi.fn()}
      />,
    );

    const finishBtn = screen.getByTestId('finish-step-button');
    const skipBtn = screen.getByTestId('skip-step-button');

    // Desktop size="lg" classes preserved
    expect(finishBtn).toHaveClass('min-h-12', 'px-6', 'py-3', 'text-base');
    expect(skipBtn).toHaveClass('min-h-12', 'px-6', 'py-3', 'text-base');

    // Mobile-only (<640px) compact single-line classes present
    expect(finishBtn).toHaveClass('max-sm:min-h-10', 'max-sm:whitespace-nowrap');
    expect(skipBtn).toHaveClass('max-sm:min-h-10', 'max-sm:flex-1', 'max-sm:whitespace-nowrap');

    fireEvent.click(finishBtn);
    fireEvent.click(skipBtn);
    expect(onFinishStep).toHaveBeenCalledWith('step-1');
    expect(onRequestSkipStep).toHaveBeenCalledWith('step-1');
  });
});
