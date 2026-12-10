import { describe, expect, it } from 'vitest';
import { cn } from './cn';

describe('cn', () => {
  it('merges conditional class names cleanly', () => {
    const isHidden = false;
    expect(cn('px-4', isHidden && 'hidden', 'py-2')).toBe('px-4 py-2');
  });

  it('resolves conflicting Tailwind utilities with the latest value', () => {
    expect(cn('px-4 py-2', 'px-6')).toBe('py-2 px-6');
  });
});
