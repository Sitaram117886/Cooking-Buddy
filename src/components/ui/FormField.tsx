import { forwardRef, useId, type InputHTMLAttributes } from 'react';
import { cn } from '@/utils/cn';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { hasError = false, className, ...rest },
  ref,
) {
  return (
    <input
      ref={ref}
      aria-invalid={hasError || undefined}
      className={cn(
        'min-h-11 w-full rounded-[var(--radius-md)] border bg-[var(--color-surface-elevated)] px-3.5 py-2 text-base text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] transition-colors duration-[var(--motion-fast)] disabled:cursor-not-allowed disabled:opacity-60',
        hasError
          ? 'border-[var(--color-status-danger)] focus-visible:outline-[var(--color-status-danger)]'
          : 'border-[var(--color-border-strong)]',
        className,
      )}
      {...rest}
    />
  );
});

export interface FormFieldProps extends Omit<InputProps, 'hasError'> {
  label: string;
  helperText?: string;
  errorMessage?: string;
}

export const FormField = forwardRef<HTMLInputElement, FormFieldProps>(function FormField(
  { id, label, helperText, errorMessage, className, ...inputProps },
  ref,
) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const helperId = helperText ? `${fieldId}-helper` : undefined;
  const errorId = errorMessage ? `${fieldId}-error` : undefined;
  const describedBy = [errorId, helperId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={fieldId} className="text-sm font-medium text-[var(--color-text-primary)]">
        {label}
      </label>
      <Input
        ref={ref}
        id={fieldId}
        hasError={Boolean(errorMessage)}
        aria-describedby={describedBy}
        {...inputProps}
      />
      {errorMessage && (
        <p
          id={errorId}
          role="alert"
          className="text-sm font-medium text-[var(--color-status-danger)]"
        >
          {errorMessage}
        </p>
      )}
      {helperText && (
        <p id={helperId} className="text-sm text-[var(--color-text-muted)]">
          {helperText}
        </p>
      )}
    </div>
  );
});
