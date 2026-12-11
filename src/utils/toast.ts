import { toast, type ExternalToast } from 'sonner';

/**
 * General user-feedback toast helpers backed by Sonner (Blueprint §4.2, §10).
 * Cooking Studio timer alerts are intentionally kept separate and use custom alerts in Stage 7.
 */

export interface ToastOptions {
  description?: string;
  duration?: number;
  id?: string | number;
}

export interface UndoToastOptions extends ToastOptions {
  undoLabel?: string;
  onUndo: () => void | Promise<void>;
}

const DEFAULT_SUCCESS_DURATION_MS = 4000;
const DEFAULT_WARNING_DURATION_MS = 5000;
const DEFAULT_ERROR_DURATION_MS = 6000;
const DEFAULT_UNDO_DURATION_MS = 6000;

function toSonnerOptions(
  options: ToastOptions | undefined,
  defaultDuration: number,
): ExternalToast {
  return {
    description: options?.description,
    duration: options?.duration ?? defaultDuration,
    id: options?.id,
  };
}

export function showSuccessToast(message: string, options?: ToastOptions): string | number {
  return toast.success(message, toSonnerOptions(options, DEFAULT_SUCCESS_DURATION_MS));
}

export function showWarningToast(message: string, options?: ToastOptions): string | number {
  return toast.warning(message, toSonnerOptions(options, DEFAULT_WARNING_DURATION_MS));
}

export function showErrorToast(message: string, options?: ToastOptions): string | number {
  return toast.error(message, toSonnerOptions(options, DEFAULT_ERROR_DURATION_MS));
}

export function showUndoToast(message: string, options: UndoToastOptions): string | number {
  return toast(message, {
    ...toSonnerOptions(options, DEFAULT_UNDO_DURATION_MS),
    action: {
      label: options.undoLabel ?? 'Undo',
      onClick: () => {
        void options.onUndo();
      },
    },
  });
}

export function dismissToast(toastId?: string | number): void {
  toast.dismiss(toastId);
}

export function dismissAllToasts(): void {
  toast.dismiss();
}
