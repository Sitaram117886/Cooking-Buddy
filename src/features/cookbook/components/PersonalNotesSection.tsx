import { useState, type FormEvent } from 'react';
import { AlertCircle, Pencil, Plus, StickyNote, Trash2 } from 'lucide-react';
import { Link } from 'react-router';
import { EmptyState, UnsavedChangesDialog } from '@/components/common';
import { Badge, Button, Dialog, Surface } from '@/components/ui';
import { buildRecipeDetailsPath } from '@/constants/routes';
import { TEXT_LIMITS, type PersonalNoteRecord } from '@/database';
import type { DiscoverySearchEngine } from '@/services/search';
import type { CatalogueRecipeSummary } from '@/types/catalogue';
import type { CookbookMutationResult, PersonalNoteGroup } from '../hooks/useCookbookData';
import { RecipePickerDialog } from './RecipePickerDialog';

export interface PersonalNotesSectionProps {
  readonly noteGroups: readonly PersonalNoteGroup[];
  readonly totalNoteCount: number;
  readonly recipeById: ReadonlyMap<string, CatalogueRecipeSummary>;
  readonly engine: DiscoverySearchEngine | null;
  readonly onCreateNote: (
    recipeId: string,
    content: string,
  ) => Promise<CookbookMutationResult<PersonalNoteRecord>>;
  readonly onUpdateNote: (
    noteId: string,
    expectedRevision: number,
    content: string,
  ) => Promise<CookbookMutationResult<PersonalNoteRecord>>;
  readonly onDeleteNote: (
    noteId: string,
    expectedRevision: number,
  ) => Promise<CookbookMutationResult>;
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

/**
 * Personal Notes tab panel inside My Cookbook (S8-D5; Blueprint §5.5, §13.1, §14.2, D05):
 * - Grouped by recipe, sorted by each recipe's newest active note `updatedAt` descending.
 * - Top-level Add Note with recipe picker + inline add/edit/delete + Undo per recipe group.
 * - Strictly plain-text rendering only (XSS-safe) and strictly separate from Cooking Studio sessionNotes.
 */
export function PersonalNotesSection({
  noteGroups,
  totalNoteCount,
  recipeById,
  engine,
  onCreateNote,
  onUpdateNote,
  onDeleteNote,
}: PersonalNotesSectionProps) {
  // Top-level Add Note flow (picker -> composer modal)
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [composerRecipe, setComposerRecipe] = useState<CatalogueRecipeSummary | null>(null);
  const [composerText, setComposerText] = useState('');
  const [composerError, setComposerError] = useState<string | null>(null);
  const [isSavingComposer, setIsSavingComposer] = useState(false);
  const [showDiscardComposer, setShowDiscardComposer] = useState(false);

  // Per-group inline add form
  const [inlineAddRecipeId, setInlineAddRecipeId] = useState<string | null>(null);
  const [inlineAddText, setInlineAddText] = useState('');
  const [inlineAddError, setInlineAddError] = useState<string | null>(null);
  const [isSavingInlineAdd, setIsSavingInlineAdd] = useState(false);

  // Inline edit state
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingRevision, setEditingRevision] = useState(1);
  const [editingOriginal, setEditingOriginal] = useState('');
  const [editingText, setEditingText] = useState('');
  const [editingError, setEditingError] = useState<string | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [pendingActionAfterDiscard, setPendingActionAfterDiscard] = useState<(() => void) | null>(
    null,
  );

  const hasDirtyInlineDraft =
    (inlineAddRecipeId !== null && inlineAddText.trim().length > 0) ||
    (editingNoteId !== null && editingText.trim() !== editingOriginal.trim());

  const clearInlineDrafts = () => {
    setInlineAddRecipeId(null);
    setInlineAddText('');
    setInlineAddError(null);
    setEditingNoteId(null);
    setEditingText('');
    setEditingOriginal('');
    setEditingError(null);
  };

  const guardInlineAction = (action: () => void) => {
    if (hasDirtyInlineDraft) {
      setPendingActionAfterDiscard(() => action);
      return;
    }
    action();
  };

  const handleCloseComposer = () => {
    if (isSavingComposer) return;
    if (composerText.trim().length > 0) {
      setShowDiscardComposer(true);
      return;
    }
    setComposerRecipe(null);
    setComposerText('');
    setComposerError(null);
  };

  const handleComposerSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!composerRecipe) return;
    const trimmed = composerText.trim();
    if (!trimmed) {
      setComposerError('Please enter a note before saving.');
      return;
    }
    if (trimmed.length > TEXT_LIMITS.personalNoteContent) {
      setComposerError(`Note must be at most ${TEXT_LIMITS.personalNoteContent} characters.`);
      return;
    }

    setComposerError(null);
    setIsSavingComposer(true);
    try {
      const res = await onCreateNote(composerRecipe.recipeId, trimmed);
      if (res.ok) {
        setComposerRecipe(null);
        setComposerText('');
      } else {
        setComposerError(res.error ?? 'Could not save note.');
      }
    } finally {
      setIsSavingComposer(false);
    }
  };

  const handleInlineAddSubmit = async (event: FormEvent, recipeId: string) => {
    event.preventDefault();
    const trimmed = inlineAddText.trim();
    if (!trimmed) {
      setInlineAddError('Please enter a note before saving.');
      return;
    }
    if (trimmed.length > TEXT_LIMITS.personalNoteContent) {
      setInlineAddError(`Note must be at most ${TEXT_LIMITS.personalNoteContent} characters.`);
      return;
    }

    setInlineAddError(null);
    setIsSavingInlineAdd(true);
    try {
      const res = await onCreateNote(recipeId, trimmed);
      if (res.ok) {
        setInlineAddRecipeId(null);
        setInlineAddText('');
      } else {
        setInlineAddError(res.error ?? 'Could not save note.');
      }
    } finally {
      setIsSavingInlineAdd(false);
    }
  };

  const handleSaveEdit = async (noteId: string) => {
    const trimmed = editingText.trim();
    if (!trimmed) {
      setEditingError('Note text cannot be empty.');
      return;
    }
    if (trimmed.length > TEXT_LIMITS.personalNoteContent) {
      setEditingError(`Note must be at most ${TEXT_LIMITS.personalNoteContent} characters.`);
      return;
    }

    setEditingError(null);
    setIsSavingEdit(true);
    try {
      const res = await onUpdateNote(noteId, editingRevision, trimmed);
      if (res.ok) {
        setEditingNoteId(null);
        setEditingText('');
        setEditingOriginal('');
      } else {
        setEditingError(res.error ?? 'Could not update note.');
      }
    } finally {
      setIsSavingEdit(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-[family-name:var(--font-heading)] text-xl font-semibold text-[var(--color-text-primary)]">
            Personal Recipe Notes ({totalNoteCount})
          </h2>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Private plain-text notes grouped by recipe and synced with Recipe Details. Cooking
            Studio session notes are kept separately under History.
          </p>
        </div>

        <Button
          type="button"
          variant="primary"
          onClick={() => guardInlineAction(() => setIsPickerOpen(true))}
          className="gap-2"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add Note</span>
        </Button>
      </div>

      {noteGroups.length === 0 ? (
        <EmptyState
          icon={<StickyNote className="h-6 w-6" aria-hidden="true" />}
          title="No personal notes yet"
          description="Keep seasoning tweaks, spice-level reminders, or family serving ideas attached to any recipe."
          action={
            <Button
              type="button"
              variant="primary"
              onClick={() => setIsPickerOpen(true)}
              className="gap-2"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add Your First Note</span>
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {noteGroups.map((group) => {
            const recipe = recipeById.get(group.recipeId);
            const detailPath = buildRecipeDetailsPath(group.recipeId);
            const isAddingHere = inlineAddRecipeId === group.recipeId;

            return (
              <Surface
                key={group.recipeId}
                variant="card"
                padding="md"
                radius="lg"
                className="space-y-4"
                data-testid={`note-group-${group.recipeId}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border-subtle)] pb-3">
                  <div className="min-w-0 space-y-1">
                    {recipe ? (
                      <>
                        <h3 className="font-[family-name:var(--font-heading)] text-lg font-semibold">
                          <Link
                            to={detailPath}
                            className="text-[var(--color-text-primary)] no-underline hover:text-[var(--color-accent-primary)] hover:underline"
                          >
                            {recipe.name}
                          </Link>
                        </h3>
                        <p className="text-xs text-[var(--color-text-secondary)]">
                          {recipe.cuisineDisplay} · {group.notes.length}{' '}
                          {group.notes.length === 1 ? 'note' : 'notes'}
                        </p>
                      </>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <AlertCircle
                          className="h-4 w-4 text-[var(--color-status-warning)]"
                          aria-hidden="true"
                        />
                        <h3 className="font-[family-name:var(--font-heading)] text-lg font-semibold">
                          <Link
                            to={detailPath}
                            className="text-[var(--color-text-primary)] no-underline hover:underline"
                          >
                            Recipe Unavailable
                          </Link>
                        </h3>
                        <Badge tone="warning">ID: {group.recipeId}</Badge>
                      </div>
                    )}
                  </div>

                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      guardInlineAction(() => {
                        clearInlineDrafts();
                        setInlineAddRecipeId(group.recipeId);
                      })
                    }
                    className="gap-1.5"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add note</span>
                  </Button>
                </div>

                {isAddingHere && (
                  <form
                    onSubmit={(e) => {
                      void handleInlineAddSubmit(e, group.recipeId);
                    }}
                    className="space-y-2.5 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--cb-cream-100)] p-3.5"
                    noValidate
                  >
                    <label
                      htmlFor={`inline-note-${group.recipeId}`}
                      className="block text-sm font-semibold text-[var(--color-text-primary)]"
                    >
                      New note for {recipe ? recipe.name : `Recipe ${group.recipeId}`}
                    </label>
                    <textarea
                      id={`inline-note-${group.recipeId}`}
                      rows={3}
                      value={inlineAddText}
                      maxLength={TEXT_LIMITS.personalNoteContent}
                      disabled={isSavingInlineAdd}
                      onChange={(e) => {
                        setInlineAddText(e.target.value);
                        if (inlineAddError) setInlineAddError(null);
                      }}
                      placeholder="Write a plain-text cooking note…"
                      className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] px-3 py-2 text-sm text-[var(--color-text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring)]"
                    />
                    {inlineAddError && (
                      <p
                        role="alert"
                        className="text-xs font-medium text-[var(--color-status-danger)]"
                      >
                        {inlineAddError}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-[var(--color-text-muted)]">
                        {inlineAddText.length.toLocaleString()} /{' '}
                        {TEXT_LIMITS.personalNoteContent.toLocaleString()}
                      </span>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={isSavingInlineAdd}
                          onClick={() => guardInlineAction(clearInlineDrafts)}
                        >
                          Cancel
                        </Button>
                        <Button
                          type="submit"
                          variant="primary"
                          size="sm"
                          isLoading={isSavingInlineAdd}
                        >
                          Save Note
                        </Button>
                      </div>
                    </div>
                  </form>
                )}

                <ul className="space-y-3">
                  {group.notes.map((note) => {
                    const isEditing = editingNoteId === note.noteId;
                    const wasEdited = note.updatedAt !== note.createdAt;

                    return (
                      <li
                        key={note.noteId}
                        className="rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-cream-100)] p-3.5"
                      >
                        {isEditing ? (
                          <div className="space-y-2.5">
                            <label
                              htmlFor={`edit-cookbook-note-${note.noteId}`}
                              className="sr-only"
                            >
                              Edit personal note
                            </label>
                            <textarea
                              id={`edit-cookbook-note-${note.noteId}`}
                              rows={3}
                              value={editingText}
                              maxLength={TEXT_LIMITS.personalNoteContent}
                              disabled={isSavingEdit}
                              onChange={(e) => {
                                setEditingText(e.target.value);
                                if (editingError) setEditingError(null);
                              }}
                              className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] px-3 py-2 text-sm text-[var(--color-text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring)]"
                            />
                            {editingError && (
                              <p
                                role="alert"
                                className="text-xs font-medium text-[var(--color-status-danger)]"
                              >
                                {editingError}
                              </p>
                            )}
                            <div className="flex flex-wrap items-center gap-2">
                              <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                isLoading={isSavingEdit}
                                onClick={() => {
                                  void handleSaveEdit(note.noteId);
                                }}
                              >
                                Save Changes
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={isSavingEdit}
                                onClick={() => guardInlineAction(clearInlineDrafts)}
                              >
                                Cancel
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {/* Strictly plain-text rendering only (Blueprint §14.2) */}
                            <p className="text-sm leading-relaxed break-words whitespace-pre-wrap text-[var(--color-text-primary)]">
                              {note.content}
                            </p>
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[var(--color-text-muted)]">
                              <span>
                                {wasEdited
                                  ? `Updated ${formatTimestamp(note.updatedAt)} (Created ${formatTimestamp(note.createdAt)})`
                                  : `Created ${formatTimestamp(note.createdAt)}`}
                              </span>
                              <div className="flex items-center gap-1">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  aria-label="Edit personal note"
                                  onClick={() =>
                                    guardInlineAction(() => {
                                      clearInlineDrafts();
                                      setEditingNoteId(note.noteId);
                                      setEditingRevision(note.revision);
                                      setEditingOriginal(note.content);
                                      setEditingText(note.content);
                                    })
                                  }
                                  className="min-h-11 gap-1 px-3"
                                >
                                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Edit</span>
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  aria-label="Delete personal note"
                                  onClick={() => {
                                    void onDeleteNote(note.noteId, note.revision);
                                  }}
                                  className="min-h-11 gap-1 px-3 text-[var(--color-status-danger)] hover:bg-[var(--color-status-danger-soft)]"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Delete</span>
                                </Button>
                              </div>
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </Surface>
            );
          })}
        </div>
      )}

      {/* Top-level recipe picker for Add Note */}
      <RecipePickerDialog
        isOpen={isPickerOpen}
        onClose={() => setIsPickerOpen(false)}
        title="Choose a Recipe for Your Note"
        description="Search the local recipe catalogue to select which recipe to attach a private personal note to."
        engine={engine}
        onSelectRecipe={(recipe) => {
          setComposerRecipe(recipe);
          setComposerText('');
          setComposerError(null);
        }}
      />

      {/* Composer dialog after picking a recipe */}
      <Dialog
        isOpen={composerRecipe !== null}
        onClose={handleCloseComposer}
        title={composerRecipe ? `Add Note for ${composerRecipe.name}` : 'Add Personal Note'}
        description="Plain-text personal note saved locally on this device and synced with Recipe Details."
        size="md"
        closeOnBackdropClick={!isSavingComposer}
        closeOnEscape={!isSavingComposer}
        showCloseButton={!isSavingComposer}
      >
        <form
          onSubmit={(e) => {
            void handleComposerSubmit(e);
          }}
          className="space-y-4"
          noValidate
        >
          <div className="space-y-1.5">
            <label
              htmlFor="cookbook-modal-note-input"
              className="block text-sm font-semibold text-[var(--color-text-primary)]"
            >
              Personal note
            </label>
            <textarea
              id="cookbook-modal-note-input"
              rows={4}
              value={composerText}
              maxLength={TEXT_LIMITS.personalNoteContent}
              disabled={isSavingComposer}
              onChange={(e) => {
                setComposerText(e.target.value);
                if (composerError) setComposerError(null);
              }}
              placeholder="Write seasoning tweaks, timing reminders, or serving ideas…"
              className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] px-3.5 py-2.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring)]"
            />
            {composerError && (
              <p role="alert" className="text-xs font-medium text-[var(--color-status-danger)]">
                {composerError}
              </p>
            )}
            <p className="text-xs text-[var(--color-text-muted)]">
              {composerText.length.toLocaleString()} /{' '}
              {TEXT_LIMITS.personalNoteContent.toLocaleString()} characters
            </p>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-[var(--color-border-subtle)] pt-3">
            <Button
              type="button"
              variant="secondary"
              disabled={isSavingComposer}
              onClick={handleCloseComposer}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={isSavingComposer}>
              Save Note
            </Button>
          </div>
        </form>
      </Dialog>

      <UnsavedChangesDialog
        isOpen={showDiscardComposer}
        onKeepEditing={() => setShowDiscardComposer(false)}
        onDiscard={() => {
          setShowDiscardComposer(false);
          setComposerRecipe(null);
          setComposerText('');
          setComposerError(null);
        }}
        title="Discard unsaved note?"
        description="You have unsaved text in your personal note. Closing now will discard your draft."
      />

      <UnsavedChangesDialog
        isOpen={pendingActionAfterDiscard !== null}
        onKeepEditing={() => setPendingActionAfterDiscard(null)}
        onDiscard={() => {
          const next = pendingActionAfterDiscard;
          setPendingActionAfterDiscard(null);
          clearInlineDrafts();
          next?.();
        }}
        title="Discard unsaved note draft?"
        description="You have unsaved changes in another personal note. Continuing will discard that draft."
      />
    </div>
  );
}
