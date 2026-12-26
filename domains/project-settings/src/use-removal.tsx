import { useMessages } from '@aster/i18n/project-settings'
import { ConfirmDialog } from '@aster/ui'
import { useState } from 'react'
import type { Definition, Refusal } from './api'
import { refusalText } from './refusal-text'
import type { SectionProps } from './section-props'

type Part = { readonly id: string; readonly name: string }

export type Removal = {
  readonly drop: (definition: Definition, id: string) => Definition
  readonly detail: string
  // Something else in the project needs it.
  readonly refused: string
}

// Asks before a part of the definition goes, and says why it has to stay.
export function useRemoval(
  { drop, detail, refused }: Removal,
  save: SectionProps['save'],
) {
  const t = useMessages()
  const [removed, setRemoved] = useState<{ part: Part; open: boolean }>()
  const [pending, setPending] = useState(false)
  const [refusal, setRefusal] = useState<Refusal>()
  async function remove(part: Part) {
    setPending(true)
    setRefusal(undefined)
    const result = await save((now) => drop(now, part.id))
    setPending(false)
    if (typeof result === 'string') setRefusal(result)
    else setRemoved({ part, open: false })
  }
  return {
    ask: (part: Part) => {
      setRefusal(undefined)
      setRemoved({ part, open: true })
    },
    dialog: removed && (
      <ConfirmDialog
        tone="destructive"
        open={removed.open}
        onOpenChange={() => {
          setRemoved({ ...removed, open: false })
        }}
        title={t('fieldRemove', { name: removed.part.name })}
        description={detail}
        confirmLabel={t('panelRemoveItem')}
        cancelLabel={t('stepCancel')}
        pending={pending ? t('memberSaving') : undefined}
        error={
          refusal && (refusal === 'refused' ? refused : refusalText(t, refusal))
        }
        onConfirm={() => {
          void remove(removed.part)
        }}
        onClosed={() => {
          setRemoved(undefined)
        }}
      />
    ),
  }
}
