import { useMessages } from '@aster/i18n/project-settings'
import { FormDialog, Input } from '@aster/ui'
import { useState, type ReactNode } from 'react'
import type { Edit, Refusal } from './api'
import { longestName, nameProblem } from './limits'
import type { PartDialogProps } from './part-list'
import { refusalText } from './refusal-text'
import type { SectionProps } from './section-props'

type Named = { readonly name: string }

// The form that makes a part of the definition or changes one. It has the name, which each
// part needs, and saves. The rest of the form comes from the section.
export function PartDialog<Values extends Named>({
  dialog: { item, open, returnFocus, onClose, onClosed },
  addTitle,
  values,
  onChange,
  invalid = false,
  commit,
  save,
  children,
}: {
  readonly dialog: PartDialogProps<Named>
  // Of the dialog that makes a new part.
  readonly addTitle: string
  readonly values: Values
  readonly onChange: (values: Values) => void
  // Something besides the name still has to change.
  readonly invalid?: boolean
  // Runs once per try. Saving may apply what it returns to a newer definition.
  readonly commit: () => Edit
  readonly children: (form: {
    // Whoever has not tried to save yet sees no errors.
    readonly tried: boolean
    readonly pending: boolean
  }) => ReactNode
} & Pick<SectionProps, 'save'>) {
  const t = useMessages()
  const [tried, setTried] = useState(false)
  const [focus, setFocus] = useState<object>()
  const [pending, setPending] = useState(false)
  // It is about these values, so it goes with the next change.
  const [refused, setRefused] = useState<{ values: Values; reason: Refusal }>()
  const problem = nameProblem(values.name)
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
      title={item ? t('fieldEdit', { name: item.name }) : addTitle}
      description={t('fieldDraftHint')}
      submitLabel={t('composerSave')}
      cancelLabel={t('stepCancel')}
      pending={pending ? t('memberSaving') : undefined}
      error={
        refused?.values === values ? refusalText(t, refused.reason) : undefined
      }
      onSubmit={() => {
        setTried(true)
        if (problem) setFocus({})
        else if (!invalid) void send()
      }}
    >
      <Input
        label={t('fieldName')}
        value={values.name}
        onChange={(name) => {
          onChange({ ...values, name })
        }}
        error={
          tried && problem
            ? problem === 'missing'
              ? t('fieldNameMissing')
              : t('textMost', { most: longestName })
            : undefined
        }
        focusRequest={focus}
      />
      {children({ tried, pending })}
    </FormDialog>
  )
}
