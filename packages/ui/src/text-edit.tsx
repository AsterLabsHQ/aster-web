import { useState, type KeyboardEvent } from 'react'
import { Input } from './controls'
import { imeConfirmation, isNativeComposing } from './grid-editor'
import { IconButton } from './icon-button'
import { ErrorMessage } from './form-control'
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

// Enter saves, or Ctrl+Enter with several lines. Leaving saves too. Escape keeps the old text.
export function TextEdit({
  label,
  value,
  multiline = false,
  validate,
  onCommit,
  onClose,
}: TextEditProps) {
  const [draft, setDraft] = useState(value)
  const [focusRequest] = useState({})
  const error = validate?.(draft)
  function close(by: 'key' | 'leaving', save: boolean) {
    if (save && error !== undefined) return
    if (save && draft !== value) onCommit(draft)
    onClose(by)
  }
  function key(event: KeyboardEvent<HTMLDivElement>) {
    if (isNativeComposing(event) || imeConfirmation(event)) return
    const save =
      event.key === 'Enter' && (!multiline || event.ctrlKey || event.metaKey)
    if (!save && event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    close('key', save)
  }
  function leave() {
    close('leaving', true)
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
          label={label}
          labelHidden
          value={draft}
          onValueChange={setDraft}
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
  readonly onSave: (title: string) => void
}

export function ItemTitle({
  children: title,
  label,
  editLabel,
  requiredText,
  error,
  onSave,
}: ItemTitleProps) {
  const [editing, setEditing] = useState(false)
  const [focusRequest, setFocusRequest] = useState<object>()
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
          setEditing(false)
        }}
      />
    )
  return (
    <div className="grid gap-1">
      <div className="flex min-w-0 items-center gap-1">
        <h2 className="min-w-0 text-title-lg wrap-anywhere">{title}</h2>
        <IconButton
          icon="Pencil"
          label={editLabel}
          focusRequest={focusRequest}
          onClick={() => {
            setEditing(true)
          }}
        />
      </div>
      {error !== undefined && <ErrorMessage>{error}</ErrorMessage>}
    </div>
  )
}
