import { FormControl } from '@aster/ui'
import { Composer } from './composer'
import type { TextEditorProps } from './types'

function nothing() {
  return
}

// A longer text of an item. It also takes headings, and nobody is called in it.
export function TextEditor({
  text,
  onTextChange,
  labels,
  maxBytes,
  required,
  focusRequest,
  people,
  actions,
}: TextEditorProps) {
  const shared = {
    text,
    onTextChange,
    labels,
    focusRequest,
    candidates: people,
  }
  if (!('onSave' in actions))
    return (
      <FormControl group label={labels.text} error={actions.error}>
        {({ invalid, description, busy }) => (
          <Composer
            composer={{
              ...shared,
              onSend: nothing,
              rules: {
                maxBytes,
                required,
                form: { invalid, description, busy },
              },
            }}
          />
        )}
      </FormControl>
    )
  const { saved, onSave, onCancel } = actions
  return (
    <Composer
      composer={{
        ...shared,
        sent: saved,
        onSend: (message) => {
          onSave(message.text)
        },
        onCancel,
        rules: { maxBytes, required },
      }}
    />
  )
}
