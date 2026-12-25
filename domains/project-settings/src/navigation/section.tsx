import { useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/project-settings'
import {
  ActionList,
  Button,
  ConfirmDialog,
  Description,
  EmptyState,
  entryIconName,
  OrderedList,
  PlaceSkeleton,
  ViewFilters,
  type ButtonProps,
  type FormDialogProps,
} from '@aster/ui'
import { useState } from 'react'
import type { Entry, ItemType, Refusal } from '../api'
import { refusalText } from '../refusal-text'
import type { SectionProps } from '../section-props'
import { EntryDialog } from './dialog'
import { dropEntry, orderEntries, typesWithoutEntry } from './edit'
import { useNavigation } from './use-navigation'

type Opened = Pick<FormDialogProps, 'open' | 'returnFocus'> & {
  readonly entry?: Entry
  readonly type?: ItemType
}

// The entries through which people find the items of a project. They have no draft.
export function NavigationSection({ api, projectId, settings }: SectionProps) {
  const t = useMessages()
  const { answer, save } = useNavigation(api, projectId)
  if (answer.state === 'loading')
    return <PlaceSkeleton label={t('placesLoading')} />
  if (answer.state === 'failed')
    return (
      <EmptyState
        level={2}
        icon="CircleAlert"
        title={t('placesFailed')}
        description={t('invitationFailedDetail')}
        action={{ label: t('drawerRetry'), onClick: answer.onRetry }}
      />
    )
  return (
    <Entries
      entries={answer.value}
      settings={settings}
      save={save}
      newId={api.newId}
    />
  )
}

function Entries({
  entries,
  settings: { published, draft },
  save,
  newId,
}: {
  readonly entries: readonly Entry[]
  readonly newId: () => string
} & Pick<ReturnType<typeof useNavigation>, 'save'> &
  Pick<SectionProps, 'settings'>) {
  const t = useMessages()
  const list = new Intl.ListFormat(useLocale(), { type: 'unit' })
  const [dialog, setDialog] = useState<Opened>()
  const [removal, setRemoval] = useState<
    Pick<Opened, 'open' | 'returnFocus'> & { readonly entry: Entry }
  >()
  // The row that somebody pressed can be gone afterwards. This button stays.
  const [add] = useState<NonNullable<ButtonProps['triggerRef']>>({
    current: null,
  })
  const [pending, setPending] = useState(false)
  const [refusal, setRefusal] = useState<Refusal>()
  // The order that is on its way to the server.
  const [order, setOrder] = useState<readonly string[]>()
  const { types } = published.definition
  const shown = order ? orderEntries(entries, order) : entries
  const waiting = typesWithoutEntry(published.definition, entries)
  const unpublished = draft.definition.types
    .filter(({ id }) => !types.some((type) => type.id === id))
    .map(({ name }) => name)
  async function reorder(ids: readonly string[]) {
    setOrder(ids)
    setRefusal(undefined)
    const refused = await save((now) => orderEntries(now, ids))
    setOrder(undefined)
    setRefusal(refused)
  }
  async function remove(entry: Entry) {
    setPending(true)
    setRefusal(undefined)
    const refused = await save((now) => dropEntry(now, entry.id))
    setPending(false)
    setRefusal(refused)
    if (!refused) setRemoval({ entry, open: false, returnFocus: add })
  }
  function rowOf(entry: Entry) {
    const { id, name, typeId, icon, hidden, visibleGroupIds = [] } = entry
    const type = types.find((one) => one.id === typeId)
    return {
      id,
      name,
      icon: entryIconName(icon),
      details: [
        type?.name,
        hidden ? t('entryHidden') : undefined,
        visibleGroupIds.length > 0 ? t('entryGroups') : undefined,
      ].filter((part) => part !== undefined),
      actionLabel: t('fieldChange'),
      actionAriaLabel: t('fieldEdit', { name }),
      onAction: () => {
        setDialog({ open: true, entry })
      },
      removeLabel: t('optionRemove', { name }),
      onRemove: () => {
        setRefusal(undefined)
        setRemoval({ entry, open: true })
      },
    }
  }
  return (
    <>
      <Description>{t('entryAtOnce')}</Description>
      <ViewFilters>
        <Button
          icon="Plus"
          variant="secondary"
          triggerRef={add}
          onClick={() => {
            setDialog({ open: true, returnFocus: add })
          }}
        >
          {t('entryNew')}
        </Button>
      </ViewFilters>
      {shown.length > 0 ? (
        <OrderedList
          label={t('entries')}
          rows={shown.map(rowOf)}
          busy={order !== undefined}
          error={
            refusal && !removal && !dialog ? refusalText(t, refusal) : undefined
          }
          labels={{
            move: (name) => t('reorderMove', { name }),
            position: (name, position, total) =>
              t('reorderPosition', { name, position, total }),
            up: t('reorderUp'),
            down: t('reorderDown'),
          }}
          onReorder={(ids) => {
            void reorder(ids)
          }}
        />
      ) : (
        <EmptyState
          level={2}
          icon="List"
          title={t('entriesNone')}
          description={t('entriesNoneDetail')}
        />
      )}
      {waiting.length > 0 && (
        <ActionList
          label={t('entriesMissing')}
          title={t('entriesMissing')}
          rows={waiting.map((type) => ({
            id: type.id,
            name: type.name,
            detail: t('entriesMissingDetail'),
            actionLabel: t('entryAdd'),
            actionAriaLabel: t('entryAddFor', { name: type.name }),
            onAction: () => {
              setDialog({ open: true, type })
            },
          }))}
        />
      )}
      {unpublished.length > 0 && (
        <Description>
          {t('entryUnpublished', { types: list.format(unpublished) })}
        </Description>
      )}
      {dialog && (
        <EntryDialog
          entry={dialog.entry}
          type={dialog.type}
          types={types}
          newId={newId}
          save={save}
          open={dialog.open}
          returnFocus={dialog.returnFocus}
          onClose={() => {
            setDialog({ ...dialog, open: false })
          }}
          onSaved={() => {
            setDialog({
              ...dialog,
              open: false,
              returnFocus: dialog.type ? add : dialog.returnFocus,
            })
          }}
          onClosed={() => {
            setDialog(undefined)
          }}
        />
      )}
      {removal && (
        <ConfirmDialog
          tone="destructive"
          open={removal.open}
          returnFocus={removal.returnFocus}
          onOpenChange={() => {
            setRefusal(undefined)
            setRemoval({ ...removal, open: false })
          }}
          title={t('fieldRemove', { name: removal.entry.name })}
          description={t('entryRemoveDetail')}
          confirmLabel={t('panelRemoveItem')}
          cancelLabel={t('stepCancel')}
          pending={pending ? t('memberSaving') : undefined}
          error={refusal && refusalText(t, refusal)}
          onConfirm={() => {
            void remove(removal.entry)
          }}
          onClosed={() => {
            setRemoval(undefined)
          }}
        />
      )}
    </>
  )
}
