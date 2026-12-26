import { useMessages } from '@aster/i18n/project-settings'
import {
  ActionList,
  Description,
  EmptyState,
  useOpening,
  type ActionRow,
} from '@aster/ui'
import { Fragment, type ReactNode } from 'react'
import type { Definition, ItemType } from './api'
import { same } from './changes'
import type { PartDialogProps } from './part-list'
import type { SectionProps } from './section-props'
import { kindOfType, lookOfKind } from './types/kinds'

export type TypeDialog = Omit<PartDialogProps<ItemType>, 'item' | 'published'>

// The types of the project, each with what one section says about it.
export function TypeList<Part>({
  settings: { published, draft },
  partOf,
  label,
  description,
  detailOf,
  renderDialog,
}: {
  // The section changes nothing else, so a type with another part counts as changed.
  readonly partOf: (definition: Definition, type: ItemType) => Part
  readonly label: string
  readonly description: string
  readonly detailOf: (part: Part) => string
  readonly renderDialog: (type: ItemType, dialog: TypeDialog) => ReactNode
} & Pick<SectionProps, 'settings'>) {
  const t = useMessages()
  const { start, now: dialog } = useOpening<ItemType>()
  const current = draft.definition.types.find(
    ({ id }) => id === dialog?.value.id,
  )
  function rowOf(type: ItemType): ActionRow {
    const { id, name } = type
    const { icon, name: kindName } = lookOfKind(kindOfType(type))
    const part = partOf(draft.definition, type)
    const before = published.definition.types.find((one) => one.id === id)
    const changed =
      before !== undefined && !same(partOf(published.definition, before), part)
    const kind = t(kindName)
    return {
      id,
      name,
      icon,
      meta: changed ? t('fieldUpdated', { kind }) : kind,
      detail: detailOf(part),
      actionLabel: t('fieldChange'),
      actionAriaLabel: t('fieldEdit', { name }),
      onAction: ({ currentTarget }) => {
        start(type, { current: currentTarget })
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
      {dialog && (
        <Fragment key={dialog.number}>
          {renderDialog(current ?? dialog.value, {
            gone: current === undefined,
            open: dialog.open,
            returnFocus: dialog.returnFocus,
            onClose: dialog.onClose,
            onClosed: dialog.onClosed,
          })}
        </Fragment>
      )}
    </>
  )
}
