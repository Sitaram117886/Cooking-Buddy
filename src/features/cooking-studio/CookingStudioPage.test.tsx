import { act, fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RootLayout } from '@/app/layouts/RootLayout';
import type {
  AllergyPreferenceRecord,
  CookingHistoryRecord,
  CookingSessionRecord,
  SnapshotStep,
  SnapshotTask,
  TimerStateRecord,
} from '@/database/types';
import { buildLegacyV1Snapshot } from '../../../tests/fixtures/cookingStudioFixtures';
import {
  ActiveTaskWorkspace,
  BROWSER_CLOSE_PAUSE_NOTICE,
  ChefHatProgressBar,
  CompletionCelebration,
  CookingIngredientsPanel,
  CookingStudioHeader,
  CrossTabLockBanner,
  ParallelTasksPanel,
  PreparationScreen,
  resetCelebratedHistoryIdsForTests,
  SessionCompletedView,
  SKIP_TASK_WARNING_TEXT,
  SkipTaskDialog,
  TimerAlertStack,
} from './components';

describe('Cooking Studio UI components (Units 3, 4 & 5)', () => {
  beforeEach(() => {
    resetCelebratedHistoryIdsForTests();
  });

  it('renders verbatim Blueprint §8.2 Skip warning, Blueprint §8.4 browser-close notice, Chef-Hat golden/skipped progress (S7-UX-D1), and omits Finish Cooking button (UX-D1)', () => {
    const onConfirmSkip = vi.fn();
    render(
      <div>
        <CookingStudioHeader
          recipeName="Synthetic Paneer Masala"
          status="Active"
          servings={4}
          progress={{
            totalTasks: 4,
            completedCount: 1,
            skippedCount: 1,
            activeCount: 1,
            readyCount: 0,
            waitingCount: 1,
            doneCount: 2,
            completedPercent: 25,
            skippedPercent: 25,
            percentComplete: 25,
            allDone: false,
          }}
          activeClocksCount={2}
          isOwner={true}
          saveState="saved"
          saveErrorMessage={null}
          wakeLockActive={true}
          sessionNotesCount={0}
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
          taskOrder={2}
          onClose={vi.fn()}
          onConfirmSkip={onConfirmSkip}
        />
      </div>,
    );

    expect(screen.getByTestId('browser-close-notice')).toHaveTextContent(
      BROWSER_CLOSE_PAUSE_NOTICE,
    );
    expect(screen.getByText(SKIP_TASK_WARNING_TEXT)).toBeInTheDocument();
    // S7-UX-D1 (Option C): Completed = 25% golden, Skipped = 25% separate muted segment
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '25');
    expect(screen.getByTestId('chef-hat-progress-label')).toHaveTextContent(
      '1 of 4 completed (1 skipped)',
    );
    expect(screen.getByTestId('chef-hat-completed-trail')).toHaveStyle({ width: '25%' });
    expect(screen.getByTestId('chef-hat-skipped-segment')).toHaveStyle({ width: '25%' });
    expect(screen.getByTestId('chef-hat-pointer')).toBeInTheDocument();
    expect(screen.getByTestId('active-clocks-indicator')).toHaveTextContent('2 clocks running');
    // Preserved drawer controls: Ingredients, Instructions, Notes
    expect(screen.getByRole('button', { name: /^Ingredients$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Instructions$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Notes/i })).toBeInTheDocument();
    // UX-D1: No Finish Cooking button in workspace header
    expect(screen.queryByRole('button', { name: /Finish Cooking/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Skip Task' }));
    expect(onConfirmSkip).toHaveBeenCalledTimes(1);
  });

  it('S7-UX-D1: keeps single-task recipe at 0% until completed while displaying instruction position separately', () => {
    render(
      <ChefHatProgressBar
        progress={{
          totalTasks: 1,
          completedCount: 0,
          skippedCount: 0,
          activeCount: 1,
          readyCount: 0,
          waitingCount: 0,
          doneCount: 0,
          completedPercent: 0,
          skippedPercent: 0,
          percentComplete: 0,
          allDone: false,
        }}
        singleTaskInstructionProgress={{ current: 4, total: 8 }}
      />,
    );

    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
    expect(screen.getByTestId('chef-hat-progress-label')).toHaveTextContent('0 of 1 completed');
    expect(screen.getByTestId('chef-hat-progress-percent')).toHaveTextContent('0%');
    expect(screen.getByTestId('single-task-instruction-cue')).toHaveTextContent(
      'Instruction 4 of 8',
    );
    expect(screen.queryByTestId('chef-hat-skipped-segment')).not.toBeInTheDocument();
  });

  it('UX-D3 / S7-UX-D5: renders PreparationScreen with 10s countdown, Skip & Start Cooking, and Back to Recipe Details', () => {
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
          totalTasks: 1,
          totalSteps: 8,
        }}
        countdownSeconds={10}
        onSkipAndStart={onSkip}
        onCancelBackToRecipe={onCancel}
      />,
    );

    expect(screen.getByTestId('cooking-prep-screen')).toBeInTheDocument();
    expect(screen.getByTestId('prep-countdown-value')).toHaveTextContent('10');
    expect(screen.getByText(/8 instructions/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Skip & Start Cooking/i }));
    expect(onSkip).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Back to Recipe Details/i }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('renders independent simultaneous alerts in TimerAlertStack with isolated Dismiss/Snooze and autoplay fallback', () => {
    const snapshot = buildLegacyV1Snapshot();
    const expiredTimers: TimerStateRecord[] = [
      {
        timerId: 'tmr-1',
        taskId: 'task-simmer-gravy',
        totalDurationSeconds: 300,
        remainingSeconds: 0,
        status: 'Expired',
        lastSavedAt: '2026-12-12T10:05:00.000Z',
        snoozeCount: 0,
      },
      {
        timerId: 'tmr-2',
        taskId: 'task-toast-spices',
        totalDurationSeconds: 120,
        remainingSeconds: 0,
        status: 'Expired',
        lastSavedAt: '2026-12-12T10:05:00.000Z',
        snoozeCount: 1,
      },
    ];

    const onDismiss = vi.fn();
    const onSnooze = vi.fn();
    const onViewTask = vi.fn();
    const onUnlockAudio = vi.fn();

    render(
      <TimerAlertStack
        expiredTimers={expiredTimers}
        tasks={snapshot.tasks}
        snoozeDurationSeconds={60}
        isOwner={true}
        audioStatus={{ isPlaying: true, audioBlocked: true, audioUnavailable: false }}
        browserNotificationPermission="default"
        onDismissTimer={onDismiss}
        onSnoozeTimer={onSnooze}
        onViewTask={onViewTask}
        onUnlockAudio={onUnlockAudio}
        onOptInBrowserNotifications={vi.fn()}
      />,
    );

    expect(screen.getByTestId('timer-alert-tmr-1')).toBeInTheDocument();
    expect(screen.getByTestId('timer-alert-tmr-2')).toBeInTheDocument();
    expect(screen.getByText(/autoplay policy/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Enable Alert Sound/i }));
    expect(onUnlockAudio).toHaveBeenCalledTimes(1);

    const dismissButtons = screen.getAllByRole('button', { name: /Dismiss/i });
    fireEvent.click(dismissButtons[0]!);
    expect(onDismiss).toHaveBeenCalledWith('tmr-1');

    const snoozeButtons = screen.getAllByRole('button', { name: /Snooze \+1m/i });
    fireEvent.click(snoozeButtons[1]!);
    expect(onSnooze).toHaveBeenCalledWith('tmr-2');
  });

  it('UX-D2/S7-UX-D4/S7-UX-D5: shows 1 instruction at a time, live stopwatch, neon-blue expiry glow when expired, Next & Complete Task actions, and NO stopwatch on action-only task', () => {
    const steps: SnapshotStep[] = [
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
        text: 'Microwave on high until hot and stir in instant coffee.',
        durationSeconds: null,
        durationSource: 'unspecified',
      },
    ];
    const timedTask: SnapshotTask = {
      taskId: 'task-1',
      title: 'Prepare & Cook',
      stepId: 'step-1',
      stepIds: ['step-1', 'step-2'],
      order: 1,
      dependsOn: [],
      stopwatchEligible: true,
      durationSeconds: null,
      durationSource: 'unspecified',
    };
    const actionOnlyTask: SnapshotTask = {
      taskId: 'task-whisk',
      title: 'Whisk Spiced Yogurt',
      stepId: 'step-1',
      stepIds: ['step-1'],
      order: 2,
      dependsOn: [],
      stopwatchEligible: false,
      durationSeconds: null,
      durationSource: 'unspecified',
    };

    const onCreateTimer = vi.fn();
    const onNextInstruction = vi.fn();
    const onCompleteTask = vi.fn();
    const onNextAvailableTask = vi.fn();

    const { rerender } = render(
      <ActiveTaskWorkspace
        task={timedTask}
        taskSteps={steps}
        taskState={{
          taskId: 'task-1',
          status: 'Active',
          completedAt: null,
          skippedAt: null,
          startedAt: '2026-12-12T10:00:00.000Z',
          currentInstructionIndex: 0,
          stopwatchElapsedSeconds: 18,
          stopwatchRunning: true,
        }}
        totalTasks={2}
        blockingDependencyLabels={[]}
        linkedTimers={[]}
        hasExpiredTimer={true}
        tips={[]}
        warnings={[]}
        isSessionActive={true}
        isOwner={true}
        canGoPreviousTask={false}
        canGoNextAvailableTask={true}
        undoBlockedReason={null}
        onStartTask={vi.fn()}
        onPauseStopwatch={vi.fn()}
        onResumeStopwatch={vi.fn()}
        onPrevInstruction={vi.fn()}
        onNextInstruction={onNextInstruction}
        onCompleteTask={onCompleteTask}
        onRequestSkipTask={vi.fn()}
        onUndoTask={vi.fn()}
        onPreviousTask={vi.fn()}
        onNextAvailableTask={onNextAvailableTask}
        onCreateAndStartTimer={onCreateTimer}
        onStartTimer={vi.fn()}
        onPauseTimer={vi.fn()}
        onResumeTimer={vi.fn()}
        onResetTimer={vi.fn()}
        onCancelTimer={vi.fn()}
      />,
    );

    // Neon-blue expired glow & status badge on active Main workspace
    const mainCard = screen.getByTestId('main-task-workspace');
    expect(mainCard).toHaveAttribute('data-timer-expired', 'true');
    expect(mainCard.className).toContain('cb-task-expired-glow');
    expect(screen.getByTestId('main-task-expired-badge')).toHaveTextContent(
      'Timer Finished — Action Needed',
    );

    // Focused single-instruction view (1 of 2)
    expect(screen.getByTestId('instruction-counter')).toHaveTextContent('Instruction 1 of 2');
    expect(screen.getByTestId('active-instruction-text')).toHaveTextContent(
      'Pour milk into serving cups and add sugar.',
    );
    expect(screen.queryByText(/Microwave on high/)).not.toBeInTheDocument();

    // Automatic stopwatch visible for stopwatch-eligible task
    expect(screen.getByTestId('task-stopwatch')).toBeInTheDocument();
    expect(screen.getByTestId('task-stopwatch-value')).toHaveTextContent('00:18');

    fireEvent.click(screen.getByRole('button', { name: /Next Instruction/i }));
    expect(onNextInstruction).toHaveBeenCalledWith('task-1');

    // S7-UX-D4 Option A: Next moves focus without completing current task
    fireEvent.click(screen.getByTestId('next-task-button'));
    expect(onNextAvailableTask).toHaveBeenCalledTimes(1);
    expect(onCompleteTask).not.toHaveBeenCalled();

    // Complete Task triggers explicit completion callback
    fireEvent.click(screen.getByTestId('finish-task-button'));
    expect(onCompleteTask).toHaveBeenCalledWith('task-1');

    // Optional countdown stays quiet until user expands it; zero invented default duration
    fireEvent.click(screen.getByRole('button', { name: /Add optional countdown/i }));
    const minInput = screen.getByLabelText('Timer minutes') as HTMLInputElement;
    const secInput = screen.getByLabelText('Timer seconds') as HTMLInputElement;
    expect(minInput.value).toBe('');
    expect(secInput.value).toBe('');
    fireEvent.change(minInput, { target: { value: '2' } });
    fireEvent.change(secInput, { target: { value: '30' } });
    fireEvent.click(screen.getByRole('button', { name: /Start Countdown/i }));
    expect(onCreateTimer).toHaveBeenCalledWith('task-1', 150);

    // Action-only task (stopwatchEligible: false): NO stopwatch, NO optional timer, read-only disables mutation
    rerender(
      <div>
        <CrossTabLockBanner ownershipState="read_only" notice={null} onTakeOver={vi.fn()} />
        <ActiveTaskWorkspace
          task={actionOnlyTask}
          taskSteps={[steps[0]!]}
          taskState={{
            taskId: 'task-whisk',
            status: 'Active',
            completedAt: null,
            skippedAt: null,
            startedAt: '2026-12-12T10:00:00.000Z',
            currentInstructionIndex: 0,
            stopwatchElapsedSeconds: 0,
            stopwatchRunning: false,
          }}
          totalTasks={2}
          blockingDependencyLabels={[]}
          linkedTimers={[]}
          hasExpiredTimer={false}
          tips={[]}
          warnings={[]}
          isSessionActive={true}
          isOwner={false}
          canGoPreviousTask={true}
          canGoNextAvailableTask={false}
          undoBlockedReason={null}
          onStartTask={vi.fn()}
          onPauseStopwatch={vi.fn()}
          onResumeStopwatch={vi.fn()}
          onPrevInstruction={vi.fn()}
          onNextInstruction={vi.fn()}
          onCompleteTask={onCompleteTask}
          onRequestSkipTask={vi.fn()}
          onUndoTask={vi.fn()}
          onPreviousTask={vi.fn()}
          onNextAvailableTask={vi.fn()}
          onCreateAndStartTimer={onCreateTimer}
          onStartTimer={vi.fn()}
          onPauseTimer={vi.fn()}
          onResumeTimer={vi.fn()}
          onResetTimer={vi.fn()}
          onCancelTimer={vi.fn()}
        />
      </div>,
    );

    expect(screen.queryByTestId('task-stopwatch')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Add optional countdown/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('finish-task-button')).toBeDisabled();
    expect(screen.getByRole('button', { name: /Take Over/i })).toBeEnabled();
  });

  it('S7-UX-D3: ParallelTasksPanel returns null on single-task recipes, renders simultaneous neon-blue expired cards independently, declutters Finished Tasks, and supports switch + pause/resume without propagation', () => {
    const snapshot = buildLegacyV1Snapshot();
    const singleTaskSnapshot = {
      ...snapshot,
      tasks: [snapshot.tasks[0]!],
    };

    // Single-task recipe: permanent Instructions Outline is GONE (renders nothing)
    const { container: singleContainer } = render(
      <ParallelTasksPanel
        snapshot={singleTaskSnapshot}
        tasks={singleTaskSnapshot.tasks}
        taskStates={{
          'task-prep-base': {
            taskId: 'task-prep-base',
            status: 'Active',
            completedAt: null,
            skippedAt: null,
          },
        }}
        timerStates={{}}
        currentTaskId="task-prep-base"
        isOwner={true}
        isSessionActive={true}
        onSelectTask={vi.fn()}
        onPauseTimer={vi.fn()}
        onResumeTimer={vi.fn()}
        onPauseStopwatch={vi.fn()}
        onResumeStopwatch={vi.fn()}
      />,
    );
    expect(singleContainer).toBeEmptyDOMElement();

    // Multi-task recipe with 2 simultaneous expired parallel tasks + 1 running parallel timer + 1 finished task
    const onSelectTask = vi.fn();
    const onPauseTimer = vi.fn();
    const onResumeStopwatch = vi.fn();

    render(
      <ParallelTasksPanel
        snapshot={snapshot}
        tasks={snapshot.tasks}
        taskStates={{
          'task-prep-base': {
            taskId: 'task-prep-base',
            status: 'Completed',
            completedAt: '2026-12-12T10:01:00.000Z',
            skippedAt: null,
          },
          'task-simmer-gravy': {
            taskId: 'task-simmer-gravy',
            status: 'Active',
            completedAt: null,
            skippedAt: null,
            stopwatchElapsedSeconds: 42,
            stopwatchRunning: true,
          },
          'task-toast-spices': {
            taskId: 'task-toast-spices',
            status: 'Active',
            completedAt: null,
            skippedAt: null,
            stopwatchElapsedSeconds: 15,
            stopwatchRunning: false,
          },
          'task-combine-finish': {
            taskId: 'task-combine-finish',
            status: 'Active',
            completedAt: null,
            skippedAt: null,
            stopwatchElapsedSeconds: 8,
            stopwatchRunning: true,
          },
        }}
        timerStates={{
          'tmr-exp-1': {
            timerId: 'tmr-exp-1',
            taskId: 'task-simmer-gravy',
            totalDurationSeconds: 120,
            remainingSeconds: 0,
            status: 'Expired',
            lastSavedAt: '2026-12-12T10:05:00.000Z',
            snoozeCount: 0,
          },
          'tmr-exp-2': {
            timerId: 'tmr-exp-2',
            taskId: 'task-toast-spices',
            totalDurationSeconds: 60,
            remainingSeconds: 0,
            status: 'Expired',
            lastSavedAt: '2026-12-12T10:05:00.000Z',
            snoozeCount: 0,
          },
          'tmr-run-3': {
            timerId: 'tmr-run-3',
            taskId: 'task-combine-finish',
            totalDurationSeconds: 180,
            remainingSeconds: 95,
            status: 'Running',
            lastSavedAt: '2026-12-12T10:05:00.000Z',
            snoozeCount: 0,
          },
        }}
        currentTaskId="task-prep-base"
        isOwner={true}
        isSessionActive={true}
        onSelectTask={onSelectTask}
        onPauseTimer={onPauseTimer}
        onResumeTimer={vi.fn()}
        onPauseStopwatch={vi.fn()}
        onResumeStopwatch={onResumeStopwatch}
      />,
    );

    expect(screen.getByTestId('parallel-tasks-panel')).toBeInTheDocument();
    expect(screen.getByText('2 expired')).toBeInTheDocument();

    // BOTH simultaneous expired cards glow independently with neon-blue class
    const expCard1 = screen.getByTestId('parallel-task-card-task-simmer-gravy');
    const expCard2 = screen.getByTestId('parallel-task-card-task-toast-spices');
    expect(expCard1).toHaveAttribute('data-timer-expired', 'true');
    expect(expCard1.className).toContain('cb-task-expired-glow');
    expect(expCard2).toHaveAttribute('data-timer-expired', 'true');
    expect(expCard2.className).toContain('cb-task-expired-glow');

    // Non-expired running parallel card has live countdown & compact Pause control
    const runCard = screen.getByTestId('parallel-task-card-task-combine-finish');
    expect(runCard).toHaveAttribute('data-timer-expired', 'false');
    expect(screen.getByTestId('parallel-timer-task-combine-finish')).toHaveTextContent('01:35');

    // Clicking compact Pause button calls onPauseTimer without switching focus
    fireEvent.click(screen.getByRole('button', { name: /Pause timer for/i }));
    expect(onPauseTimer).toHaveBeenCalledWith('tmr-run-3');
    expect(onSelectTask).not.toHaveBeenCalled();

    // Clicking parallel card switches Main focus
    fireEvent.click(screen.getByRole('button', { name: /Switch to Step 3/i }));
    expect(onSelectTask).toHaveBeenCalledWith('task-toast-spices');
  });

  it('scales ingredients from immutable original snapshot quantities (S7-D2) and displays snapshot allergy conflicts + disclaimer', () => {
    const snapshot = buildLegacyV1Snapshot();
    const onChangeServings = vi.fn();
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
          onChangeServings={onChangeServings}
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

    // Remounting with same historyId MUST NOT replay confetti
    render(<CompletionCelebration historyId="hist-once-1" />);
    expect(screen.queryByTestId('completion-celebration-canvas')).not.toBeInTheDocument();

    // Reduced motion renders static emblem instead of canvas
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

  it('UX-D1: renders SessionCompletedView with one-shot celebration, optional rating/note enrichment, and Undo Last Task recovery', async () => {
    const snapshot = buildLegacyV1Snapshot();
    const session: CookingSessionRecord = {
      sessionId: 'sess-done-1',
      recipeId: snapshot.recipeId,
      status: 'Completed',
      servings: 4,
      startedAt: '2026-12-12T10:00:00.000Z',
      lastUpdatedAt: '2026-12-12T10:20:00.000Z',
      pausedAt: null,
      completedAt: '2026-12-12T10:20:00.000Z',
      activeDurationSeconds: 1200,
      taskStates: {
        'task-prep-base': {
          taskId: 'task-prep-base',
          status: 'Completed',
          completedAt: '2026-12-12T10:05:00.000Z',
          skippedAt: null,
        },
        'task-simmer-gravy': {
          taskId: 'task-simmer-gravy',
          status: 'Completed',
          completedAt: '2026-12-12T10:12:00.000Z',
          skippedAt: null,
        },
        'task-toast-spices': {
          taskId: 'task-toast-spices',
          status: 'Skipped',
          completedAt: null,
          skippedAt: '2026-12-12T10:14:00.000Z',
        },
        'task-combine-finish': {
          taskId: 'task-combine-finish',
          status: 'Completed',
          completedAt: '2026-12-12T10:20:00.000Z',
          skippedAt: null,
        },
      },
      timerStates: {},
      currentTaskId: 'task-combine-finish',
      recipeSnapshot: snapshot,
      sessionDataVersion: 1,
      deletedAt: null,
      revision: 5,
    };
    const history: CookingHistoryRecord = {
      historyId: 'hist-1',
      sessionId: session.sessionId,
      recipeId: session.recipeId,
      completedAt: '2026-12-12T10:20:00.000Z',
      servings: 4,
      activeDurationSeconds: 1200,
      personalRating: null,
      createdAt: '2026-12-12T10:20:00.000Z',
      updatedAt: '2026-12-12T10:20:00.000Z',
      deletedAt: null,
      revision: 1,
    };

    const onEnrich = vi.fn(async () => true);
    const onUndo = vi.fn(async () => true);

    render(
      <MemoryRouter>
        <SessionCompletedView
          session={session}
          history={history}
          onEnrichHistory={onEnrich}
          onUndoFinalTask={onUndo}
        />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('session-completed-view')).toBeInTheDocument();
    expect(screen.getByTestId('completion-celebration-canvas')).toBeInTheDocument();
    expect(screen.getByText(/3 completed · 1 skipped/i)).toBeInTheDocument();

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

    await act(async () => {
      fireEvent.click(screen.getByTestId('undo-final-task-button'));
      await Promise.resolve();
    });
    expect(onUndo).toHaveBeenCalledTimes(1);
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
});
