import { useMessages } from '@aster/i18n/project-settings'
import {
  ActionList,
  Button,
  ConfirmDialog,
  EmptyState,
  MenuItem,
  SearchField,
  ViewFilters,
  type FormDialogProps,
} from '@aster/ui'
import type { IconName } from '@aster/ui/icons'
import { useState, type ReactNode } from 'react'
import type { Definition, Refusal } from './api'
import { changesOf } from './changes'
import { refusalText } from './refusal-text'
import type { SectionProps } from './section-props'

type Part = { readonly id: string; readonly name: string }

// What a dialog needs to change one part, or to make a new one.
export type PartDialogProps<Item> = {
  readonly item: Item | undefined
  // The project uses it already, so some of it stays.
  readonly published: boolean
  readonly onClose: () => void
} & Pick<FormDialogProps, 'open' | 'onClosed' | 'returnFocus'>

type Opened<Item> = Pick<FormDialogProps, 'open' | 'returnFocus'> & {
  readonly item: Item | undefined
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
  readonly removal: {
    readonly drop: (definition: Definition, id: string) => Definition
    readonly detail: string
    // Something else in the project needs it.
    readonly refused: string
  }
  readonly renderDialog: (dialog: PartDialogProps<Item>) => ReactNode
} & Pick<SectionProps, 'save'>) {
  const t = useMessages()
  const [query, setQuery] = useState('')
  const [dialog, setDialog] = useState<Opened<Item>>()
  const [removed, setRemoved] = useState<{ item: Item; open: boolean }>()
  const [removing, setRemoving] = useState(false)
  const [refusal, setRefusal] = useState<Refusal>()
  const changes = changesOf(published, items)
  const part = query.trim().toLocaleLowerCase()
  const found = items.filter(({ name }) =>
    name.toLocaleLowerCase().includes(part),
  )
  async function remove(item: Item) {
    setRemoving(true)
    setRefusal(undefined)
    const result = await save((now) => removal.drop(now, item.id))
    setRemoving(false)
    if (typeof result === 'string') setRefusal(result)
    else setRemoved({ item, open: false })
  }
  function rowOf(item: Item) {
    const { id, name } = item
    const { icon, kind, detail } = lookOf(item)
    const change = changes.get(id)
    return {
      id,
      name,
      icon,
      meta:
        change === undefined
          ? kind
          : t(change === 'added' ? 'fieldAdded' : 'fieldUpdated', { kind }),
      detail,
      actionLabel: t('fieldChange'),
      actionAriaLabel: t('fieldEdit', { name }),
      onAction: () => {
        setDialog({ open: true, item })
      },
      menu: {
        label: t('fieldMore', { name }),
        items: (
          <MenuItem
            tone="destructive"
            onSelect={() => {
              setRefusal(undefined)
              setRemoved({ item, open: true })
            }}
          >
            {t('panelRemoveItem')}
          </MenuItem>
        ),
      },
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
            setDialog({
              open: true,
              item: undefined,
              returnFocus: { current: currentTarget },
            })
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
      {dialog &&
        renderDialog({
          item: dialog.item,
          published: published.some(({ id }) => id === dialog.item?.id),
          open: dialog.open,
          returnFocus: dialog.returnFocus,
          onClose: () => {
            setDialog({ ...dialog, open: false })
          },
          // The next opening starts anew.
          onClosed: () => {
            setDialog(undefined)
          },
        })}
      {removed && (
        <ConfirmDialog
          tone="destructive"
          open={removed.open}
          onOpenChange={() => {
            setRemoved({ ...removed, open: false })
          }}
          title={t('fieldRemove', { name: removed.item.name })}
          description={removal.detail}
          confirmLabel={t('panelRemoveItem')}
          cancelLabel={t('stepCancel')}
          pending={removing ? t('memberSaving') : undefined}
          error={
            refusal &&
            (refusal === 'refused' ? removal.refused : refusalText(t, refusal))
          }
          onConfirm={() => {
            void remove(removed.item)
          }}
          onClosed={() => {
            setRemoved(undefined)
          }}
        />
      )}
    </>
  )
}
