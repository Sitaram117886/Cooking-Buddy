import { expect, test, type Page } from '@playwright/test';

async function hasHorizontalOverflow(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const doc = (
      globalThis as unknown as {
        document: { documentElement: { scrollWidth: number; clientWidth: number } };
      }
    ).document;
    return doc.documentElement.scrollWidth > doc.documentElement.clientWidth;
  });
}

async function skipPrepIfVisible(page: Page): Promise<void> {
  const skipBtn = page.getByRole('button', { name: /Skip & Start Cooking/i });
  await expect(skipBtn).toBeVisible();
  await skipBtn.click();
}

test.describe('Stage 7 — Cooking Studio & Recipe Details UX (Milestone M6)', () => {
  test('Instant Coffee (cb-in-04100): single-expanded workspace (S7-UX-D3), Chef-Hat 0% progress (S7-UX-D1), early completion confirmation, celebration, enrichment, and final-task Undo', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/recipes/cb-in-04100');

    // UX-D5: Compact bullet ingredients + 8 numbered instructions from shared recipe.steps
    await expect(
      page.getByRole('heading', { name: /Coffee Recipe With Instant Coffee Powder/i, level: 1 }),
    ).toBeVisible();
    const bulletList = page.getByTestId('ingredients-bullet-list');
    await expect(bulletList).toBeVisible();
    await expect(bulletList.locator('li')).toHaveCount(4);

    const numberedList = page.getByTestId('instructions-numbered-list');
    await expect(numberedList).toBeVisible();
    await expect(numberedList.locator('li')).toHaveCount(8);

    // Start Cooking -> 10s preparation screen (S7-UX-D5), Skip starts immediately
    await page.getByRole('link', { name: /Start Cooking/i }).click();
    await expect(page.getByTestId('cooking-prep-screen')).toBeVisible();
    await expect(page.getByTestId('prep-countdown-value')).toBeVisible();
    await skipPrepIfVisible(page);

    // S7-UX-D3 Option A: Single-task recipe expands cleanly; NO permanent Instructions Outline
    await expect(page.getByTestId('cooking-workspace-grid')).toHaveAttribute(
      'data-layout-mode',
      'single-expanded',
    );
    await expect(page.getByTestId('parallel-tasks-panel')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: /Instructions Outline/i })).toHaveCount(0);

    // S7-UX-D1 Option C: Chef-Hat progress stays at 0% on single-task recipe while stepping instructions
    await expect(page.getByTestId('chef-hat-progress-label')).toHaveText('0 of 1 completed');
    await expect(page.getByTestId('chef-hat-progress-percent')).toHaveText('0%');
    await expect(page.getByTestId('single-task-instruction-cue')).toHaveText('Instruction 1 of 8');
    await expect(page.getByTestId('instruction-counter')).toHaveText('Instruction 1 of 8');
    await expect(page.getByTestId('task-stopwatch')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Finish Cooking$/i })).toHaveCount(0);

    // Stepping instructions updates reading cue without artificially inflating progress bar %
    await page.getByRole('button', { name: /Next Instruction/i }).click();
    await expect(page.getByTestId('instruction-counter')).toHaveText('Instruction 2 of 8');
    await expect(page.getByTestId('single-task-instruction-cue')).toHaveText('Instruction 2 of 8');
    await expect(page.getByTestId('chef-hat-progress-percent')).toHaveText('0%');
    await page.getByRole('button', { name: /Previous Instruction/i }).click();
    await expect(page.getByTestId('instruction-counter')).toHaveText('Instruction 1 of 8');

    // Optional countdown stays hidden until clicked (UX-D4)
    await page.getByRole('button', { name: /Add optional countdown/i }).click();
    await expect(page.getByLabel('Timer minutes')).toHaveValue('');
    await expect(page.getByLabel('Timer seconds')).toHaveValue('');
    await page.getByLabel('Timer minutes').fill('1');
    await page.getByRole('button', { name: /Start Countdown/i }).click();
    await expect(page.getByText('Running', { exact: true })).toBeVisible();
    await expect(page.getByTestId('active-clocks-indicator')).toContainText('2 clocks running');

    // Early Completion Confirmation: clicking Complete Task while timer is running warns the user
    await page.getByTestId('finish-task-button').click();
    await expect(page.getByRole('dialog', { name: /Complete task early\?/i })).toBeVisible();

    // Cancel ("Keep Cooking") preserves running timer and active session
    await page.getByRole('button', { name: 'Keep Cooking' }).click();
    await expect(page.getByRole('dialog', { name: /Complete task early\?/i })).toHaveCount(0);
    await expect(page.getByText('Running', { exact: true })).toBeVisible();

    // Confirm ("Complete Task Early") discards remaining timer and completes session with celebration
    await page.getByTestId('finish-task-button').click();
    await page.getByRole('button', { name: 'Complete Task Early' }).click();
    await expect(page.getByTestId('session-completed-view')).toBeVisible();
    await expect(page.getByTestId('completion-celebration-canvas')).toBeVisible();

    // Post-completion rating & note enrichment updates existing history row
    await page.getByRole('button', { name: 'Rate 5 out of 5' }).click();
    await page.getByLabel(/Add a session note/i).fill('Frothed nicely with warm milk.');
    await page.getByRole('button', { name: 'Save Summary Details' }).click();
    await expect(page.getByText('Saved to Cooking History')).toBeVisible();
    await expect(page.getByText('Rating: 5 / 5')).toBeVisible();

    // UX-D1 safe recovery: Undo Last Task & Return to Cooking reopens active session!
    await page.getByTestId('undo-final-task-button').click();
    await expect(page.getByTestId('finish-task-button')).toBeVisible();

    // Completing again (no running timer left) completes immediately with zero early-warning dialog
    await page.getByTestId('finish-task-button').click();
    await expect(page.getByTestId('session-completed-view')).toBeVisible();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Final timed-task expiry edge case: real 2s countdown expires -> neon-blue glow & session stays active -> explicit Complete Task -> celebration & My Cookbook History sync', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/recipes/cb-in-04100/cook');
    await skipPrepIfVisible(page);

    // Start a real 2-second optional countdown on the recipe's only/final task
    await page.getByRole('button', { name: /Add optional countdown/i }).click();
    await page.getByLabel('Timer seconds').fill('2');
    await page.getByRole('button', { name: /Start Countdown/i }).click();

    // Wait for real expiry: neon-blue glow appears on Main task workspace
    const mainCard = page.getByTestId('main-task-workspace');
    await expect(mainCard).toHaveAttribute('data-timer-expired', 'true', { timeout: 6000 });
    await expect(mainCard).toHaveClass(/cb-task-expired-glow/);
    await expect(page.getByTestId('main-task-expired-badge')).toHaveText(
      'Timer Finished — Action Needed',
    );

    // CRITICAL: Timer expiry MUST NOT auto-complete the task or session or trigger celebration
    await expect(page.getByTestId('session-completed-view')).toHaveCount(0);
    await expect(page.getByTestId('completion-celebration-canvas')).toHaveCount(0);

    // Clicking Complete Task after timer expiry completes directly (no early-completion warning!)
    await page.getByTestId('finish-task-button').click();
    await expect(page.getByRole('dialog', { name: /Complete task early\?/i })).toHaveCount(0);
    await expect(page.getByTestId('session-completed-view')).toBeVisible();
    await expect(page.getByTestId('completion-celebration-canvas')).toBeVisible();

    // Cross-stage Stage 8 integration: newly completed session appears in My Cookbook History
    await page.goto('/cookbook?tab=history');
    await expect(page.getByText(/Coffee Recipe With Instant Coffee Powder/i).first()).toBeVisible();
  });

  test('Curated parallel multi-task 2:1 layout (cb-in-02828 Pumpkin Raita), Next task focus transfer (S7-UX-D4), compact parallel pause/resume, and action-only recipe (cb-in-00895)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/recipes/cb-in-02828/cook');
    await skipPrepIfVisible(page);

    // S7-UX-D3: Multi-task recipe with parallel ready work renders dynamic 2:1 workspace
    await expect(page.getByTestId('cooking-workspace-grid')).toHaveAttribute(
      'data-layout-mode',
      'split-2-1',
    );
    await expect(page.getByTestId('parallel-tasks-panel')).toBeVisible();

    // Multiple independent root tasks stay Ready (neither auto-started!)
    await expect(page.getByTestId('start-task-button')).toBeVisible();

    // Start Task 1 (Cook & Cool Grated Pumpkin — stopwatchEligible: true) -> stopwatch runs
    await page.getByTestId('start-task-button').click();
    await expect(page.getByTestId('task-stopwatch')).toBeVisible();

    // S7-UX-D4 Option A: Click Next -> focuses Task 2 (Ready), moves active Task 1 into Parallel Tasks panel WITHOUT stopping it
    await page.getByTestId('next-task-button').click();
    await expect(page.getByTestId('start-task-button')).toBeVisible();
    const parallelPanel = page.getByTestId('parallel-tasks-panel');
    await expect(parallelPanel).toContainText('Cook & Cool Grated Pumpkin');
    await expect(parallelPanel).toContainText('Running');

    // Compact Pause/Resume stopwatch directly on parallel card without switching Main focus
    await parallelPanel
      .getByRole('button', { name: /Pause stopwatch for Cook & Cool Grated Pumpkin/i })
      .click();
    await expect(parallelPanel).toContainText('Paused');
    await parallelPanel
      .getByRole('button', { name: /Resume stopwatch for Cook & Cool Grated Pumpkin/i })
      .click();
    await expect(parallelPanel).toContainText('Running');

    // Start Task 2 (Whisk Spiced Yogurt — action-only stopwatchEligible: false): NO stopwatch, NO optional timer
    await page.getByTestId('start-task-button').click();
    await expect(page.getByTestId('task-stopwatch')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Add optional countdown/i })).toHaveCount(0);
    await expect(page.getByTestId('finish-task-button')).toBeVisible();

    // Complete Task 2 -> switches focus to active Task 1 -> Chef-Hat progress updates to 33%
    await page.getByTestId('finish-task-button').click();
    await expect(page.getByTestId('chef-hat-progress-label')).toHaveText('1 of 3 completed');
    await expect(page.getByTestId('chef-hat-progress-percent')).toHaveText('33%');

    // Complete Task 1 -> unlocks Task 3 (Combine & Serve, Ready, action-only) -> Start & Complete -> completes session!
    await page.getByTestId('finish-task-button').click();
    await page.getByTestId('start-task-button').click();
    await expect(page.getByTestId('task-stopwatch')).toHaveCount(0);
    await page.getByTestId('finish-task-button').click();
    await expect(page.getByTestId('session-completed-view')).toBeVisible();

    // No-cook whole recipe (cb-in-00895 Kachumber Salad): single-expanded, action-only, NO stopwatch
    await page.goto('/recipes/cb-in-00895/cook');
    await skipPrepIfVisible(page);
    await expect(page.getByTestId('cooking-workspace-grid')).toHaveAttribute(
      'data-layout-mode',
      'single-expanded',
    );
    await expect(page.getByTestId('finish-task-button')).toBeVisible();
    await expect(page.getByTestId('task-stopwatch')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Add optional countdown/i })).toHaveCount(0);
  });

  test('Pause/Resume, servings scaling (S7-D2), Instructions drawer, Exit & Save, and Exit Without Saving (S7-UX-D2) with 30-day Recently Deleted recovery', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/recipes/cb-in-00001/cook?servings=8');
    await skipPrepIfVisible(page);

    await expect(
      page.getByRole('heading', { name: /Masala Karela Recipe/i, level: 1 }),
    ).toBeVisible();
    await expect(page.getByText('8 servings')).toBeVisible();
    await expect(page.getByTestId('browser-close-notice')).toContainText(
      "Closing your browser or locking your phone will pause your cooking progress and timers. Resume when you're ready.",
    );

    // Open Ingredients panel & adjust servings 8 -> 10 (S7-D2)
    await page.getByRole('button', { name: /^Ingredients$/i }).click();
    await expect(page.getByRole('dialog', { name: /Ingredients & Allergies/i })).toBeVisible();
    await page.getByRole('button', { name: 'Increase servings' }).click();
    await page.getByRole('button', { name: 'Increase servings' }).click();
    await page.keyboard.press('Escape');
    await expect(page.getByText('10 servings')).toBeVisible();

    // Open Instructions drawer without leaving Cooking Studio
    await page.getByRole('button', { name: /^Instructions$/i }).click();
    await expect(page.getByRole('dialog', { name: /Full Recipe Steps/i })).toBeVisible();
    await page.keyboard.press('Escape');

    // Exit Cooking -> Exit & Save -> Recipe Details shows Resume Cooking
    await page.getByRole('button', { name: /Exit Cooking/i }).click();
    await expect(page.getByRole('dialog', { name: /Exit Cooking Studio\?/i })).toBeVisible();
    await page.getByRole('button', { name: 'Exit & Save' }).click();
    await expect(page).toHaveURL(/\/recipes\/cb-in-00001\?servings=10$/);
    await expect(page.getByRole('link', { name: /Resume Cooking/i })).toBeVisible();

    // Resume Cooking -> bypasses preparation screen completely!
    await page.getByRole('link', { name: /Resume Cooking/i }).click();
    await expect(page).toHaveURL(/\/recipes\/cb-in-00001\/cook\?sessionId=/);
    await expect(page.getByTestId('cooking-prep-screen')).toHaveCount(0);
    await expect(page.getByText('10 servings', { exact: true })).toBeVisible();

    // S7-UX-D2 Option A: Exit Without Saving soft-deletes unfinished session, creates zero history row, recoverable in Settings -> Data Management
    await page.getByRole('button', { name: /Exit Cooking/i }).click();
    await expect(page.getByRole('dialog', { name: /Exit Cooking Studio\?/i })).toBeVisible();
    await page.getByRole('button', { name: 'Exit Without Saving' }).click();
    await expect(page).toHaveURL(/\/recipes\/cb-in-00001\?servings=10$/);
    await expect(page.getByRole('link', { name: /Start Cooking/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /Resume Cooking/i })).toHaveCount(0);

    // Verify 30-day recovery entry in Stage 9 Settings -> Data Management -> Recently Deleted
    await page.goto('/settings/data');
    const deletedList = page.getByRole('list', { name: 'Recently deleted items' });
    await expect(deletedList).toBeVisible();
    await expect(deletedList).toContainText(/Cooking Session/i);
  });

  test('Multi-tab D12 ownership: second tab opens Read-Only and takes over cleanly with latest state', async ({
    context,
  }) => {
    const tab1 = await context.newPage();
    await tab1.setViewportSize({ width: 1280, height: 800 });
    await tab1.goto('/recipes/cb-in-00001/cook?servings=4');
    await skipPrepIfVisible(tab1);
    await expect(
      tab1.getByRole('heading', { name: /Masala Karela Recipe/i, level: 1 }),
    ).toBeVisible();

    const sessionId = await tab1.evaluate(async () => {
      interface IdbRequestLike {
        result: unknown;
        error: unknown;
        onsuccess: (() => void) | null;
        onerror: (() => void) | null;
      }
      interface IdbDatabaseLike {
        transaction(
          store: string,
          mode: string,
        ): {
          objectStore(name: string): { getAll(): IdbRequestLike };
        };
        close(): void;
      }
      const idb = (
        globalThis as unknown as {
          indexedDB: { open(name: string): IdbRequestLike };
        }
      ).indexedDB;

      return await new Promise<string>((resolve, reject) => {
        const req = idb.open('CookingBuddyDB');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result as IdbDatabaseLike;
          const tx = db.transaction('cookingSessions', 'readonly');
          const allReq = tx.objectStore('cookingSessions').getAll();
          allReq.onsuccess = () => {
            const rows = allReq.result as Array<{ sessionId: string; status: string }>;
            const active = rows.find((r) => r.status === 'Active');
            db.close();
            resolve(active?.sessionId ?? '');
          };
          allReq.onerror = () => reject(allReq.error);
        };
      });
    });
    expect(sessionId).toBeTruthy();

    await tab1.getByRole('button', { name: /^Ingredients$/i }).click();
    await tab1.getByRole('button', { name: 'Increase servings' }).click();
    await tab1.getByRole('button', { name: 'Increase servings' }).click();
    await tab1.keyboard.press('Escape');
    await expect(tab1.getByText('Saved locally')).toBeVisible();

    const tab2 = await context.newPage();
    await tab2.setViewportSize({ width: 1280, height: 800 });
    await tab2.goto(`/recipes/cb-in-00001/cook?sessionId=${encodeURIComponent(sessionId)}`);
    await expect(tab2.getByTestId('cross-tab-lock-banner')).toBeVisible();
    await expect(tab2.getByTestId('finish-task-button')).toBeDisabled();

    await tab2.getByRole('button', { name: /^Take Over$/i }).click();
    await expect(tab2.getByTestId('cross-tab-lock-banner')).toHaveCount(0);
    await expect(tab2.getByText('6 servings')).toBeVisible();
    await expect(tab2.getByTestId('finish-task-button')).toBeEnabled();
    await expect(tab1.getByTestId('cross-tab-lock-banner')).toBeVisible();

    await tab1.close();
    await tab2.close();
  });

  test('Offline active session, Skip verbatim warning, and responsive layouts (390x844, 768x1024, 1440x900)', async ({
    context,
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/recipes/cb-in-00001/cook?servings=4');
    await skipPrepIfVisible(page);
    await expect(
      page.getByRole('heading', { name: /Masala Karela Recipe/i, level: 1 }),
    ).toBeVisible();
    expect(await hasHorizontalOverflow(page)).toBe(false);
    await expect(page.getByRole('navigation', { name: 'Mobile navigation' })).toHaveCount(0);

    await context.setOffline(true);
    await expect(
      page.getByText("You're offline — your cooking session is saved locally."),
    ).toBeVisible();

    // Skip task while offline -> verify verbatim Blueprint §8.2 warning text, then auto-completes!
    await page.getByRole('button', { name: /Skip Task/i }).click();
    await expect(
      page.getByText(
        'Are you sure you want to skip this task? This step might be needed for the recipe.',
      ),
    ).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Skip Task' }).click();
    await expect(page.getByTestId('session-completed-view')).toBeVisible();
    await expect(page.getByText(/1 skipped/i)).toBeVisible();

    await context.setOffline(false);
    await expect(
      page.getByText("You're offline — your cooking session is saved locally."),
    ).toHaveCount(0);

    await page.setViewportSize({ width: 768, height: 1024 });
    expect(await hasHorizontalOverflow(page)).toBe(false);

    await page.setViewportSize({ width: 1440, height: 900 });
    expect(await hasHorizontalOverflow(page)).toBe(false);
  });

  test('D13 hard-crash reload recovery restores running timers & stopwatches in Paused state at exact persisted values', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/recipes/cb-in-00001/cook?servings=4');
    await skipPrepIfVisible(page);
    await expect(
      page.getByRole('heading', { name: /Masala Karela Recipe/i, level: 1 }),
    ).toBeVisible();

    const sessionId = await page.evaluate(async () => {
      interface IdbRequestLike {
        result: unknown;
        error: unknown;
        onsuccess: (() => void) | null;
        onerror: (() => void) | null;
      }
      interface IdbStoreLike {
        getAll(): IdbRequestLike;
        put(val: unknown): IdbRequestLike;
      }
      interface IdbDatabaseLike {
        transaction(
          store: string,
          mode: string,
        ): {
          objectStore(name: string): IdbStoreLike;
          oncomplete: (() => void) | null;
          onerror: (() => void) | null;
        };
        close(): void;
      }
      const idb = (
        globalThis as unknown as {
          indexedDB: { open(name: string): IdbRequestLike };
        }
      ).indexedDB;

      return await new Promise<string>((resolve, reject) => {
        const req = idb.open('CookingBuddyDB');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result as IdbDatabaseLike;
          const tx = db.transaction('cookingSessions', 'readwrite');
          const store = tx.objectStore('cookingSessions');
          const allReq = store.getAll();
          allReq.onsuccess = () => {
            const rows = allReq.result as Array<{
              sessionId: string;
              status: string;
              taskStates: Record<string, Record<string, unknown>>;
              timerStates: Record<string, unknown>;
              recipeSnapshot: { tasks: Array<{ taskId: string }> };
            }>;
            const active = rows.find((r) => r.status === 'Active');
            if (!active) {
              db.close();
              resolve('');
              return;
            }
            const taskId = active.recipeSnapshot.tasks[0]?.taskId ?? 'task-1';
            active.taskStates[taskId] = {
              ...active.taskStates[taskId],
              status: 'Active',
              stopwatchElapsedSeconds: 95,
              stopwatchRunning: true,
            };
            active.timerStates = {
              'tmr-crash-e2e': {
                timerId: 'tmr-crash-e2e',
                taskId,
                totalDurationSeconds: 300,
                remainingSeconds: 185,
                status: 'Running',
                lastSavedAt: '2026-12-12T05:00:00.000Z',
                snoozeCount: 0,
              },
            };
            store.put(active);
            tx.oncomplete = () => {
              db.close();
              resolve(active.sessionId);
            };
          };
          tx.onerror = () => reject(req.error);
        };
      });
    });

    expect(sessionId).toBeTruthy();

    await page.goto(`/recipes/cb-in-00001/cook?sessionId=${encodeURIComponent(sessionId)}`);
    await expect(page.getByTestId('task-stopwatch-value')).toHaveText('01:35');
    await expect(page.getByTestId('task-timer-tmr-crash-e2e')).toBeVisible();
    await expect(page.getByTestId('task-timer-tmr-crash-e2e')).toContainText('03:05');
    await expect(page.getByTestId('task-timer-tmr-crash-e2e')).toContainText('Paused');
  });
});
