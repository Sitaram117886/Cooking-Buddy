import { useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { MoreVertical, Pencil, Trash2 } from 'lucide-react';

export interface ListCardMenuProps {
  readonly listName: string;
  readonly onRename: () => void;
  readonly onDelete: () => void;
}

/**
 * Accessible three-dot overflow menu (WAI-ARIA Menu Button) for Shopping List overview cards (SL-D8).
 * Exposes exclusively Rename and Delete, isolated from the card's stretched Link navigation.
 */
export function ListCardMenu({ listName, onRename, onDelete }: ListCardMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const menuId = useId();
  const focusTargetRef = useRef<'first' | 'last' | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    const target = focusTargetRef.current;
    focusTargetRef.current = null;
    if (target === 'first') {
      itemRefs.current[0]?.focus();
    } else if (target === 'last') {
      itemRefs.current[itemRefs.current.length - 1]?.focus();
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleTriggerClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    setIsOpen((prev) => !prev);
  };

  const handleTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      event.stopPropagation();
      focusTargetRef.current = 'first';
      setIsOpen(true);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      event.stopPropagation();
      focusTargetRef.current = 'last';
      setIsOpen(true);
    }
  };

  const handleMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const items = itemRefs.current.filter((el): el is HTMLButtonElement => el !== null);
    if (items.length === 0) return;

    const activeIndex = items.findIndex((el) => el === document.activeElement);

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      const nextIndex = activeIndex >= 0 ? (activeIndex + 1) % items.length : 0;
      items[nextIndex]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      const prevIndex = activeIndex > 0 ? activeIndex - 1 : items.length - 1;
      items[prevIndex]?.focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      items[0]?.focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      items[items.length - 1]?.focus();
    } else if (event.key === 'Tab') {
      setIsOpen(false);
    }
  };

  const handleSelectAction = (event: MouseEvent<HTMLButtonElement>, action: () => void) => {
    event.stopPropagation();
    setIsOpen(false);
    action();
  };

  return (
    <div ref={containerRef} className="relative z-10 shrink-0">
      <button
        ref={triggerRef}
        type="button"
        aria-label={`More actions for ${listName}`}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={isOpen ? menuId : undefined}
        onClick={handleTriggerClick}
        onKeyDown={handleTriggerKeyDown}
        className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-[var(--radius-pill)] text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--cb-beige-200)] hover:text-[var(--color-text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring)]"
      >
        <MoreVertical className="h-4 w-4" aria-hidden="true" />
      </button>

      {isOpen && (
        <div
          id={menuId}
          role="menu"
          tabIndex={-1}
          aria-label={`Actions for ${listName}`}
          onKeyDown={handleMenuKeyDown}
          className="absolute top-full right-0 z-30 mt-1 min-w-40 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] p-1 shadow-[var(--shadow-elevated)]"
        >
          <button
            ref={(el) => {
              itemRefs.current[0] = el;
            }}
            type="button"
            role="menuitem"
            onClick={(event) => handleSelectAction(event, onRename)}
            className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-[var(--radius-sm)] px-3 py-2 text-left text-sm font-medium text-[var(--color-text-primary)] transition-colors hover:bg-[var(--cb-beige-200)] focus-visible:bg-[var(--cb-beige-200)] focus-visible:outline-none"
          >
            <Pencil className="h-4 w-4 text-[var(--color-text-secondary)]" aria-hidden="true" />
            <span>Rename</span>
          </button>

          <button
            ref={(el) => {
              itemRefs.current[1] = el;
            }}
            type="button"
            role="menuitem"
            onClick={(event) => handleSelectAction(event, onDelete)}
            className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-[var(--radius-sm)] px-3 py-2 text-left text-sm font-medium text-[var(--color-status-danger)] transition-colors hover:bg-[var(--color-status-danger-soft)] focus-visible:bg-[var(--color-status-danger-soft)] focus-visible:outline-none"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>Delete</span>
          </button>
        </div>
      )}
    </div>
  );
}
