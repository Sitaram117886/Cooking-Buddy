import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, RouterProvider, createMemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { useUnsavedChangesWarning } from '@/hooks/useUnsavedChangesWarning';
import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';
import { PageHeader } from './PageHeader';
import { PageSkeleton, RecipeCardSkeleton } from './Skeleton';
import { UnsavedChangesDialog } from './UnsavedChangesDialog';

function RetryPreservedInputHarness() {
  const [note, setNote] = useState('Add pinch of garam masala');
  const [failed, setFailed] = useState(true);

  return (
    <div>
      <input
        aria-label="Note draft"
        value={note}
        onChange={(event) => setNote(event.target.value)}
      />
      {failed ? (
        <ErrorState
          title="Save failed"
          message="Could not save your note right now."
          preservedInputNote="Your typed note is still preserved above."
          onRetry={() => setFailed(false)}
        />
      ) : (
        <p>Saved successfully</p>
      )}
    </div>
  );
}

function UnsavedEditorRoute() {
  const [draft, setDraft] = useState('');
  const warning = useUnsavedChangesWarning({ when: draft.length > 0 });

  return (
    <div>
      <h1>Editor</h1>
      <input
        aria-label="Draft field"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
      />
      <Link to="/other">Leave page</Link>
      <UnsavedChangesDialog
        isOpen={warning.isBlocked}
        onKeepEditing={warning.reset}
        onDiscard={warning.proceed}
      />
    </div>
  );
}

describe('Shared feedback states (Skeleton, EmptyState, ErrorState, UnsavedChanges)', () => {
  it('renders accessible loading skeletons and contextual empty states', () => {
    render(
      <div>
        <PageSkeleton label="Loading recipes" cardCount={2} />
        <RecipeCardSkeleton variant="compact" />
        <EmptyState
          title="No favourites yet"
          description="Save recipes you enjoy to find them quickly here."
          badge="Empty"
        />
      </div>,
    );

    const status = screen.getByRole('status', { name: 'Loading recipes' });
    expect(status).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('heading', { name: 'No favourites yet' })).toBeInTheDocument();
  });

  it('renders friendly ErrorState with retry while preserving user input', async () => {
    const user = userEvent.setup();
    render(<RetryPreservedInputHarness />);

    expect(screen.getByRole('alert')).toHaveTextContent('Could not save your note right now.');
    expect(screen.getByLabelText('Note draft')).toHaveValue('Add pinch of garam masala');

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('Saved successfully')).toBeInTheDocument();
    expect(screen.getByLabelText('Note draft')).toHaveValue('Add pinch of garam masala');
  });

  it('protects unsaved changes on both in-app navigation and browser beforeunload', async () => {
    const user = userEvent.setup();
    const memoryRouter = createMemoryRouter(
      [
        { path: '/', element: <UnsavedEditorRoute /> },
        { path: '/other', element: <h1>Other page</h1> },
      ],
      { initialEntries: ['/'] },
    );

    render(<RouterProvider router={memoryRouter} />);
    const input = screen.getByLabelText('Draft field');
    await user.type(input, 'Unsaved edits');

    // Browser refresh/close guard
    const beforeUnloadEvent = new Event('beforeunload', { cancelable: true });
    const preventSpy = vi.spyOn(beforeUnloadEvent, 'preventDefault');
    window.dispatchEvent(beforeUnloadEvent);
    expect(preventSpy).toHaveBeenCalled();

    // In-app navigation blocked -> caution dialog shown -> Keep editing preserves draft
    await user.click(screen.getByRole('link', { name: 'Leave page' }));
    expect(screen.getByRole('dialog', { name: 'Leave without saving?' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Keep editing' }));
    expect(screen.getByRole('heading', { name: 'Editor' })).toBeInTheDocument();
    expect(input).toHaveValue('Unsaved edits');

    // Leaving again and clicking Discard changes proceeds to target route
    await user.click(screen.getByRole('link', { name: 'Leave page' }));
    await user.click(screen.getByRole('button', { name: 'Discard changes' }));
    expect(await screen.findByRole('heading', { name: 'Other page' })).toBeInTheDocument();
  });

  it('renders PageHeader eyebrow with the WCAG AA high-contrast terracotta token', () => {
    render(<PageHeader eyebrow="Weekly overview" title="Meal Planner" />);
    const eyebrow = screen.getByText('Weekly overview');
    expect(eyebrow).toHaveClass('text-[var(--color-accent-primary-hover)]');
  });
});
