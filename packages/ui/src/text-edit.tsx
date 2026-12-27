import { useState, type FocusEvent, type KeyboardEvent } from 'react'
import { Input } from './controls'
import { imeConfirmation, isNativeComposing, stillFocused } from './input-focus'
import { IconButton } from './icon-button'
import { ErrorMessage } from './form-control'
import { Spinner } from './spinner'
import { Textarea } from './textarea'

export type TextEditProps = {
  readonly label: string
  readonly value: string
  readonly multiline?: boolean
  readonly validate?: ((value: string) => string | undefined) | undefined
  // Only for a text that changed and is valid.
  readonly onCommit: (value: string) => void
  // By a key, the focus goes back to what opened the editor.
  readonly onClose: (by: 'key' | 'leaving') => void
}

// Enter saves, or Ctrl+Enter with several lines. Leaving saves a valid text. Escape keeps the old one.
export function TextEdit({
  label,
  value,
  multiline = false,
  validate,
  onCommit,
  onClose,
}: TextEditProps) {
  // A change by somebody else is no edit of this person.
  const [start] = useState(value)
  const [draft, setDraft] = useState(value)
  const [focusRequest] = useState({})
  const error = validate?.(draft)
  function close(by: 'key' | 'leaving', save: boolean) {
    if (save && draft !== start && error === undefined) onCommit(draft)
    onClose(by)
  }
  function key(event: KeyboardEvent<HTMLDivElement>) {
    if (isNativeComposing(event) || imeConfirmation(event)) return
    const save =
      event.key === 'Enter' && (!multiline || event.ctrlKey || event.metaKey)
    if (!save && event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    // An invalid text stays open with its reason.
    if (!save || error === undefined) close('key', save)
  }
  function leave(event: FocusEvent<HTMLDivElement>) {
    // Switching windows blurs the field without moving the focus.
    if (!stillFocused(event.target)) close('leaving', true)
  }
  return (
    <div
      role="presentation"
      className="w-full min-w-0"
      onKeyDown={key}
      onBlur={leave}
    >
      {multiline ? (
        <Textarea
          fit="content"
          error={error}
          label={label}
          labelHidden
          value={draft}
          onValueChange={setDraft}
          focusRequest={focusRequest}
        />
      ) : (
        <Input
          label={label}
          labelHidden
          size="md"
          value={draft}
          onChange={setDraft}
          focusRequest={focusRequest}
          error={error}
        />
      )}
    </div>
  )
}

export type ItemTitleProps = {
  readonly children: string
  readonly label: string
  readonly editLabel: string
  readonly requiredText: string
  readonly error?: string | undefined
  // While the server answers. The title cannot be edited then.
  readonly savingText?: string | undefined
  // This person may only read it.
  readonly readOnly?: boolean | undefined
  readonly onSave: (title: string) => void
  readonly onEditingChange?: ((open: boolean) => void) | undefined
}

export function ItemTitle({
  children: title,
  label,
  editLabel,
  requiredText,
  error,
  savingText,
  readOnly = false,
  onSave,
  onEditingChange,
}: ItemTitleProps) {
  const [editing, setEditing] = useState(false)
  const [focusRequest, setFocusRequest] = useState<object>()
  function open(next: boolean) {
    setEditing(next)
    onEditingChange?.(next)
  }
  if (editing)
    return (
      <TextEdit
        label={label}
        value={title}
        validate={(text) => (text.trim() === '' ? requiredText : undefined)}
        onCommit={(text) => {
          if (text.trim() !== title) onSave(text.trim())
        }}
        onClose={(by) => {
          setFocusRequest(by === 'key' ? {} : undefined)
          open(false)
        }}
      />
    )
  return (
    <div className="grid gap-1">
      <div className="flex min-w-0 items-center gap-1">
        <h2 className="min-w-0 text-title-lg wrap-anywhere">{title}</h2>
        {!readOnly && (
          <IconButton
            icon="Pencil"
            label={editLabel}
            focusRequest={focusRequest}
            disabled={savingText !== undefined}
            keepsFocus
            onClick={() => {
              open(true)
            }}
          />
        )}
        {savingText !== undefined && (
          <span className="inline-flex shrink-0 text-muted-foreground">
            <Spinner label={savingText} />
          </span>
        )}
      </div>
      {error !== undefined && <ErrorMessage>{error}</ErrorMessage>}
    </div>
  )
}
