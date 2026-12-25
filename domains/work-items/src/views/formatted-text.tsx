import { TextEditor } from '@aster/editor'
import { useMessages } from '@aster/i18n/work-items'
import { useState } from 'react'
import { useComposerLabels } from '../composer-labels'
import type { FieldControlProps } from '../fields/kind'
import { maxTextBytes, textIn, textValue } from '../values'

// A formatted text in a form.
export default function FormattedText({
  context: { value: written, label, error, focusRequest, mentions, onChange },
}: {
  context: FieldControlProps
}) {
  const t = useMessages()
  const labels = useComposerLabels(false)
  const value = textIn(written)
  // The editor reads its text once. Another text comes from the server.
  const [shown, setShown] = useState({ text: value, round: 0 })
  const { round } = shown
  if (value !== shown.text) setShown({ text: value, round: round + 1 })
  return (
    <TextEditor
      key={round}
      text={value}
      maxBytes={maxTextBytes}
      required={false}
      people={mentions}
      focusRequest={focusRequest}
      labels={{ ...labels, text: label, placeholder: t('textPlaceholder') }}
      onTextChange={(next) => {
        // An editor that goes away reports its last text, which the next one has to show.
        setShown((current) =>
          current.round === round ? { text: next, round } : current,
        )
        onChange(textValue(next))
      }}
      actions={{ error }}
    />
  )
}
