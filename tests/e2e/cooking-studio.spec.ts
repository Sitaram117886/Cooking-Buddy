import { expect, test, type Page } from './fixtures/test';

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

test.describe('Stage 7 — Cooking Studio V1 Instruction-Driven Architecture (Milestone M6)', () => {
  test('Instant Coffee (cb-in-04100): ladder navigation, Finish/Skip/Undo, independent manual timers, Not Yet vs Finish Cooking confirmation, celebration, enrichment, and My Cookbook History sync', async ({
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

    // Recipe Details desktop side-by-side Ingredients (left) & Allergy Information (right)
    await expect(
      page.getByRole('heading', { name: /Coffee Recipe With Instant Coffee Powder/i, level: 1 }),
    ).toBeVisible();
    const bulletList = page.getByTestId('ingredients-bullet-list');
    await expect(bulletList.locator('li')).toHaveCount(4);
    const numberedList = page.getByTestId('instructions-numbered-list');
    await expect(numberedList.locator('li')).toHaveCount(8);

    // Start Cooking -> 10s preparation screen (clean green number, no circular ring) -> Skip & Start Cooking
    await page.getByRole('link', { name: /Start Cooking/i }).click();
    await expect(page.getByTestId('cooking-prep-screen')).toBeVisible();
    const prepCountdown = page.getByTestId('prep-countdown-value');
    await expect(prepCountdown).toBeVisible();
    const prepStyles = await prepCountdown.evaluate((el) => {
      const win = globalThis as unknown as {
        getComputedStyle(target: unknown): {
          color: string;
          borderRadius: string;
          borderTopWidth: string;
        };
      };
      const style = win.getComputedStyle(el);
      const parent = el.parentElement;
      const parentStyle = parent ? win.getComputedStyle(parent) : null;
      return {
        color: style.color,
        parentBorderRadius: parentStyle?.borderRadius ?? '',
        parentBorderTopWidth: parentStyle?.borderTopWidth ?? '',
        hasSvg: Boolean(parent?.querySelector('svg')),
      };
    });
    // Green countdown (--cb-sage-600 = #3b6b49 = rgb(59, 107, 73)), no circular ring
    expect(prepStyles.color).toBe('rgb(59, 107, 73)');
    expect(prepStyles.parentBorderRadius).toBe('0px');
    expect(prepStyles.parentBorderTopWidth).toBe('0px');
    expect(prepStyles.hasSvg).toBe(false);
    await skipPrepIfVisible(page);

    // Zero timers -> single-expanded layout, zero stopwatch, zero voice controls, ladder visible
    await expect(page.getByTestId('cooking-workspace-grid')).toHaveAttribute(
      'data-layout-mode',
      'single-expanded',
    );
    await expect(page.getByTestId('active-timers-panel')).toHaveCount(0);
    await expect(page.getByTestId('task-stopwatch')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /voice|microphone/i })).toHaveCount(0);
    await expect(page.getByTestId('instruction-ladder')).toBeVisible();
    await expect(page.getByTestId('ladder-step-1')).toHaveAttribute('data-step-state', 'current');
    await expect(page.getByTestId('chef-hat-progress-label')).toHaveText('0 of 8 completed');
    await expect(page.getByTestId('chef-hat-progress-percent')).toHaveText('0%');

    // Pure navigation via Next / Previous / Ladder NEVER changes completion status
    await page.getByTestId('next-step-button').click();
    await expect(page.getByTestId('step-counter')).toHaveText('Step 2 of 8');
    await page.getByTestId('ladder-step-5').click();
    await expect(page.getByTestId('step-counter')).toHaveText('Step 5 of 8');
    await expect(page.getByTestId('chef-hat-progress-label')).toHaveText('0 of 8 completed');
    await page.getByTestId('ladder-step-1').click();
    await expect(page.getByTestId('step-counter')).toHaveText('Step 1 of 8');

    // Manual timer defaults to 5m; clicking 10 min preset populates draft WITHOUT auto-starting
    await expect(page.getByText('Need a timer for this step?')).toBeVisible();
    await expect(page.getByLabel('Timer minutes')).toHaveValue('5');
    await expect(page.getByLabel('Timer seconds')).toHaveValue('0');
    await page.getByTestId('timer-preset-10m').click();
    await expect(page.getByLabel('Timer minutes')).toHaveValue('10');
    await expect(page.getByTestId('active-timers-panel')).toHaveCount(0);

    // Start explicit manual timer on Step 1 -> Active Timers panel opens (split-2-1)
    await page.getByLabel('Timer minutes').fill('1');
    await page.getByLabel('Timer name').fill('Warm milk');
    await page.getByTestId('start-step-timer-button').click();
    await expect(page.getByTestId('cooking-workspace-grid')).toHaveAttribute(
      'data-layout-mode',
      'split-2-1',
    );
    const timersPanel = page.getByTestId('active-timers-panel');
    await expect(timersPanel).toContainText('Warm milk');
    await expect(timersPanel).toContainText('Step 1');

    // Finish Step 1 while Warm milk timer is running -> triggers Issue 2 running-timer confirmation
    await page.getByTestId('finish-step-button').click();
    const step1TimerDialog = page.getByRole('dialog', { name: 'Timer still running for Step 1' });
    await expect(step1TimerDialog).toBeVisible();
    await expect(step1TimerDialog).toContainText('Warm milk');

    // Cancel closes dialog without changing Step 1 or stopping Warm milk
    await step1TimerDialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(step1TimerDialog).toHaveCount(0);
    await expect(page.getByTestId('chef-hat-progress-label')).toHaveText('0 of 8 completed');
    await expect(timersPanel).toContainText('Warm milk');
    await expect(timersPanel).toContainText('Running');

    // Start a second independent timer on Step 2, then return to Step 1 and confirm Finish Step
    await page.getByTestId('next-step-button').click();
    await expect(page.getByTestId('step-counter')).toHaveText('Step 2 of 8');
    await page.getByLabel('Timer minutes').fill('2');
    await page.getByLabel('Timer name').fill('Steep coffee');
    await page.getByTestId('start-step-timer-button').click();
    await expect(timersPanel).toContainText('Steep coffee');

    await page.getByTestId('ladder-step-1').click();
    await page.getByTestId('finish-step-button').click();
    const step1TimerDialogConfirm = page.getByRole('dialog', {
      name: 'Timer still running for Step 1',
    });
    await step1TimerDialogConfirm.getByRole('button', { name: 'Finish Step' }).click();

    // Progress updates to 1 of 8 (13%), ONLY Warm milk is removed, Steep coffee keeps running!
    await expect(page.getByTestId('chef-hat-progress-label')).toHaveText('1 of 8 completed');
    await expect(page.getByTestId('chef-hat-progress-percent')).toHaveText('13%');
    await expect(page.getByTestId('ladder-step-1')).toHaveAttribute('data-step-state', 'completed');
    await expect(timersPanel).not.toContainText('Warm milk');
    await expect(timersPanel).toContainText('Steep coffee');
    await expect(timersPanel).toContainText('Running');

    // Undo completion on Step 1 decreases progress immediately while preserving Step 2's timer
    await page.getByTestId('ladder-step-1').click();
    await page.getByTestId('undo-completion-button').click();
    await expect(page.getByTestId('chef-hat-progress-label')).toHaveText('0 of 8 completed');
    await expect(timersPanel).toContainText('Steep coffee');

    // Re-finish Step 1 (no running timer on Step 1 now -> immediate completion), pause & cancel Steep coffee
    await page.getByTestId('finish-step-button').click();
    await expect(page.getByTestId('step-counter')).toHaveText('Step 2 of 8');

    await timersPanel.getByRole('button', { name: 'Pause Steep coffee' }).click();
    await expect(timersPanel).toContainText('Paused');
    await timersPanel.getByRole('button', { name: 'Cancel Steep coffee' }).click();
    await expect(page.getByTestId('active-timers-panel')).toHaveCount(0);

    // Skip Step 2 -> verify distinct skipped count -> Undo skip -> re-skip Step 2
    await page.getByTestId('skip-step-button').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Skip Step' }).click();
    await expect(page.getByTestId('chef-hat-progress-label')).toHaveText(
      '1 of 8 completed (1 skipped)',
    );
    await expect(page.getByTestId('ladder-step-2')).toHaveAttribute('data-step-state', 'skipped');

    await page.getByTestId('ladder-step-2').click();
    await page.getByTestId('undo-skip-button').click();
    await expect(page.getByTestId('chef-hat-progress-label')).toHaveText('1 of 8 completed');
    await page.getByTestId('skip-step-button').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Skip Step' }).click();

    // Complete remaining steps 3..8 -> triggers mandatory "Are you ready to finish cooking?" dialog!
    for (let i = 0; i < 6; i += 1) {
      await page.getByTestId('finish-step-button').click();
    }

    const finishDialog = page.getByRole('dialog', { name: 'Are you ready to finish cooking?' });
    await expect(finishDialog).toBeVisible();
    await expect(page.getByTestId('session-completed-view')).toHaveCount(0);

    // Click "Not Yet" -> stays in active Cooking Studio with Finish Cooking CTA available
    await finishDialog.getByRole('button', { name: 'Not Yet' }).click();
    await expect(finishDialog).toHaveCount(0);
    await expect(page.getByTestId('session-completed-view')).toHaveCount(0);
    await expect(page.getByTestId('ready-finish-cooking-button')).toBeVisible();

    // Click Finish Cooking -> confirm Finish Cooking -> finalizes exactly once + one-shot celebration
    await page.getByTestId('ready-finish-cooking-button').click();
    await page
      .getByRole('dialog', { name: 'Are you ready to finish cooking?' })
      .getByRole('button', { name: 'Finish Cooking' })
      .click();

    await expect(page.getByTestId('session-completed-view')).toBeVisible();
    await expect(page.getByTestId('completion-celebration-canvas')).toBeVisible();
    await expect(page.getByText(/7 completed · 1 skipped/i)).toBeVisible();
    // Zero post-finalization Undo exposed
    await expect(page.getByRole('button', { name: /undo/i })).toHaveCount(0);

    // Enrich finalized history with rating & session note -> verify Stage 8 My Cookbook History sync
    await page.getByRole('button', { name: 'Rate 5 out of 5' }).click();
    await page.getByLabel(/Add a session note/i).fill('Frothed nicely with warm milk.');
    await page.getByRole('button', { name: 'Save Summary Details' }).click();
    await expect(page.getByText('Saved to Cooking History')).toBeVisible();

    await page.goto('/cookbook?tab=history');
    await expect(page.getByText(/Coffee Recipe With Instant Coffee Powder/i).first()).toBeVisible();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Real 2s timer expiry -> neon-blue glow & alert without completing step/recipe, plus single-step all-skipped stays active', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/recipes/cb-in-00055/cook');
    await skipPrepIfVisible(page);

    await expect(page.getByTestId('step-counter')).toHaveText('Step 1 of 1');

    // Start a real 2-second manual timer on the only step
    await page.getByLabel('Timer minutes').fill('0');
    await page.getByLabel('Timer seconds').fill('2');
    await page.getByLabel('Timer name').fill('Roast roti');
    await page.getByTestId('start-step-timer-button').click();

    // Wait for real expiry: neon-blue glow on main step & timer alert card
    const mainCard = page.getByTestId('main-instruction-workspace');
    await expect(mainCard).toHaveAttribute('data-timer-expired', 'true', { timeout: 6000 });
    await expect(mainCard).toHaveClass(/cb-task-expired-glow/);
    await expect(page.getByTestId('timer-alert-stack')).toContainText('Roast roti');

    // Timer expiry MUST NOT complete Step 1 or open Finish Cooking confirmation
    await expect(page.getByTestId('chef-hat-progress-label')).toHaveText('0 of 1 completed');
    await expect(
      page.getByRole('dialog', { name: 'Are you ready to finish cooking?' }),
    ).toHaveCount(0);
    await expect(page.getByTestId('session-completed-view')).toHaveCount(0);

    // Explicit acknowledgement clears the expired alert and prompts "Did you complete this step?"
    await page.getByTestId('timer-alert-stack').getByRole('button', { name: 'Dismiss' }).click();
    await expect(page.getByTestId('timer-alert-stack')).toHaveCount(0);
    await expect(page.getByTestId('active-timers-panel')).toHaveCount(0);

    const stepCompletePrompt = page.getByRole('dialog', { name: 'Did you complete this step?' });
    await expect(stepCompletePrompt).toBeVisible();
    // Selecting "Not Yet" leaves Step 1 pending and does not complete recipe
    await stepCompletePrompt.getByRole('button', { name: 'Not Yet' }).click();
    await expect(stepCompletePrompt).toHaveCount(0);
    await expect(page.getByTestId('chef-hat-progress-label')).toHaveText('0 of 1 completed');
    await expect(page.getByTestId('session-completed-view')).toHaveCount(0);

    // Skipping the only step (all instructions skipped) MUST NOT finalize the recipe!
    await page.getByTestId('skip-step-button').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Skip Step' }).click();
    await expect(page.getByTestId('all-skipped-notice')).toBeVisible();
    await expect(
      page.getByRole('dialog', { name: 'Are you ready to finish cooking?' }),
    ).toHaveCount(0);
    await expect(page.getByTestId('session-completed-view')).toHaveCount(0);
  });

  test('Pause/Resume, servings scaling (S7-D2), drawers, Exit & Save, and Exit Without Saving (30-day Recently Deleted)', async ({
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

    // Open Ingredients panel & adjust servings 8 -> 10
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

    // Exit & Save -> Recipe Details shows Resume Cooking -> Resume bypasses prep screen
    await page.getByRole('button', { name: /Exit Cooking/i }).click();
    await page.getByRole('button', { name: 'Exit & Save' }).click();
    await expect(page).toHaveURL(/\/recipes\/cb-in-00001\?servings=10$/);
    await expect(page.getByRole('link', { name: /Resume Cooking/i })).toBeVisible();

    await page.getByRole('link', { name: /Resume Cooking/i }).click();
    await expect(page).toHaveURL(/\/recipes\/cb-in-00001\/cook\?sessionId=/);
    await expect(page.getByTestId('cooking-prep-screen')).toHaveCount(0);
    await expect(page.getByText('10 servings', { exact: true })).toBeVisible();

    // Exit Without Saving -> soft-deleted session appears in Settings -> Data Management
    await page.getByRole('button', { name: /Exit Cooking/i }).click();
    await page.getByRole('button', { name: 'Exit Without Saving' }).click();
    await expect(page).toHaveURL(/\/recipes\/cb-in-00001\?servings=10$/);
    await expect(page.getByRole('link', { name: /Start Cooking/i })).toBeVisible();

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

    await tab1.getByTestId('finish-step-button').click();
    await expect(tab1.getByText('Saved locally')).toBeVisible();

    const tab2 = await context.newPage();
    await tab2.setViewportSize({ width: 1280, height: 800 });
    await tab2.goto(`/recipes/cb-in-00001/cook?sessionId=${encodeURIComponent(sessionId)}`);
    await expect(tab2.getByTestId('cross-tab-lock-banner')).toBeVisible();
    await expect(tab2.getByTestId('finish-step-button')).toBeDisabled();
    await expect(tab2.getByTestId('start-step-timer-button')).toBeDisabled();

    await tab2.getByRole('button', { name: /^Take Over$/i }).click();
    await expect(tab2.getByTestId('cross-tab-lock-banner')).toHaveCount(0);
    await expect(tab2.getByTestId('finish-step-button')).toBeEnabled();
    await expect(tab2.getByTestId('chef-hat-progress-label')).toContainText('1 of');
    await expect(tab1.getByTestId('cross-tab-lock-banner')).toBeVisible();

    await tab1.close();
    await tab2.close();
  });

  test('D13 hard-crash reload recovery & legacy parallel-task session compatibility restore running timers Paused at exact persisted remainingSeconds', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/recipes/cb-in-00001/cook?servings=4');
    await skipPrepIfVisible(page);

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
              recipeSnapshot: { steps: Array<{ stepId: string }> };
            }>;
            const active = rows.find((r) => r.status === 'Active');
            if (!active) {
              db.close();
              resolve('');
              return;
            }
            const stepId = active.recipeSnapshot.steps[0]?.stepId ?? 'step-1';
            active.timerStates = {
              'tmr-crash-e2e': {
                timerId: 'tmr-crash-e2e',
                taskId: stepId,
                label: 'Simmer karela',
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
    const timerCard = page.getByTestId('active-timer-card-tmr-crash-e2e');
    await expect(timerCard).toBeVisible();
    await expect(timerCard).toContainText('Simmer karela');
    await expect(timerCard).toContainText('03:05');
    await expect(timerCard).toContainText('Paused');
  });

  test('Offline active session and responsive zero-overflow verification across all five viewports (390x844, 768x1024, 1024x768, 1280x800, 1440x900)', async ({
    context,
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/recipes/cb-in-04100/cook?servings=2');
    await skipPrepIfVisible(page);
    await expect(page.getByRole('navigation', { name: 'Mobile navigation' })).toHaveCount(0);

    // Start a manual timer so both ladder + main + ActiveTimersPanel are tested at every viewport
    await page.getByTestId('start-step-timer-button').click();
    await expect(page.getByTestId('active-timers-panel')).toBeVisible();

    await context.setOffline(true);
    await expect(
      page.getByText("You're offline — your cooking session is saved locally."),
    ).toBeVisible();

    const viewports = [
      { width: 390, height: 844 },
      { width: 768, height: 1024 },
      { width: 1024, height: 768 },
      { width: 1280, height: 800 },
      { width: 1440, height: 900 },
    ] as const;

    for (const vp of viewports) {
      await page.setViewportSize(vp);
      expect(await hasHorizontalOverflow(page)).toBe(false);
    }

    await context.setOffline(false);
    await expect(
      page.getByText("You're offline — your cooking session is saved locally."),
    ).toHaveCount(0);
  });

  test('Pre-Stage-10 Change Three: Timer dismissal "Yes, Complete" marks only originating step, keeps other timers running, and preserves Undo', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/recipes/cb-in-04100/cook');
    await skipPrepIfVisible(page);

    // Start a 2-second timer on Step 1
    await page.getByLabel('Timer minutes').fill('0');
    await page.getByLabel('Timer seconds').fill('2');
    await page.getByLabel('Timer name').fill('Mix coffee');
    await page.getByTestId('start-step-timer-button').click();

    // Navigate to Step 2 and start an independent 3-minute timer
    await page.getByTestId('next-step-button').click();
    await expect(page.getByTestId('step-counter')).toHaveText('Step 2 of 8');
    await page.getByLabel('Timer minutes').fill('3');
    await page.getByLabel('Timer seconds').fill('0');
    await page.getByLabel('Timer name').fill('Simmer milk');
    await page.getByTestId('start-step-timer-button').click();

    // Wait for Step 1 timer to expire; Step 1 must NOT auto-complete
    await expect(page.getByTestId('timer-alert-stack')).toContainText('Mix coffee', {
      timeout: 6000,
    });
    await expect(page.getByTestId('chef-hat-progress-label')).toHaveText('0 of 8 completed');

    // Dismiss Step 1 timer -> "Did you complete this step?" -> click "Yes, Complete"
    await page.getByTestId('timer-alert-stack').getByRole('button', { name: 'Dismiss' }).click();
    const prompt = page.getByRole('dialog', { name: 'Did you complete this step?' });
    await expect(prompt).toBeVisible();
    await expect(prompt).toContainText('Step 1');
    await prompt.getByRole('button', { name: 'Yes, Complete' }).click();

    // ONLY Step 1 is marked completed; Step 2's timer keeps running untouched; recipe is NOT completed
    await expect(page.getByTestId('chef-hat-progress-label')).toHaveText('1 of 8 completed');
    await expect(page.getByTestId('ladder-step-1')).toHaveAttribute('data-step-state', 'completed');
    await expect(page.getByTestId('ladder-step-2')).not.toHaveAttribute(
      'data-step-state',
      'completed',
    );
    await expect(page.getByTestId('active-timers-panel')).toContainText('Simmer milk');
    await expect(page.getByTestId('active-timers-panel')).toContainText('Running');
    await expect(page.getByTestId('session-completed-view')).toHaveCount(0);

    // Undo completion on Step 1 still works cleanly
    await page.getByTestId('ladder-step-1').click();
    await page.getByTestId('undo-completion-button').click();
    await expect(page.getByTestId('chef-hat-progress-label')).toHaveText('0 of 8 completed');
    await expect(page.getByTestId('active-timers-panel')).toContainText('Simmer milk');
  });

  test('Pre-Stage-10 Change Four: Persistent full-width Active Cooking Session bottom bar across Explore, Settings, Cookbook, reload recovery, responsive viewports, and cleanup on abandonment', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });

    // No active session -> bar is hidden on Explore
    await page.goto('/');
    await expect(page.getByTestId('active-cooking-session-bar')).toHaveCount(0);
    await page.waitForLoadState('networkidle');

    // Start Cooking Instant Coffee (8 steps), finish Steps 1 & 2 (now Step 3 of 8), start a manual timer
    await page.goto('/recipes/cb-in-04100/cook');
    await skipPrepIfVisible(page);
    await expect(page.getByTestId('active-cooking-session-bar')).toHaveCount(0);

    await page.getByTestId('finish-step-button').click();
    await page.getByTestId('finish-step-button').click();
    await expect(page.getByTestId('step-counter')).toHaveText('Step 3 of 8');

    await page.getByLabel('Timer minutes').fill('5');
    await page.getByLabel('Timer name').fill('Froth milk');
    await page.getByTestId('start-step-timer-button').click();
    await expect(page.getByText('Saved locally')).toBeVisible();

    // Navigate away via top nav to Explore -> full-width bottom bar appears
    const desktopNav = page.getByRole('navigation', { name: 'Primary navigation' });
    await desktopNav.getByRole('link', { name: 'Explore' }).click();
    await expect(page).toHaveURL(/\/$/);

    const bar = page.getByTestId('active-cooking-session-bar');
    await expect(bar).toBeVisible();
    await expect(bar).toContainText('COOKING IN PROGRESS');
    await expect(page.getByTestId('active-cooking-bar-recipe-name')).toContainText(
      /Coffee Recipe With Instant Coffee Powder/i,
    );
    await expect(page.getByTestId('active-cooking-bar-step-progress')).toHaveText('Step 3 of 8');

    // Verify full-width geometry on Desktop (1440px)
    const desktopBox = await bar.boundingBox();
    expect(desktopBox).not.toBeNull();
    expect(desktopBox!.width).toBeGreaterThanOrEqual(1438);
    expect(await hasHorizontalOverflow(page)).toBe(false);

    // Navigate to Settings -> bar persists
    await page.getByRole('link', { name: 'Profile and Settings' }).click();
    await expect(page).toHaveURL(/\/settings$/);
    await expect(bar).toBeVisible();
    await expect(page.getByTestId('active-cooking-bar-step-progress')).toHaveText('Step 3 of 8');

    // Navigate to My Cookbook -> bar persists across Tablet (768x1024) and Mobile (390x844) without overlapping MobileBottomNav
    await desktopNav.getByRole('link', { name: 'My Cookbook' }).click();
    await expect(page).toHaveURL(/\/cookbook$/);
    await expect(bar).toBeVisible();

    await page.setViewportSize({ width: 768, height: 1024 });
    const tabletBox = await bar.boundingBox();
    expect(tabletBox).not.toBeNull();
    expect(tabletBox!.width).toBeGreaterThanOrEqual(766);
    expect(await hasHorizontalOverflow(page)).toBe(false);

    await page.setViewportSize({ width: 390, height: 844 });
    const mobileBarBox = await bar.boundingBox();
    const mobileNavBox = await page
      .getByRole('navigation', { name: 'Mobile navigation' })
      .boundingBox();
    expect(mobileBarBox).not.toBeNull();
    expect(mobileNavBox).not.toBeNull();
    expect(mobileBarBox!.width).toBeGreaterThanOrEqual(388);
    // Bar sits directly above MobileBottomNav with zero overlap
    expect(mobileBarBox!.y + mobileBarBox!.height).toBeLessThanOrEqual(mobileNavBox!.y + 1);
    expect(await hasHorizontalOverflow(page)).toBe(false);

    // Full browser reload on /cookbook recovers the active session bar cleanly
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.reload();
    await expect(page.getByRole('heading', { name: 'My Cookbook', level: 1 })).toBeVisible();
    await expect(page.getByTestId('active-cooking-session-bar')).toBeVisible();
    await expect(page.getByTestId('active-cooking-bar-step-progress')).toHaveText('Step 3 of 8');

    // Wait for page network idle before navigating so WebKit doesn't log aborted background fetches
    await page.waitForLoadState('networkidle');

    // Clicking the bar returns directly to the existing session without prep screen, preserving progress & timers
    await page.getByTestId('active-cooking-session-bar-link').click();
    await expect(page).toHaveURL(/\/recipes\/cb-in-04100\/cook\?sessionId=/);
    await expect(page.getByTestId('cooking-prep-screen')).toHaveCount(0);
    await expect(page.getByTestId('active-cooking-session-bar')).toHaveCount(0);
    await expect(page.getByTestId('step-counter')).toHaveText('Step 3 of 8');
    await expect(page.getByTestId('chef-hat-progress-label')).toHaveText('2 of 8 completed');
    await expect(page.getByTestId('active-timers-panel')).toContainText('Froth milk');

    // Abandon session via Exit Without Saving -> bar disappears everywhere with zero stale state
    await page.getByRole('button', { name: /Exit Cooking/i }).click();
    await page.getByRole('button', { name: 'Exit Without Saving' }).click();
    await expect(page).toHaveURL(/\/recipes\/cb-in-04100(?:\?servings=\d+)?$/);
    await expect(page.getByTestId('active-cooking-session-bar')).toHaveCount(0);

    await page.goto('/');
    await expect(page.getByTestId('active-cooking-session-bar')).toHaveCount(0);
    await page.waitForLoadState('networkidle');

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Completion safeguards: final step with unfinished earlier steps & concurrent running timers, Review vs Finish anyway, keyboard Escape, reload persistence, and mobile responsiveness', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/recipes/cb-in-04100/cook');
    await skipPrepIfVisible(page);

    // Leave Step 1 and Step 3 incomplete with concurrent running timers; complete Step 2
    await page.getByLabel('Timer minutes').fill('4');
    await page.getByLabel('Timer name').fill('Boil water');
    await page.getByTestId('start-step-timer-button').click();

    await page.getByTestId('ladder-step-2').click();
    await page.getByTestId('finish-step-button').click();

    await page.getByTestId('ladder-step-3').click();
    await page.getByLabel('Timer minutes').fill('3');
    await page.getByLabel('Timer name').fill('Dissolve coffee');
    await page.getByTestId('start-step-timer-button').click();

    // Complete steps 4..7 so ONLY Step 1 and Step 3 remain unfinished before Step 8 (final step)
    for (const stepNum of [4, 5, 6, 7]) {
      await page.getByTestId(`ladder-step-${stepNum}`).click();
      await page.getByTestId('finish-step-button').click();
    }

    // Navigate to final Step 8 and press Finish This Step -> MUST show Unfinished steps dialog
    await page.getByTestId('ladder-step-8').click();
    await expect(page.getByTestId('step-counter')).toHaveText('Step 8 of 8');
    await page.getByTestId('finish-step-button').click();

    const unfinishedDialog = page.getByRole('dialog', { name: 'Unfinished steps remaining' });
    await expect(unfinishedDialog).toBeVisible();
    await expect(unfinishedDialog.getByTestId('unfinished-step-item-1')).toContainText('Step 1');
    await expect(unfinishedDialog.getByTestId('unfinished-step-item-3')).toContainText('Step 3');
    await expect(unfinishedDialog.getByTestId('unfinished-steps-timers-warning')).toContainText(
      /2 active timers will be stopped/i,
    );
    await expect(page.getByTestId('session-completed-view')).toHaveCount(0);

    // Keyboard Escape closes dialog without completing or navigating away
    await page.keyboard.press('Escape');
    await expect(unfinishedDialog).toHaveCount(0);
    await expect(page.getByTestId('step-counter')).toHaveText('Step 8 of 8');

    // Reopen and choose "Review remaining steps" -> stays active, preserves timers, jumps to Step 1
    await page.getByTestId('finish-step-button').click();
    await expect(unfinishedDialog).toBeVisible();
    await unfinishedDialog.getByRole('button', { name: 'Review remaining steps' }).click();
    await expect(unfinishedDialog).toHaveCount(0);
    await expect(page.getByTestId('step-counter')).toHaveText('Step 1 of 8');
    await expect(page.getByTestId('active-timers-panel')).toContainText('Boil water');
    await expect(page.getByTestId('active-timers-panel')).toContainText('Dissolve coffee');

    // Mobile viewport (390x844): start a running timer on Step 8 too -> test sequential Case 4
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId('ladder-step-8').click();
    await page.getByLabel('Timer minutes').fill('2');
    await page.getByLabel('Timer name').fill('Garnish rest');
    await page.getByTestId('start-step-timer-button').click();
    await expect(page.getByText('Saved locally')).toBeVisible();

    // Press Finish This Step on Step 8 -> Dialog 1 (Step 8 running timer) opens cleanly with no overflow
    await page.getByTestId('finish-step-button').click();
    const step8TimerDialog = page.getByRole('dialog', { name: 'Timer still running for Step 8' });
    await expect(step8TimerDialog).toBeVisible();
    expect(await hasHorizontalOverflow(page)).toBe(false);

    // Confirm Finish Step -> removes ONLY Step 8's timer, keeps Steps 1 & 3 timers, transitions to Unfinished Steps
    await step8TimerDialog.getByRole('button', { name: 'Finish Step' }).click();
    await expect(step8TimerDialog).toHaveCount(0);
    await expect(unfinishedDialog).toBeVisible();
    expect(await hasHorizontalOverflow(page)).toBe(false);
    await expect(page.getByTestId('active-timers-panel')).not.toContainText('Garnish rest');
    await expect(page.getByTestId('active-timers-panel')).toContainText('Boil water');
    await expect(page.getByTestId('active-timers-panel')).toContainText('Dissolve coffee');

    // Confirm "Finish cooking anyway" -> completes session cleanly with zero duplicate dialogs & 1 history entry
    await unfinishedDialog.getByRole('button', { name: 'Finish cooking anyway' }).click();
    await expect(page.getByTestId('session-completed-view')).toBeVisible();
    await expect(
      page.getByRole('dialog', { name: 'Are you ready to finish cooking?' }),
    ).toHaveCount(0);
    await expect(page.getByText(/6 completed · 2 unfinished/i)).toBeVisible();

    await page.goto('/cookbook?tab=history');
    await expect(page.getByText(/Coffee Recipe With Instant Coffee Powder/i)).toHaveCount(1);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
