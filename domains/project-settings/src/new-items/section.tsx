import { useMessages } from '@aster/i18n/project-settings'
import { ActionList, Description, EmptyState } from '@aster/ui'
import { useState } from 'react'
import type { ItemType } from '../api'
import { same } from '../changes'
import type { SectionProps } from '../section-props'
import { kindOfType, lookOfKind } from '../types/kinds'
import { NewItemDialog } from './dialog'
import { createFormOf } from './edit'

// What people fill in for a new item, for each type.
export function NewItemsSection({
  api: { newId },
  settings: { published, draft },
  save,
}: SectionProps) {
  const t = useMessages()
  const [dialog, setDialog] = useState<{ type: ItemType; open: boolean }>()
  const { definition } = draft
  function rowOf(type: ItemType) {
    const { id, name } = type
    const { icon, name: kindName } = lookOfKind(kindOfType(type))
    const form = createFormOf(definition, type)
    const before = published.definition.types.find((one) => one.id === id)
    const changed =
      before !== undefined &&
      !same(createFormOf(published.definition, before), form)
    const kind = t(kindName)
    return {
      id,
      name,
      icon,
      meta: changed ? t('fieldUpdated', { kind }) : kind,
      detail: form
        ? t('newItemAsks', { count: form.fields.length })
        : t('newItemAsksAll'),
      actionLabel: t('fieldChange'),
      actionAriaLabel: t('fieldEdit', { name }),
      onAction: () => {
        setDialog({ type, open: true })
      },
    }
  }
  return (
    <>
      <Description>{t('newItemsDetail')}</Description>
      <ActionList
        label={t('newItems')}
        rows={definition.types.map(rowOf)}
        empty={<EmptyState level={2} icon="List" title={t('typesNone')} />}
      />
      {dialog && (
        <NewItemDialog
          type={dialog.type}
          dialog={{
            open: dialog.open,
            onClose: () => {
              setDialog({ ...dialog, open: false })
            },
            onClosed: () => {
              setDialog(undefined)
            },
          }}
          definition={definition}
          newId={newId}
          save={save}
        />
      )}
    </>
  )
}
