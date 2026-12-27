import { useMessages } from '@aster/i18n/project-settings'
import { FormDialog } from '@aster/ui'
import { useState, type ReactNode } from 'react'
import type { Edit, Refusal } from './api'
import type { PartDialogProps } from './part-list'
import { refusalText } from './refusal-text'
import type { SectionProps } from './section-props'

export type EditForm = {
  // Whoever has not tried to save yet sees no errors.
  readonly tried: boolean
  readonly pending: boolean
}

// The form of one change to the draft. It saves, says what the server refuses, and keeps
// what the person entered.
export function EditDialog({
  dialog: { open, gone, returnFocus, onClose, onClosed },
  title,
  values,
  invalid = false,
  blocked,
  problem,
  onTry,
  commit,
  save,
  children,
}: {
  readonly dialog: Omit<PartDialogProps<unknown>, 'item' | 'published'>
  readonly title: string
  // Each change makes another object.
  readonly values: object
  // Something still has to change before it can be saved.
  readonly invalid?: boolean
  readonly blocked?: boolean
  // The same, for the form as a whole. After a try it stands beside the buttons, so a
  // person sees it however long the form is.
  readonly problem?: string | undefined
  readonly onTry?: () => void
  // Runs once per try. Saving may apply what it returns to a newer definition.
  readonly commit: () => Edit
  readonly children: (form: EditForm) => ReactNode
} & Pick<SectionProps, 'save'>) {
  const t = useMessages()
  const [tried, setTried] = useState(false)
  const [pending, setPending] = useState(false)
  // It is about these values, so it goes with the next change.
  const [refused, setRefused] = useState<{
    values: object
    reason: Refusal | 'missing'
  }>()
  const whole = gone ? t('partGone') : problem
  async function send() {
    setPending(true)
    setRefused(undefined)
    const result = await save(commit())
    setPending(false)
    if (typeof result === 'string') setRefused({ values, reason: result })
    else onClose()
  }
  return (
    <FormDialog
      open={open}
      onOpenChange={onClose}
      onClosed={onClosed}
      returnFocus={returnFocus}
      title={title}
      description={t('fieldDraftHint')}
      submitLabel={t('composerSave')}
      cancelLabel={t('stepCancel')}
      pending={pending ? t('memberSaving') : undefined}
      blocked={blocked}
      error={
        refused?.values === values
          ? refusalText(t, refused.reason)
          : tried
            ? whole
            : undefined
      }
      onSubmit={() => {
        setTried(true)
        setRefused(undefined)
        if (gone) return
        onTry?.()
        if (!invalid && problem === undefined) void send()
      }}
    >
      {children({ tried, pending })}
    </FormDialog>
  )
}
