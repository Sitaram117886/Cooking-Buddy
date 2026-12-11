import { useState, type FormEvent } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { UnsavedChangesDialog } from '@/components/common';
import { Button, ResponsivePanel } from '@/components/ui';
import { TEXT_LIMITS, type PersonalNoteRecord } from '@/database';
import type { NoteMutationResult } from '../hooks/useRecipePersonalData';

export interface RecipeNotesPanelProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly recipeName: string;
  readonly notes: readonly PersonalNoteRecord[];
  readonly onCreateNote: (content: string) => Promise<NoteMutationResult>;
  readonly onUpdateNote: (
    noteId: string,
    expectedRevision: number,
    content: string,
  ) => Promise<NoteMutationResult>;
  readonly onDeleteNote: (noteId: string, expectedRevision: number) => Promise<NoteMutationResult>;
}

function formatNoteTimestamp(iso: string): string {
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
 * Personal Notes drawer (S6-D9; Blueprint §5.4, §5.5, §13.1, §14.2, D05):
 * - Multiple plain-text recipe-wide personal notes (strictly separate from Cooking Studio sessionNotes).
 * - Full create, edit (with D05 revision conflict protection), soft-delete + Undo, and unsaved-change guard.
 */
export function RecipeNotesPanel({
  isOpen,
  onClose,
  recipeName,
  notes,
  onCreateNote,
  onUpdateNote,
  onDeleteNote,
}: RecipeNotesPanelProps) {
  const [newContent, setNewContent] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [isSavingNew, setIsSavingNew] = useState(false);

  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingRevision, setEditingRevision] = useState<number>(1);
  const [editingOriginal, setEditingOriginal] = useState('');
  const [editingContent, setEditingContent] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  const [showUnsavedPrompt, setShowUnsavedPrompt] = useState(false);

  const hasUnsavedChanges =
    newContent.trim().length > 0 ||
    (editingNoteId !== null && editingContent.trim() !== editingOriginal.trim());

  const handleRequestClose = () => {
    if (hasUnsavedChanges) {
      setShowUnsavedPrompt(true);
      return;
    }
    onClose();
  };

  const handleDiscardAndClose = () => {
    setShowUnsavedPrompt(false);
    setNewContent('');
    setCreateError(null);
    setEditingNoteId(null);
    setEditingContent('');
    setEditingOriginal('');
    setEditError(null);
    onClose();
  };

  const handleCreateSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = newContent.trim();
    if (!trimmed) {
      setCreateError('Please enter a note before saving.');
      return;
    }
    if (trimmed.length > TEXT_LIMITS.personalNoteContent) {
      setCreateError(`Note must be at most ${TEXT_LIMITS.personalNoteContent} characters.`);
      return;
    }

    setCreateError(null);
    setIsSavingNew(true);
    try {
      const result = await onCreateNote(trimmed);
      if (result.ok) {
        setNewContent('');
      } else {
        setCreateError(result.error ?? 'Could not save note.');
      }
    } finally {
      setIsSavingNew(false);
    }
  };

  const startEditing = (note: PersonalNoteRecord) => {
    setEditingNoteId(note.noteId);
    setEditingRevision(note.revision);
    setEditingOriginal(note.content);
    setEditingContent(note.content);
    setEditError(null);
  };

  const cancelEditing = () => {
    setEditingNoteId(null);
    setEditingContent('');
    setEditingOriginal('');
    setEditError(null);
  };

  const handleSaveEdit = async (noteId: string) => {
    const trimmed = editingContent.trim();
    if (!trimmed) {
      setEditError('Note text cannot be empty.');
      return;
    }
    if (trimmed.length > TEXT_LIMITS.personalNoteContent) {
      setEditError(`Note must be at most ${TEXT_LIMITS.personalNoteContent} characters.`);
      return;
    }

    setEditError(null);
    setIsSavingEdit(true);
    try {
      const result = await onUpdateNote(noteId, editingRevision, trimmed);
      if (result.ok) {
        cancelEditing();
      } else {
        setEditError(result.error ?? 'Could not update note.');
      }
    } finally {
      setIsSavingEdit(false);
    }
  };

  return (
    <>
      <ResponsivePanel
        isOpen={isOpen}
        onClose={handleRequestClose}
        title="Personal Notes"
        description={`Private plain-text notes for "${recipeName}" saved locally on this device (separate from Cooking Studio session notes).`}
      >
        <div className="space-y-6">
          {/* Add new note */}
          <form
            onSubmit={(e) => {
              void handleCreateSubmit(e);
            }}
            className="space-y-2.5"
            noValidate
          >
            <label
              htmlFor="new-personal-note"
              className="block text-sm font-semibold text-[var(--color-text-primary)]"
            >
              Add a note
            </label>
            <textarea
              id="new-personal-note"
              rows={3}
              value={newContent}
              onChange={(e) => {
                setNewContent(e.target.value);
                if (createError) setCreateError(null);
              }}
              maxLength={TEXT_LIMITS.personalNoteContent}
              placeholder="Write seasoning tweaks, timing reminders, or serving ideas…"
              disabled={isSavingNew}
              className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] px-3.5 py-2.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring)]"
            />
            {createError && (
              <p role="alert" className="text-xs font-medium text-[var(--color-status-danger)]">
                {createError}
              </p>
            )}
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-[var(--color-text-muted)]">
                {newContent.length.toLocaleString()} /{' '}
                {TEXT_LIMITS.personalNoteContent.toLocaleString()}
              </span>
              <Button type="submit" variant="primary" size="sm" disabled={isSavingNew}>
                {isSavingNew ? 'Saving…' : 'Save Note'}
              </Button>
            </div>
          </form>

          {/* Existing notes list */}
          <div className="space-y-3 border-t border-[var(--color-border-subtle)] pt-5">
            <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
              Saved Notes ({notes.length})
            </h3>

            {notes.length === 0 ? (
              <p className="rounded-[var(--radius-md)] border border-dashed border-[var(--color-border-strong)] p-4 text-sm text-[var(--color-text-secondary)]">
                No personal notes for this recipe yet.
              </p>
            ) : (
              <ul className="space-y-3">
                {notes.map((note) => {
                  const isEditing = editingNoteId === note.noteId;
                  const wasEdited = note.updatedAt !== note.createdAt;
                  return (
                    <li
                      key={note.noteId}
                      className="rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-cream-100)] p-3.5"
                    >
                      {isEditing ? (
                        <div className="space-y-2.5">
                          <label htmlFor={`edit-note-${note.noteId}`} className="sr-only">
                            Edit personal note
                          </label>
                          <textarea
                            id={`edit-note-${note.noteId}`}
                            rows={4}
                            value={editingContent}
                            onChange={(e) => {
                              setEditingContent(e.target.value);
                              if (editError) setEditError(null);
                            }}
                            maxLength={TEXT_LIMITS.personalNoteContent}
                            disabled={isSavingEdit}
                            className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] px-3 py-2 text-sm text-[var(--color-text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus-ring)]"
                          />
                          {editError && (
                            <p
                              role="alert"
                              className="text-xs font-medium text-[var(--color-status-danger)]"
                            >
                              {editError}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              disabled={isSavingEdit}
                              onClick={() => {
                                void handleSaveEdit(note.noteId);
                              }}
                            >
                              {isSavingEdit ? 'Saving…' : 'Save Changes'}
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={isSavingEdit}
                              onClick={cancelEditing}
                            >
                              Cancel
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {/* Plain text rendering only — never executes HTML/JS (Blueprint §14.2) */}
                          <p className="text-sm leading-relaxed break-words whitespace-pre-wrap text-[var(--color-text-primary)]">
                            {note.content}
                          </p>
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[var(--color-text-muted)]">
                            <span>
                              {wasEdited
                                ? `Updated ${formatNoteTimestamp(note.updatedAt)}`
                                : `Created ${formatNoteTimestamp(note.createdAt)}`}
                            </span>
                            <div className="flex items-center gap-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                aria-label="Edit note"
                                onClick={() => startEditing(note)}
                                className="min-h-9 px-2.5"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                <span className="ml-1">Edit</span>
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                aria-label="Delete note"
                                onClick={() => {
                                  void onDeleteNote(note.noteId, note.revision);
                                }}
                                className="min-h-9 px-2.5 text-[var(--color-status-danger)] hover:bg-[var(--color-status-danger-soft)]"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span className="ml-1">Delete</span>
                              </Button>
                            </div>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </ResponsivePanel>

      <UnsavedChangesDialog
        isOpen={showUnsavedPrompt}
        onKeepEditing={() => setShowUnsavedPrompt(false)}
        onDiscard={handleDiscardAndClose}
        title="Discard unsaved note?"
        description="You have unsaved text in your personal note. Closing now will discard your draft."
      />
    </>
  );
}
