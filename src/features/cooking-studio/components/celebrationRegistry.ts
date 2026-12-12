const celebratedHistoryIds = new Set<string>();

export function hasCelebratedHistory(historyId: string): boolean {
  return celebratedHistoryIds.has(historyId);
}

export function markCelebratedHistory(historyId: string): void {
  celebratedHistoryIds.add(historyId);
}

/** Test-only helper to reset one-shot celebration tracking between isolated unit tests. */
export function resetCelebratedHistoryIdsForTests(): void {
  celebratedHistoryIds.clear();
}
