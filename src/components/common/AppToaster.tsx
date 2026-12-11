import { Toaster } from 'sonner';

/**
 * Bottom-positioned, safely stacking general feedback toaster (Blueprint §4.2, §10).
 * Cooking Studio timer completion alerts remain completely separate (Stage 7).
 */
export function AppToaster() {
  return (
    <Toaster
      position="bottom-center"
      theme="light"
      visibleToasts={3}
      closeButton
      offset="5.25rem"
      mobileOffset={{ bottom: '5.5rem', left: '1rem', right: '1rem' }}
      toastOptions={{
        style: {
          background: 'var(--color-surface-elevated)',
          color: 'var(--color-text-primary)',
          border: '1px solid var(--color-border-strong)',
          borderRadius: 'var(--radius-md)',
          boxShadow: 'var(--shadow-elevated)',
          fontFamily: 'var(--font-body)',
        },
        classNames: {
          actionButton:
            '!bg-[var(--color-accent-primary)] !text-[var(--color-text-on-accent)] !font-medium !rounded-[var(--radius-sm)]',
          cancelButton:
            '!bg-[var(--cb-beige-200)] !text-[var(--color-text-primary)] !rounded-[var(--radius-sm)]',
          success: '!border-[var(--color-status-success)]',
          warning: '!border-[var(--color-status-warning)]',
          error: '!border-[var(--color-status-danger)]',
        },
      }}
    />
  );
}
