import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Button, ResponsivePanel } from '@/components/ui';
import { db, restoreRecentlyDeletedRecord, type SessionNoteRecord } from '@/database';
import { showErrorToast, showSuccessToast, showUndoToast } from '@/utils/toast';

export interface SessionNotesDrawerProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly notes: readonly SessionNoteRecord[];
  readonly isOwner: boolean;
  readonly onAddNote: (content: string) => Promise<SessionNoteRecord | null>;
  readonly onUpdateNote: (
    noteId: string,
    revision: number,
    content: string,
  ) => Promise<SessionNoteRecord | null>;
  readonly onDeleteNote: (
    noteId: string,
    revision: number,
  ) => Promise<{ deletedRecordId: string } | null>;
  readonly onRefreshNotes: () => Promise<void>;
}

/**
 * S7-D4 Strictly session/history-scoped plain-text notes drawer.
 * Saves to `sessionNotes` (automatically linked to `historyId` on completion).
 * Never touches recipe-wide `personalNotes`.
 */
export function SessionNotesDrawer({
  isOpen,
  onClose,
  notes,
  isOwner,
  onAddNote,
  onUpdateNote,
  onDeleteNote,
  onRefreshNotes,
}: SessionNotesDrawerProps) {
  const [draft, setDraft] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  const handleAdd = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || !isOwner || isBusy) return;
    setIsBusy(true);
    try {
      const created = await onAddNote(trimmed);
      if (created) {
        setDraft('');
        showSuccessToast('Session note saved.');
      }
    } catch {
      showErrorToast('Could not save session note.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleSaveEdit = async (note: SessionNoteRecord) => {
    const trimmed = editingDraft.trim();
    if (!trimmed || !isOwner || isBusy) return;
    setIsBusy(true);
    try {
      const updated = await onUpdateNote(note.noteId, note.revision, trimmed);
      if (updated) {
        setEditingNoteId(null);
        setEditingDraft('');
        showSuccessToast('Session note updated.');
      }
    } catch {
      showErrorToast('Could not update session note.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleDelete = async (note: SessionNoteRecord) => {
    if (!isOwner || isBusy) return;
    setIsBusy(true);
    try {
      const deleted = await onDeleteNote(note.noteId, note.revision);
      if (deleted) {
        showUndoToast('Session note deleted.', {
          onUndo: async () => {
            await restoreRecentlyDeletedRecord(db, deleted.deletedRecordId);
            await onRefreshNotes();
          },
        });
      }
    } catch {
      showErrorToast('Could not delete session note.');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <ResponsivePanel
      isOpen={isOpen}
      onClose={onClose}
      title="Session Notes"
      description="Notes recorded here belong to this cooking session and are linked to its Cooking History entry when you finish."
      width="md"
    >
      <div className="space-y-4">
        <form onSubmit={handleAdd} className="space-y-2">
          <label
            htmlFor="cooking-session-note-input"
            className="block text-xs font-semibold text-[var(--color-text-primary)]"
          >
            Add a session note
          </label>
          <textarea
            id="cooking-session-note-input"
            rows={3}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            disabled={!isOwner || isBusy}
            placeholder="e.g., Simmered 3 extra minutes for thicker gravy…"
            className="w-full rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-white p-2.5 text-sm text-[var(--color-text-primary)] disabled:opacity-60"
          />
          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={!isOwner || isBusy || draft.trim().length === 0}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Save Session Note
          </Button>
        </form>

        {notes.length === 0 ? (
          <p className="text-sm text-[var(--color-text-muted)]">
            No session notes yet for this cooking run.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {notes.map((note) => {
              const isEditing = editingNoteId === note.noteId;
              return (
                <li
                  key={note.noteId}
                  className="space-y-2 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] p-3"
                >
                  {isEditing ? (
                    <div className="space-y-2">
                      <textarea
                        rows={3}
                        value={editingDraft}
                        onChange={(e) => setEditingDraft(e.target.value)}
                        aria-label="Edit session note"
                        className="w-full rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-white p-2 text-sm text-[var(--color-text-primary)]"
                      />
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          disabled={isBusy || editingDraft.trim().length === 0}
                          onClick={() => void handleSaveEdit(note)}
                        >
                          Save
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setEditingNoteId(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <p className="text-sm whitespace-pre-line text-[var(--color-text-primary)]">
                        {note.content}
                      </p>
                      {isOwner && (
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setEditingNoteId(note.noteId);
                              setEditingDraft(note.content);
                            }}
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            Edit
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={isBusy}
                            onClick={() => void handleDelete(note)}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Delete
                          </Button>
                        </div>
                      )}
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </ResponsivePanel>
  );
}
