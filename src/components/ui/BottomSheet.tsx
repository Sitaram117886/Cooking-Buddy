import { useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useOverlayBehavior } from '@/hooks/useOverlayBehavior';
import { useVisualViewport } from '@/hooks/useVisualViewport';
import { cn } from '@/utils/cn';

export interface BottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  closeOnBackdropClick?: boolean;
  closeOnEscape?: boolean;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
}

/** Mobile bottom-anchored sheet (Blueprint §4.1) with safe-area padding and focus management. */
export function BottomSheet({
  isOpen,
  onClose,
  title,
  description,
  closeOnBackdropClick = true,
  closeOnEscape = true,
  footer,
  children,
  className,
}: BottomSheetProps) {
  const titleId = useId();
  const descriptionId = useId();
  const sheetRef = useRef<HTMLDivElement>(null);
  const visualViewport = useVisualViewport(isOpen);
  const isKeyboardOpen = Boolean(visualViewport?.isKeyboardOpen);

  useOverlayBehavior({
    isOpen,
    onClose,
    containerRef: sheetRef,
    closeOnEscape,
  });

  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  const mobileViewportStyle =
    isKeyboardOpen && visualViewport
      ? {
          top: `${visualViewport.offsetTop}px`,
          height: `${visualViewport.height}px`,
          bottom: 'auto' as const,
        }
      : undefined;

  return createPortal(
    <div
      style={mobileViewportStyle}
      className="fixed inset-0 z-[var(--z-overlay)] flex items-end justify-center"
      role="presentation"
    >
      <div
        aria-hidden="true"
        onClick={closeOnBackdropClick ? onClose : undefined}
        className="fixed inset-0 bg-[var(--color-backdrop)] backdrop-blur-[1px]"
      />

      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={cn(
          'cb-safe-bottom relative z-10 flex w-full max-w-2xl flex-col overflow-hidden rounded-t-[var(--radius-xl)] border-t border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] shadow-[var(--shadow-elevated)] focus:outline-none',
          isKeyboardOpen ? 'max-h-[calc(100%-0.5rem)]' : 'max-h-[85dvh]',
          className,
        )}
      >
        <div className="flex justify-center pt-2.5 pb-1" aria-hidden="true">
          <span className="h-1.5 w-10 rounded-[var(--radius-pill)] bg-[var(--cb-neutral-300)]" />
        </div>

        <div className="flex items-start justify-between gap-3 border-b border-[var(--color-border-subtle)] px-5 py-3">
          <div className="space-y-0.5">
            <h2 id={titleId} className="text-lg font-semibold">
              {title}
            </h2>
            {description && (
              <p id={descriptionId} className="text-sm text-[var(--color-text-secondary)]">
                {description}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close sheet"
            className="inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-pill)] text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--cb-beige-200)] hover:text-[var(--color-text-primary)]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div
          data-overlay-scroll-body="true"
          className="flex-1 overflow-y-auto overscroll-contain px-5 py-4"
        >
          {children}
        </div>

        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[var(--color-border-subtle)] bg-[var(--cb-beige-100)] px-5 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
