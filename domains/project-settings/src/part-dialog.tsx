import { useMessages } from '@aster/i18n/project-settings'
import { Input } from '@aster/ui'
import { useState, type ReactNode } from 'react'
import type { Edit } from './api'
import { EditDialog, type EditForm } from './edit-dialog'
import { longestName, nameProblem } from './limits'
import type { PartDialogProps } from './part-list'
import type { SectionProps } from './section-props'

type Named = { readonly name: string }

// The form that makes a part of the definition or changes one. It has the name, which each
// part needs. The rest of the form comes from the section.
export function PartDialog<Values extends Named>({
  dialog,
  addTitle,
  nameLabel,
  values,
  onChange,
  invalid = false,
  problem: whole,
  commit,
  save,
  children,
}: {
  readonly dialog: PartDialogProps<Named>
  // Of the dialog that makes a new part.
  readonly addTitle: string
  // Where "Name" does not say enough.
  readonly nameLabel?: string
  readonly values: Values
  readonly onChange: (values: Values) => void
  // Something besides the name still has to change.
  readonly invalid?: boolean
  // The same, for something that has no place of its own in the form.
  readonly problem?: string | undefined
  readonly commit: () => Edit
  readonly children: (form: EditForm) => ReactNode
} & Pick<SectionProps, 'save'>) {
  const t = useMessages()
  const [focus, setFocus] = useState<object>()
  const problem = nameProblem(values.name)
  return (
    <EditDialog
      dialog={dialog}
      title={
        dialog.item ? t('fieldEdit', { name: dialog.item.name }) : addTitle
      }
      values={values}
      invalid={invalid || problem !== undefined}
      problem={whole}
      onTry={() => {
        if (problem) setFocus({})
      }}
      commit={commit}
      save={save}
    >
      {(form) => (
        <>
          <Input
            label={nameLabel ?? t('fieldName')}
            value={values.name}
            onChange={(name) => {
              onChange({ ...values, name })
            }}
            error={
              form.tried && problem
                ? problem === 'missing'
                  ? t('fieldNameMissing')
                  : t('textMost', { most: longestName })
                : undefined
            }
            focusRequest={focus}
          />
          {children(form)}
        </>
      )}
    </EditDialog>
  )
}
