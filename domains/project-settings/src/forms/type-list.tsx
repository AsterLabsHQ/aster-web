import { useMessages } from '@aster/i18n/project-settings'
import { ActionList, Description, EmptyState } from '@aster/ui'
import { useState, type ReactNode } from 'react'
import type { Form, ItemType } from '../api'
import { same } from '../changes'
import type { PartDialogProps } from '../part-list'
import type { SectionProps } from '../section-props'
import { kindOfType, lookOfKind } from '../types/kinds'
import { formIn, type FormSlot } from './edit'

export type TypeDialog = Omit<PartDialogProps<ItemType>, 'item' | 'published'>

// The types of the project, each with the form that it has in one place.
export function TypeForms({
  settings: { published, draft },
  slot,
  label,
  description,
  detailOf,
  renderDialog,
}: {
  readonly slot: FormSlot
  readonly label: string
  readonly description: string
  readonly detailOf: (form: Form | undefined) => string
  readonly renderDialog: (type: ItemType, dialog: TypeDialog) => ReactNode
} & Pick<SectionProps, 'settings'>) {
  const t = useMessages()
  const [dialog, setDialog] = useState<{ type: ItemType; open: boolean }>()
  function rowOf(type: ItemType) {
    const { id, name } = type
    const { icon, name: kindName } = lookOfKind(kindOfType(type))
    const form = formIn(draft.definition, type, slot)
    const before = published.definition.types.find((one) => one.id === id)
    const changed =
      before !== undefined &&
      !same(formIn(published.definition, before, slot), form)
    const kind = t(kindName)
    return {
      id,
      name,
      icon,
      meta: changed ? t('fieldUpdated', { kind }) : kind,
      detail: detailOf(form),
      actionLabel: t('fieldChange'),
      actionAriaLabel: t('fieldEdit', { name }),
      onAction: () => {
        setDialog({ type, open: true })
      },
    }
  }
  return (
    <>
      <Description>{description}</Description>
      <ActionList
        label={label}
        rows={draft.definition.types.map(rowOf)}
        empty={<EmptyState level={2} icon="List" title={t('typesNone')} />}
      />
      {dialog &&
        renderDialog(dialog.type, {
          open: dialog.open,
          onClose: () => {
            setDialog({ ...dialog, open: false })
          },
          onClosed: () => {
            setDialog(undefined)
          },
        })}
    </>
  )
}
