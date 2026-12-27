/**
 * Optional sessionStorage key allowing automated non-opening test fixtures to bypass
 * the 6-second opening cleanly without any test-environment detection in production code.
 * Normal browsing never sets this key, so genuine page refreshes at `/` replay cleanly.
 */
export const OPENING_BYPASS_SESSION_KEY = 'cb_opening_skip_v1' as const;

/**
 * Document-scoped lifecycle flag.
 * - Resets automatically to `false` on a fresh visit OR genuine browser refresh (`Cmd+R`/`F5`),
 *   allowing the opening animation to replay on homepage reloads.
 * - Persists as `true` across all internal SPA route navigations, deep-link entries,
 *   tab visibility changes, and bfcache restorations within the same document.
 */
let hasHandledDocumentOpening = false;

export function resetOpeningDocumentStateForTest(): void {
  hasHandledDocumentOpening = false;
}

export function isOpeningBypassedBySession(): boolean {
  if (typeof window === 'undefined') {
    return true;
  }
  try {
    return window.sessionStorage.getItem(OPENING_BYPASS_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

export function hasHandledOpeningInDocument(): boolean {
  return hasHandledDocumentOpening;
}

export function markOpeningHandledInDocument(): void {
  hasHandledDocumentOpening = true;
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Returns true ONLY when the document is genuinely active and visible to the user
 * (neither Chrome/Edge/Brave speculative prerendering nor loaded in a hidden background tab).
 */
export function isDocumentActiveAndVisible(): boolean {
  if (typeof document === 'undefined') {
    return false;
  }
  const doc = document as Document & { readonly prerendering?: boolean };
  if (doc.prerendering === true) {
    return false;
  }
  return document.visibilityState === 'visible';
}

/**
 * Pure (side-effect-free, React StrictMode safe) eligibility check for the current mount.
 * Returns true only when this document has not handled its opening yet, session bypass is
 * not set, reduced motion is off, and the entry route is `/`.
 */
export function evaluateOpeningEligibility(pathname: string): boolean {
  if (hasHandledDocumentOpening) {
    return false;
  }
  if (isOpeningBypassedBySession()) {
    return false;
  }
  if (prefersReducedMotion()) {
    return false;
  }
  return pathname === '/';
}
