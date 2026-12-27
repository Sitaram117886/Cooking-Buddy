import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { useDatabaseContext } from '@/app/providers/databaseContext';
import { buildCookingStudioPath } from '@/constants/routes';
import { createCookingSessionsRepository, type CookingSessionRecord } from '@/database';
import { normalizeSessionToInstructionModel } from '@/services/cooking/instructionEngine';

export interface ActiveCookingBarSummary {
  readonly sessionId: string;
  readonly recipeId: string;
  readonly recipeName: string;
  readonly currentStepNumber: number;
  readonly totalSteps: number;
  readonly stepProgressLabel: string;
  readonly resumePath: string;
}

/**
 * Pure helper deriving display metadata for the persistent Active Cooking Session bar
 * directly from the persisted `CookingSessionRecord` (zero duplicated session state).
 */
export function buildActiveCookingBarSummary(
  session: CookingSessionRecord | null,
): ActiveCookingBarSummary | null {
  if (!session || session.status !== 'Active' || session.deletedAt !== null) {
    return null;
  }

  try {
    const normalized = normalizeSessionToInstructionModel(session);
    const totalSteps = normalized.orderedSteps.length;
    if (totalSteps === 0) {
      return null;
    }

    const currentIdx = normalized.orderedSteps.findIndex(
      (s) => s.stepId === normalized.currentStepId,
    );
    const currentStepNumber = currentIdx >= 0 ? currentIdx + 1 : 1;

    return {
      sessionId: session.sessionId,
      recipeId: session.recipeId,
      recipeName: session.recipeSnapshot.name,
      currentStepNumber,
      totalSteps,
      stepProgressLabel: `Step ${currentStepNumber} of ${totalSteps}`,
      resumePath: buildCookingStudioPath(session.recipeId, { sessionId: session.sessionId }),
    };
  } catch {
    // Never crash shell layout if a stored session snapshot is corrupted.
    return null;
  }
}

/**
 * Read-only hook observing the single authoritative `cookingSessions` table in IndexedDB.
 * Refreshes automatically on app startup / reload, route transitions, same-tab commits,
 * and cross-tab BroadcastChannel events without creating a second active-session store.
 */
export function useActiveCookingSession(): ActiveCookingBarSummary | null {
  const { database, notifier, isReady } = useDatabaseContext();
  const location = useLocation();
  const sessionsRepo = useMemo(
    () => createCookingSessionsRepository(database, notifier),
    [database, notifier],
  );

  const [activeSession, setActiveSession] = useState<CookingSessionRecord | null>(null);
  const requestIdRef = useRef(0);

  const loadActiveSession = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    try {
      const next = await sessionsRepo.getMostRecentActiveSession();
      if (requestId !== requestIdRef.current) {
        return;
      }
      setActiveSession((prev) => {
        if (prev === null && next === null) {
          return prev;
        }
        if (
          prev !== null &&
          next !== null &&
          prev.sessionId === next.sessionId &&
          prev.revision === next.revision &&
          prev.currentTaskId === next.currentTaskId &&
          prev.lastUpdatedAt === next.lastUpdatedAt
        ) {
          return prev;
        }
        return next;
      });
    } catch {
      if (requestId !== requestIdRef.current) {
        return;
      }
      setActiveSession((prev) => (prev === null ? prev : null));
    }
  }, [sessionsRepo]);

  useEffect(() => {
    if (!isReady) {
      return;
    }

    let cancelled = false;
    const refresh = () => {
      if (!cancelled) {
        void loadActiveSession();
      }
    };

    refresh();

    const handleDbEvent = (event: { table: string }) => {
      if (event.table === 'cookingSessions' || event.table === 'recentlyDeleted') {
        refresh();
      }
    };

    const unsubRemote = notifier.subscribe(handleDbEvent);
    const unsubLocal = notifier.subscribeLocal(handleDbEvent);

    return () => {
      cancelled = true;
      requestIdRef.current += 1;
      unsubRemote();
      unsubLocal();
    };
  }, [isReady, loadActiveSession, location.pathname, location.search, notifier]);

  return useMemo(() => buildActiveCookingBarSummary(activeSession), [activeSession]);
}
