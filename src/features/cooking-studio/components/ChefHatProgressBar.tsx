import type { SessionProgressSummary } from '@/services/cooking';

export interface ChefHatProgressBarProps {
  readonly progress: SessionProgressSummary;
  /** Optional separate reading cue for single-task multi-step recipes (never inflates %!). */
  readonly singleTaskInstructionProgress?: {
    readonly current: number;
    readonly total: number;
  } | null;
}

/**
 * Distinctive Cooking Buddy Chef-Hat Cooking Progress Indicator (Stage 7 UX Spec §7, S7-UX-D1 Option C):
 * - Thicker substantial horizontal track with warm golden completed trail.
 * - Separate muted trailing segment for skipped tasks (never silently inflating completed %).
 * - Custom inline SVG chef-hat pointer smoothly tracking the completed progress frontier.
 * - Single-task recipes remain at 0% until explicitly completed (instruction position shown separately).
 * - Never driven by elapsed timer duration.
 */
export function ChefHatProgressBar({
  progress,
  singleTaskInstructionProgress,
}: ChefHatProgressBarProps) {
  const completedPercent = Math.max(0, Math.min(100, progress.completedPercent));
  const skippedPercent = Math.max(0, Math.min(100 - completedPercent, progress.skippedPercent));

  const labelText =
    progress.skippedCount > 0
      ? `${progress.completedCount} of ${progress.totalTasks} completed (${progress.skippedCount} skipped)`
      : `${progress.completedCount} of ${progress.totalTasks} completed`;

  const valueText =
    progress.skippedCount > 0
      ? `${progress.completedCount} of ${progress.totalTasks} tasks completed, ${progress.skippedCount} skipped (${completedPercent}%)`
      : `${progress.completedCount} of ${progress.totalTasks} tasks completed (${completedPercent}%)`;

  return (
    <div className="mt-4 space-y-2" data-testid="chef-hat-progress">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-[var(--color-text-secondary)]">
        <div className="flex flex-wrap items-center gap-2">
          <span
            data-testid="chef-hat-progress-label"
            className="font-semibold text-[var(--color-text-primary)]"
          >
            {labelText}
          </span>
          {singleTaskInstructionProgress && singleTaskInstructionProgress.total > 1 && (
            <span
              data-testid="single-task-instruction-cue"
              className="rounded-[var(--radius-pill)] border border-[var(--color-border-subtle)] bg-[var(--cb-cream-100)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--color-text-secondary)]"
            >
              Instruction {singleTaskInstructionProgress.current} of{' '}
              {singleTaskInstructionProgress.total}
            </span>
          )}
        </div>
        <span
          data-testid="chef-hat-progress-percent"
          className="font-semibold tabular-nums text-[var(--cb-terracotta-700)]"
        >
          {completedPercent}%
        </span>
      </div>

      {/* Thicker substantial track + warm golden trail + distinct muted skipped segment + chef-hat pointer */}
      <div className="relative flex items-center py-2.5">
        <div
          role="progressbar"
          aria-label="Cooking session progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={completedPercent}
          aria-valuetext={valueText}
          className="relative flex h-4 w-full overflow-hidden rounded-full border border-[var(--color-border-subtle)] bg-[var(--cb-beige-200)] shadow-inner"
        >
          {/* Warm golden completed progress trail */}
          <div
            data-testid="chef-hat-completed-trail"
            className="h-full transition-[width] duration-300 ease-out motion-reduce:transition-none"
            style={{
              width: `${completedPercent}%`,
              background:
                'linear-gradient(90deg, var(--cb-progress-gold-start) 0%, var(--cb-progress-gold-end) 100%)',
            }}
          />

          {/* Separate muted segment for skipped tasks (never golden!) */}
          {skippedPercent > 0 && (
            <div
              data-testid="chef-hat-skipped-segment"
              className="h-full border-l border-white/60 bg-[var(--cb-neutral-300,#cbd5e1)] transition-[width] duration-300 ease-out motion-reduce:transition-none"
              style={{
                width: `${skippedPercent}%`,
                backgroundImage:
                  'repeating-linear-gradient(45deg, transparent, transparent 4px, rgba(255,255,255,0.45) 4px, rgba(255,255,255,0.45) 8px)',
              }}
            />
          )}
        </div>

        {/* Custom SVG Chef-Hat Pointer positioned cleanly along the golden completed frontier */}
        <div
          data-testid="chef-hat-pointer"
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-[var(--cb-progress-gold-start)] bg-[var(--cb-cream-100)] shadow-[var(--shadow-subtle)] transition-[left] duration-300 ease-out motion-reduce:transition-none"
          style={{
            left: `clamp(18px, ${completedPercent}%, calc(100% - 18px))`,
          }}
        >
          <svg
            viewBox="0 0 32 32"
            className="h-6 w-6"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            {/* Chef toque puffs */}
            <path
              d="M9.5 19.5V16.8C7.1 16.5 5.5 14.5 5.5 12.1C5.5 9.6 7.5 7.7 10 7.7C10.5 7.7 11 7.8 11.4 7.9C12.3 5.9 14.1 4.6 16.2 4.6C18.3 4.6 20.1 5.9 21 7.9C21.4 7.8 21.8 7.7 22.3 7.7C24.7 7.7 26.6 9.6 26.6 12.1C26.6 14.5 24.9 16.5 22.5 16.8V19.5H9.5Z"
              fill="#FFFFFF"
              stroke="#9A5B13"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            {/* Pleat lines */}
            <path
              d="M13 12.2V16.5M16.1 11.4V16.5M19.2 12.2V16.5"
              stroke="#D99A2B"
              strokeWidth="1.3"
              strokeLinecap="round"
            />
            {/* Golden hat band */}
            <rect
              x="9.2"
              y="19.3"
              width="13.6"
              height="4.8"
              rx="1.6"
              fill="#F0B84B"
              stroke="#9A5B13"
              strokeWidth="1.5"
            />
          </svg>
        </div>
      </div>
    </div>
  );
}
