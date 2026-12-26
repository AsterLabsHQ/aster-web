import { useMessages } from '@aster/i18n/project-settings'
import {
  ActionList,
  Button,
  EmptyState,
  SearchField,
  ViewFilters,
  useOpening,
  type ActionRow,
  type FormDialogProps,
  type ReturnFocus,
} from '@aster/ui'
import type { IconName } from '@aster/ui/icons'
import { Fragment, useState, type ReactNode } from 'react'
import { changesOf } from './changes'
import type { SectionProps } from './section-props'
import { useRemoval, type Removal } from './use-removal'

type Part = { readonly id: string; readonly name: string }

// What a dialog needs to change one part, or to make a new one.
export type PartDialogProps<Item> = {
  readonly item: Item | undefined
  // Somebody else removed it while the dialog was open.
  readonly gone: boolean
  // The project uses it already, so some of it stays.
  readonly published: boolean
  readonly onClose: () => void
} & Pick<FormDialogProps, 'open' | 'onClosed' | 'returnFocus'>

type Inside = {
  readonly show: string
  readonly hide: string
  // The name of the button, which stays when the row opens.
  readonly label: string
  readonly content: ReactNode
}

// The parts of the definition of one sort, such as its fields. It adds, changes and removes
// them in the draft, and says which are new.
export function PartList<Item extends Part>({
  label,
  filterLabel,
  addLabel,
  emptyTitle,
  items,
  published,
  lookOf,
  insideOf,
  removal,
  save,
  renderDialog,
}: {
  // The tab above the list says the same.
  readonly label: string
  readonly filterLabel: string
  readonly addLabel: string
  readonly emptyTitle: string
  readonly items: readonly Item[]
  readonly published: readonly Item[]
  readonly lookOf: (item: Item) => {
    readonly icon: IconName
    readonly kind: string
    readonly detail: string
  }
  readonly removal: Removal
  // What some parts are made of, such as the nodes of a workflow. It opens below the row.
  readonly insideOf?: (item: Item) => Inside | undefined
  readonly renderDialog: (dialog: PartDialogProps<Item>) => ReactNode
} & Pick<SectionProps, 'save'>) {
  const t = useMessages()
  const [query, setQuery] = useState('')
  const { start, now: dialog } = useOpening<Item | undefined>()
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set())
  const shown = dialog?.value
  const current = items.find(({ id }) => id === shown?.id)
  const changes = changesOf(published, items)
  const part = query.trim().toLocaleLowerCase()
  const found = items.filter(({ name }) =>
    name.toLocaleLowerCase().includes(part),
  )
  const { ask, dialog: asking } = useRemoval(removal, save)
  function toggle(id: string) {
    setOpened((now) => {
      const next = new Set(now)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }
  function rowOf(item: Item): ActionRow {
    const { id, name } = item
    const { icon, kind, detail } = lookOf(item)
    const change = changes.get(id)
    const inside = insideOf?.(item)
    const open = opened.has(id)
    const remove = {
      label: t('panelRemoveItem'),
      tone: 'destructive',
      onSelect: (button: ReturnFocus) => {
        ask(item, button)
      },
    } as const
    const row = {
      id,
      name,
      icon,
      meta:
        change === undefined
          ? kind
          : t(change === 'added' ? 'fieldAdded' : 'fieldUpdated', { kind }),
      detail,
    }
    return inside
      ? {
          ...row,
          actionLabel: open ? inside.hide : inside.show,
          actionAriaLabel: inside.label,
          actionExpanded: open,
          onAction: () => {
            toggle(id)
          },
          panel: open && inside.content,
          menu: {
            label: t('fieldMore', { name }),
            items: [
              {
                label: t('fieldChange'),
                onSelect: (button) => {
                  start(item, button)
                },
              },
              remove,
            ],
          },
        }
      : {
          ...row,
          actionLabel: t('fieldChange'),
          actionAriaLabel: t('fieldEdit', { name }),
          onAction: ({ currentTarget }) => {
            start(item, { current: currentTarget })
          },
          menu: { label: t('fieldMore', { name }), items: [remove] },
        }
  }
  return (
    <>
      <ViewFilters>
        <SearchField
          label={filterLabel}
          placeholder={filterLabel}
          clearLabel={t('viewClearSearch')}
          value={query}
          onValueChange={setQuery}
        />
        <Button
          icon="Plus"
          variant="secondary"
          onClick={({ currentTarget }) => {
            start(undefined, { current: currentTarget })
          }}
        >
          {addLabel}
        </Button>
      </ViewFilters>
      <ActionList
        label={label}
        rows={found.map(rowOf)}
        empty={
          <EmptyState
            level={2}
            icon="List"
            title={items.length === 0 ? emptyTitle : t('gridNoMatches')}
          />
        }
      />
      {dialog && (
        <Fragment key={dialog.number}>
          {renderDialog({
            // Its last look stays while somebody still reads the dialog.
            item: current ?? shown,
            gone: shown !== undefined && current === undefined,
            published: published.some(({ id }) => id === shown?.id),
            open: dialog.open,
            returnFocus: dialog.returnFocus,
            onClose: dialog.onClose,
            onClosed: dialog.onClosed,
          })}
        </Fragment>
      )}
      {asking}
    </>
  )
}
