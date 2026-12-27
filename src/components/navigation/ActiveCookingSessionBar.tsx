import { ChefHat, ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { Container } from '@/components/ui';
import type { ActiveCookingBarSummary } from '@/hooks/useActiveCookingSession';
import { cn } from '@/utils/cn';

export interface ActiveCookingSessionBarProps {
  readonly session: ActiveCookingBarSummary;
  readonly className?: string;
}

/**
 * Full-width persistent Active Cooking Session bottom bar (Locked Option A):
 * - Spans full viewport/application width across desktop, tablet, and mobile.
 * - Stacked directly above MobileBottomNav on mobile (<640px) and flush at bottom on >=640px.
 * - Navigates straight back to the existing Cooking Studio session (`?sessionId=...`) without
 *   restarting preparation countdown, resetting progress, or disturbing timers.
 */
export function ActiveCookingSessionBar({ session, className }: ActiveCookingSessionBarProps) {
  return (
    <aside
      aria-label="Active cooking session"
      data-testid="active-cooking-session-bar"
      className={cn(
        'pointer-events-auto w-full border-t border-[var(--cb-terracotta-500)]/45 bg-[var(--cb-brown-900)] text-[var(--cb-ivory-50)] shadow-[var(--shadow-elevated)] sm:pb-[env(safe-area-inset-bottom,0px)]',
        className,
      )}
    >
      <Link
        to={session.resumePath}
        data-testid="active-cooking-session-bar-link"
        aria-label={`Resume cooking ${session.recipeName}, ${session.stepProgressLabel}`}
        className="group block w-full text-[var(--cb-ivory-50)] no-underline transition-colors duration-[var(--motion-fast)] hover:bg-[#3a271e] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--cb-gold-200)] motion-reduce:transition-none"
      >
        <Container className="flex min-h-14 items-center justify-between gap-3 py-2 sm:min-h-16 sm:py-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span
              className="relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--cb-terracotta-500)] text-[var(--cb-ivory-50)] shadow-[var(--shadow-subtle)]"
              aria-hidden="true"
            >
              <ChefHat className="h-5 w-5" />
              <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-[var(--cb-gold-200)] ring-2 ring-[var(--cb-brown-900)]" />
            </span>

            <div className="min-w-0 flex-1">
              <p className="text-[11px] leading-tight font-semibold tracking-wider text-[var(--cb-gold-200)] uppercase">
                COOKING IN PROGRESS
              </p>
              <p
                data-testid="active-cooking-bar-recipe-name"
                className="truncate font-[family-name:var(--font-heading)] text-sm leading-snug font-semibold text-[var(--cb-ivory-50)] sm:text-base"
              >
                {session.recipeName}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <span
              data-testid="active-cooking-bar-step-progress"
              className="rounded-[var(--radius-pill)] border border-[var(--cb-gold-200)]/30 bg-white/10 px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-[var(--cb-ivory-50)] tabular-nums sm:px-3"
            >
              {session.stepProgressLabel}
            </span>

            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--cb-gold-200)] sm:text-sm">
              <span className="hidden sm:inline">Resume</span>
              <ChevronRight
                className="h-5 w-5 transition-transform duration-[var(--motion-fast)] group-hover:translate-x-0.5 motion-reduce:transition-none"
                aria-hidden="true"
              />
            </span>
          </div>
        </Container>
      </Link>
    </aside>
  );
}
