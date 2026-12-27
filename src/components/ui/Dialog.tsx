import { useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useOverlayBehavior } from '@/hooks/useOverlayBehavior';
import { useVisualViewport } from '@/hooks/useVisualViewport';
import { cn } from '@/utils/cn';

export interface DialogProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  size?: 'sm' | 'md' | 'lg';
  closeOnBackdropClick?: boolean;
  closeOnEscape?: boolean;
  showCloseButton?: boolean;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<DialogProps['size']>, string> = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
};

/**
 * Accessible modal dialog (Blueprint §4.1, §4.2) with focus trap, Escape close,
 * focus restoration, and body scroll lock.
 */
export function Dialog({
  isOpen,
  onClose,
  title,
  description,
  size = 'md',
  closeOnBackdropClick = true,
  closeOnEscape = true,
  showCloseButton = true,
  footer,
  children,
  className,
}: DialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const visualViewport = useVisualViewport(isOpen);
  const isKeyboardOpen = Boolean(visualViewport?.isKeyboardOpen);

  useOverlayBehavior({
    isOpen,
    onClose,
    containerRef: panelRef,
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
      className={cn(
        'fixed inset-0 z-[var(--z-overlay)] flex justify-center p-4',
        isKeyboardOpen ? 'items-start pt-3 pb-2' : 'items-center',
      )}
      role="presentation"
    >
      <div
        aria-hidden="true"
        onClick={closeOnBackdropClick ? onClose : undefined}
        className="fixed inset-0 bg-[var(--color-backdrop)] backdrop-blur-[1px]"
      />

      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={cn(
          'relative z-10 flex w-full flex-col overflow-hidden rounded-[var(--radius-xl)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] shadow-[var(--shadow-elevated)] focus:outline-none',
          isKeyboardOpen ? 'max-h-[calc(100%-0.5rem)]' : 'max-h-[90dvh]',
          SIZE_CLASSES[size],
          className,
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--color-border-subtle)] px-6 py-4">
          <div className="space-y-1">
            <h2 id={titleId} className="text-xl font-semibold">
              {title}
            </h2>
            {description && (
              <p id={descriptionId} className="text-sm text-[var(--color-text-secondary)]">
                {description}
              </p>
            )}
          </div>

          {showCloseButton && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              className="inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-pill)] text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--cb-beige-200)] hover:text-[var(--color-text-primary)]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div
          data-overlay-scroll-body="true"
          className="flex-1 overflow-y-auto overscroll-contain px-6 py-4"
        >
          {children}
        </div>

        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[var(--color-border-subtle)] bg-[var(--cb-beige-100)] px-6 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
