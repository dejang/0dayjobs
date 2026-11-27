import { useId, useState, type FormEvent } from 'react';
import { Button } from 'pane-ui/atoms/button';
import { TextField } from 'pane-ui/atoms/text-field';
import { FormField } from 'pane-ui/molecules/form-field';
import { SegmentedControl, type SegmentedOption } from 'pane-ui/molecules/segmented-control';
import { Dialog, DialogClose } from 'pane-ui/organisms/dialog';
import type { SavedSearch, SavedSearchInput } from './saved-searches.js';

export interface SavedSearchDialogProps {
  open: boolean;
  editing: SavedSearch | null;
  initialKeywords?: string;
  onClose: () => void;
  onSave: (input: SavedSearchInput, editingId: string | null) => Promise<void>;
  onDelete?: (search: SavedSearch) => Promise<void>;
}

const PUBLISHED_OPTIONS: SegmentedOption[] = [
  { value: 'any', label: 'Any time' },
  { value: '24', label: '24h' },
  { value: '168', label: '7d' },
  { value: '720', label: '30d' },
  { value: 'custom', label: 'Since date' },
];

function initialPublishedMode(editing: SavedSearch | null): string {
  if (!editing) return 'any';
  if (editing.publishedWithinHours === 24) return '24';
  if (editing.publishedWithinHours === 168) return '168';
  if (editing.publishedWithinHours === 720) return '720';
  if (editing.publishedWithinHours != null) return 'any';
  if (editing.publishedAfter) return 'custom';
  return 'any';
}

function initialPublishedDate(editing: SavedSearch | null): string {
  if (!editing?.publishedAfter) return '';
  return editing.publishedAfter.slice(0, 10);
}

export function SavedSearchDialog({ open, editing, initialKeywords = '', onClose, onSave, onDelete }: SavedSearchDialogProps) {
  const formId = useId();
  const [name, setName] = useState(() => editing?.name ?? '');
  const [keywords, setKeywords] = useState(() => editing?.keywords ?? initialKeywords);
  const [location, setLocation] = useState(() => editing?.location ?? '');
  const [publishedMode, setPublishedMode] = useState(() => initialPublishedMode(editing));
  const [publishedDate, setPublishedDate] = useState(() => initialPublishedDate(editing));
  const [nameError, setNameError] = useState<string | null>(null);
  const [dateError, setDateError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setNameError('Enter a name for this search.');
      return;
    }
    setNameError(null);

    let publishedWithinHours: number | null = null;
    let publishedAfter: string | null = null;

    if (publishedMode === 'custom') {
      const trimmedDate = publishedDate.trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmedDate)) {
        setDateError('Pick a starting date.');
        return;
      }
      setDateError(null);
      publishedAfter = trimmedDate;
    } else {
      setDateError(null);
      if (publishedMode !== 'any') {
        publishedWithinHours = Number(publishedMode);
      }
    }

    setSubmitError(null);
    setBusy('save');
    try {
      await onSave(
        {
          name: trimmedName,
          keywords: keywords.trim() || null,
          location: location.trim() || null,
          publishedWithinHours,
          publishedAfter,
        },
        editing?.id ?? null,
      );
      onClose();
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Could not save search.');
    } finally {
      setBusy(null);
    }
  }

  async function handleDelete() {
    if (!editing || !onDelete || busy) return;
    setSubmitError(null);
    setBusy('delete');
    try {
      await onDelete(editing);
      onClose();
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Could not delete search.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={busy ? undefined : onClose}
      width={460}
      title={editing ? 'Edit saved search' : 'New saved search'}
      actions={
        <div className="saved-search-dialog__actions">
          {editing && onDelete && (
            <Button
              variant="destructive"
              icon="trash"
              className="saved-search-dialog__delete"
              disabled={busy !== null}
              onClick={() => void handleDelete()}
            >
              {busy === 'delete' ? 'Deleting…' : 'Delete'}
            </Button>
          )}
          <DialogClose variant="default" disabled={busy !== null}>
            Cancel
          </DialogClose>
          <Button variant="primary" type="submit" form={formId} disabled={busy !== null}>
            {busy === 'save' ? 'Saving…' : editing ? 'Save changes' : 'Create search'}
          </Button>
        </div>
      }
    >
      <form id={formId} className="saved-search-dialog__form" onSubmit={(event) => void handleSubmit(event)}>
        <FormField
          label="Name"
          placeholder="e.g. Rust in Berlin"
          value={name}
          onValueChange={(value) => {
            setName(value);
            if (nameError) setNameError(null);
          }}
          error={nameError ?? undefined}
          maxLength={100}
          disabled={busy !== null}
        />

        <FormField
          label="Keywords"
          placeholder="e.g. rust distributed systems"
          help="Full-text search across job titles and descriptions."
          value={keywords}
          onValueChange={setKeywords}
          disabled={busy !== null}
        />

        <FormField
          label="Location"
          placeholder="e.g. Berlin, Remote, London"
          help="Matches job location or workplace type."
          value={location}
          onValueChange={setLocation}
          disabled={busy !== null}
        />

        <FormField label="Date published">
          <SegmentedControl
            options={PUBLISHED_OPTIONS}
            value={publishedMode}
            onChange={(value) => {
              setPublishedMode(value);
              if (dateError) setDateError(null);
            }}
            size="sm"
            fill
          />
        </FormField>

        {publishedMode === 'custom' && (
          <FormField label="Published on or after" error={dateError ?? undefined}>
            <TextField
              type="date"
              aria-label="Published on or after"
              value={publishedDate}
              onValueChange={(value) => {
                setPublishedDate(value);
                if (dateError) setDateError(null);
              }}
              disabled={busy !== null}
            />
          </FormField>
        )}

        {submitError && (
          <p className="footnote saved-search-dialog__error" role="alert">
            {submitError}
          </p>
        )}
      </form>
    </Dialog>
  );
}
