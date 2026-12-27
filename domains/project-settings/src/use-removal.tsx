import { useMessages } from '@aster/i18n/project-settings'
import { ConfirmDialog, useOpening, type ReturnFocus } from '@aster/ui'
import { useState } from 'react'
import type { Definition, Refusal } from './api'
import { refusalText } from './refusal-text'

type Part = { readonly id: string; readonly name: string }

export type Removal<Whole = Definition> = {
  readonly drop: (now: Whole, id: string) => Whole
  readonly detail: string
  // Something else in the project needs it.
  readonly refused?: string
  // Why this part has to stay, when the page knows it already.
  readonly keeps?: (id: string) => string | undefined
  // Where the focus goes when the button that asked goes with the part.
  readonly returnFocus?: ReturnFocus
}

// Asks before a part goes, and says why it has to stay.
export function useRemoval<Whole>(
  { drop, detail, refused, keeps, returnFocus }: Removal<Whole>,
  save: (
    change: (now: Whole) => Whole,
  ) => Promise<object | Refusal | 'missing' | undefined>,
) {
  const t = useMessages()
  const { start, now: asked } = useOpening<Part>()
  const [pending, setPending] = useState(false)
  const [refusal, setRefusal] = useState<Refusal>()
  const kept = asked && keeps?.(asked.value.id)
  async function remove({
    value: { id },
    returnFocus: button,
    closeTo,
  }: NonNullable<typeof asked>) {
    setPending(true)
    setRefusal(undefined)
    const result = await save((now) => drop(now, id))
    setPending(false)
    if (typeof result === 'string' && result !== 'missing') setRefusal(result)
    else closeTo(returnFocus ?? button)
  }
  return {
    ask: (part: Part, button: ReturnFocus) => {
      setRefusal(undefined)
      start(part, button)
    },
    dialog: asked && (
      <ConfirmDialog
        key={asked.number}
        tone="destructive"
        open={asked.open}
        returnFocus={asked.returnFocus}
        onOpenChange={asked.onClose}
        title={t('fieldRemove', { name: asked.value.name })}
        description={detail}
        blocked={kept !== undefined}
        confirmLabel={t('panelRemoveItem')}
        cancelLabel={t('stepCancel')}
        pending={pending ? t('memberSaving') : undefined}
        error={
          kept ??
          (refusal &&
            (refusal === 'refused' && refused !== undefined
              ? refused
              : refusalText(t, refusal)))
        }
        onConfirm={() => {
          void remove(asked)
        }}
        onClosed={asked.onClosed}
      />
    ),
  }
}
