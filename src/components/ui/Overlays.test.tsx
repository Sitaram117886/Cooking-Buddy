import { useState } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { BottomSheet } from './BottomSheet';
import { Button } from './Button';
import { ConfirmDialog } from './ConfirmDialog';
import { Dialog } from './Dialog';
import { ResponsivePanel } from './ResponsivePanel';
import { SearchInput } from './SearchInput';
import { SidePanel } from './SidePanel';

function DialogHarness() {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <Button onClick={() => setOpen(true)}>Open modal</Button>
      <Dialog
        isOpen={open}
        onClose={() => setOpen(false)}
        title="Recipe options"
        description="Choose how to organize this recipe."
        footer={<Button onClick={() => setOpen(false)}>Done</Button>}
      >
        <input aria-label="Collection name" />
      </Dialog>
    </div>
  );
}

describe('Accessible overlays (Dialog, ConfirmDialog, SidePanel, BottomSheet, ResponsivePanel)', () => {
  it('traps Tab focus, locks body scroll, closes on Escape, and restores focus to trigger', async () => {
    const user = userEvent.setup();
    render(<DialogHarness />);

    const trigger = screen.getByRole('button', { name: 'Open modal' });
    trigger.focus();
    await user.click(trigger);

    const dialog = screen.getByRole('dialog', { name: 'Recipe options' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(document.body.style.overflow).toBe('hidden');

    // Focus moves inside dialog (Close button -> input -> Done button -> loops back)
    const closeBtn = screen.getByRole('button', { name: 'Close dialog' });
    const input = screen.getByLabelText('Collection name');
    const doneBtn = screen.getByRole('button', { name: 'Done' });
    expect(closeBtn).toHaveFocus();

    await user.tab();
    expect(input).toHaveFocus();
    await user.tab();
    expect(doneBtn).toHaveFocus();
    await user.tab();
    expect(closeBtn).toHaveFocus();

    // Shift+Tab wraps backward to last focusable element
    await user.tab({ shift: true });
    expect(doneBtn).toHaveFocus();

    // Escape closes and restores focus to trigger + restores body overflow
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(document.body.style.overflow).toBe('');
  });

  it('supports ConfirmDialog semantic tones and two-step destructive confirmation', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onClose = vi.fn();

    render(
      <ConfirmDialog
        isOpen
        onClose={onClose}
        onConfirm={onConfirm}
        tone="destructive"
        title="Reset all local data?"
        description="This removes all personal cookbook and planner data."
        confirmLabel="Continue reset"
        requireSecondConfirmation
        secondConfirmationTitle="Confirm permanent reset"
        secondConfirmLabel="Yes, erase everything"
      />,
    );

    // Step 1 click advances to Step 2 without calling onConfirm yet
    await user.click(screen.getByRole('button', { name: 'Continue reset' }));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Confirm permanent reset' })).toBeInTheDocument();

    // Step 2 click executes onConfirm
    await user.click(screen.getByRole('button', { name: 'Yes, erase everything' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('renders SidePanel, BottomSheet, and ResponsivePanel with accessible dialog semantics and Escape close', async () => {
    const user = userEvent.setup();
    const onCloseSide = vi.fn();
    const onCloseSheet = vi.fn();

    const { rerender } = render(
      <SidePanel isOpen onClose={onCloseSide} title="Ingredients panel">
        <p>Panel content</p>
      </SidePanel>,
    );
    expect(screen.getByRole('dialog', { name: 'Ingredients panel' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(onCloseSide).toHaveBeenCalledTimes(1);

    rerender(
      <BottomSheet isOpen onClose={onCloseSheet} title="Mobile ingredients">
        <p>Sheet content</p>
      </BottomSheet>,
    );
    expect(screen.getByRole('dialog', { name: 'Mobile ingredients' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(onCloseSheet).toHaveBeenCalledTimes(1);

    rerender(
      <ResponsivePanel
        isOpen
        onClose={onCloseSheet}
        title="Responsive drawer"
        forceVariant="bottom-sheet"
      >
        <p>Drawer body</p>
      </ResponsivePanel>,
    );
    expect(screen.getByRole('button', { name: 'Close sheet' })).toBeInTheDocument();

    rerender(
      <ResponsivePanel
        isOpen
        onClose={onCloseSide}
        title="Responsive drawer"
        forceVariant="side-panel"
      >
        <p>Drawer body</p>
      </ResponsivePanel>,
    );
    expect(screen.getByRole('button', { name: 'Close panel' })).toBeInTheDocument();
  });

  it('handles nested overlays with topmost Escape, isolated Tab trapping, and sequential focus restoration', async () => {
    function NestedOverlayHarness() {
      const [panelOpen, setPanelOpen] = useState(false);
      const [confirmOpen, setConfirmOpen] = useState(false);

      return (
        <div>
          <Button onClick={() => setPanelOpen(true)}>Open side panel</Button>
          <SidePanel isOpen={panelOpen} onClose={() => setPanelOpen(false)} title="Edit collection">
            <Button onClick={() => setConfirmOpen(true)}>Delete collection</Button>
          </SidePanel>
          <ConfirmDialog
            isOpen={confirmOpen}
            onClose={() => setConfirmOpen(false)}
            onConfirm={() => setConfirmOpen(false)}
            tone="destructive"
            title="Delete this collection?"
            description="Recipes inside will remain in the catalogue."
            confirmLabel="Delete"
          />
        </div>
      );
    }

    const user = userEvent.setup();
    render(<NestedOverlayHarness />);

    const pageTrigger = screen.getByRole('button', { name: 'Open side panel' });
    await user.click(pageTrigger);
    expect(screen.getByRole('dialog', { name: 'Edit collection' })).toBeInTheDocument();

    const innerTrigger = screen.getByRole('button', { name: 'Delete collection' });
    await user.click(innerTrigger);
    expect(screen.getByRole('dialog', { name: 'Delete this collection?' })).toBeInTheDocument();

    // Tabbing cycles strictly inside the topmost ConfirmDialog (never hijacked by SidePanel)
    const closeConfirmBtn = screen.getByRole('button', { name: 'Close dialog' });
    const cancelBtn = screen.getByRole('button', { name: 'Cancel' });
    const deleteBtn = screen.getByRole('button', { name: 'Delete' });
    expect(closeConfirmBtn).toHaveFocus();
    await user.tab();
    expect(cancelBtn).toHaveFocus();
    await user.tab();
    expect(deleteBtn).toHaveFocus();
    await user.tab();
    expect(closeConfirmBtn).toHaveFocus();

    // First Escape closes only the inner ConfirmDialog and restores focus to the SidePanel button
    await user.keyboard('{Escape}');
    expect(
      screen.queryByRole('dialog', { name: 'Delete this collection?' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Edit collection' })).toBeInTheDocument();
    expect(document.body.style.overflow).toBe('hidden');
    expect(innerTrigger).toHaveFocus();

    // Second Escape closes the outer SidePanel and restores focus to the original page trigger
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Edit collection' })).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe('');
    expect(pageTrigger).toHaveFocus();
  });

  it('clears a non-empty SearchInput on Escape without closing its enclosing overlay', async () => {
    function SearchInsidePanelHarness() {
      const [open, setOpen] = useState(true);
      const [query, setQuery] = useState('paneer');

      return (
        <SidePanel isOpen={open} onClose={() => setOpen(false)} title="Find recipe">
          <SearchInput variant="compact" value={query} onChange={setQuery} />
        </SidePanel>
      );
    }

    const user = userEvent.setup();
    render(<SearchInsidePanelHarness />);

    const searchbox = screen.getByRole('searchbox', { name: 'Search recipes' });
    await user.click(searchbox);
    expect(searchbox).toHaveValue('paneer');

    // First Escape clears the search field and keeps the SidePanel open
    await user.keyboard('{Escape}');
    expect(searchbox).toHaveValue('');
    expect(screen.getByRole('dialog', { name: 'Find recipe' })).toBeInTheDocument();

    // Second Escape on empty search field closes the SidePanel
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Find recipe' })).not.toBeInTheDocument();
  });

  it('preserves Step 2 and blocks dismissal while ConfirmDialog isConfirming is true', async () => {
    let resolveConfirm!: () => void;
    const onCloseSpy = vi.fn();

    function AsyncResetHarness() {
      const [open, setOpen] = useState(true);
      const [confirming, setConfirming] = useState(false);

      const handleConfirm = async () => {
        setConfirming(true);
        await new Promise<void>((resolve) => {
          resolveConfirm = resolve;
        });
        setConfirming(false);
        setOpen(false);
      };

      const handleClose = () => {
        onCloseSpy();
        setOpen(false);
      };

      return (
        <div>
          <Button onClick={() => setOpen(true)}>Reopen reset</Button>
          <ConfirmDialog
            isOpen={open}
            onClose={handleClose}
            onConfirm={handleConfirm}
            isConfirming={confirming}
            tone="destructive"
            title="Reset all local data?"
            description="Step 1 warning."
            confirmLabel="Continue reset"
            requireSecondConfirmation
            secondConfirmationTitle="Confirm permanent reset"
            secondConfirmLabel="Yes, erase everything"
          />
        </div>
      );
    }

    const user = userEvent.setup();
    render(<AsyncResetHarness />);

    await user.click(screen.getByRole('button', { name: 'Continue reset' }));
    expect(screen.getByRole('heading', { name: 'Confirm permanent reset' })).toBeInTheDocument();

    // Start async Step 2 confirmation
    await user.click(screen.getByRole('button', { name: 'Yes, erase everything' }));

    // Remains on Step 2 (no premature flip to Step 1), Cancel disabled, Close button hidden
    expect(screen.getByRole('heading', { name: 'Confirm permanent reset' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Close dialog' })).not.toBeInTheDocument();

    // Escape and backdrop clicks must not dismiss while confirming
    await user.keyboard('{Escape}');
    const backdrop = document.querySelector('[aria-hidden="true"].fixed.inset-0');
    expect(backdrop).not.toBeNull();
    await user.click(backdrop!);
    expect(onCloseSpy).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Confirm permanent reset' })).toBeInTheDocument();

    // Complete async confirmation -> dialog closes; reopening starts fresh at Step 1
    resolveConfirm();
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Reopen reset' }));
    expect(screen.getByRole('heading', { name: 'Reset all local data?' })).toBeInTheDocument();
  });
});
