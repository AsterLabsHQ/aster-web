import { useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/project-settings'
import {
  ActionList,
  Button,
  Description,
  EmptyState,
  entryIconName,
  OrderedList,
  PlaceSkeleton,
  useOpening,
  ViewFilters,
  type ButtonProps,
  type OrderedRow,
} from '@aster/ui'
import { useState } from 'react'
import type { Entry, ItemType, Refusal } from '../api'
import { refusalText } from '../refusal-text'
import type { SectionProps } from '../section-props'
import { useRemoval } from '../use-removal'
import { EntryDialog } from './dialog'
import {
  dropEntry,
  orderEntries,
  typesWithoutEntry,
  type Entries,
} from './edit'
import { useNavigation } from './use-navigation'

// A new entry can be for a type that has none.
type Opened = { readonly entry?: Entry; readonly type?: ItemType }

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
    <EntryList
      entries={answer.value}
      settings={settings}
      save={save}
      api={api}
      projectId={projectId}
    />
  )
}

function EntryList({
  entries,
  settings: { published, draft },
  save,
  api,
  projectId,
}: {
  readonly entries: Entries
} & Pick<ReturnType<typeof useNavigation>, 'save'> &
  Pick<SectionProps, 'api' | 'projectId' | 'settings'>) {
  const t = useMessages()
  const list = new Intl.ListFormat(useLocale(), { type: 'unit' })
  const { start, now: dialog } = useOpening<Opened>()
  // The row that somebody pressed can be gone afterwards. This button stays.
  const [add] = useState<NonNullable<ButtonProps['triggerRef']>>({
    current: null,
  })
  const { ask, dialog: asking } = useRemoval(
    {
      drop: dropEntry,
      detail: t('entryRemoveDetail'),
      returnFocus: add,
    },
    save,
  )
  const [refusal, setRefusal] = useState<Refusal>()
  // The order that is on its way to the server.
  const [order, setOrder] = useState<readonly string[]>()
  const opened = dialog?.value.entry
  const current = entries.find(({ id }) => id === opened?.id)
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
    if (refused !== 'missing') setRefusal(refused)
  }
  function rowOf(entry: Entry): OrderedRow {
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
      onAction: ({ currentTarget }) => {
        start({ entry }, { current: currentTarget })
      },
      removeLabel: t('optionRemove', { name }),
      onRemove: ({ currentTarget }) => {
        ask(entry, { current: currentTarget })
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
          disabled={order !== undefined}
          triggerRef={add}
          onClick={() => {
            start({}, add)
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
          error={refusal && refusalText(t, refusal)}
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
            onAction: ({ currentTarget }) => {
              if (order === undefined)
                start({ type }, { current: currentTarget })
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
          key={dialog.number}
          entry={current ?? opened}
          gone={opened !== undefined && current === undefined}
          type={dialog.value.type}
          types={types}
          api={api}
          projectId={projectId}
          save={save}
          open={dialog.open}
          returnFocus={dialog.returnFocus}
          onClose={dialog.onClose}
          onSaved={() => {
            // The type that had no entry leaves its list.
            dialog.closeTo(dialog.value.type ? add : dialog.returnFocus)
          }}
          onClosed={dialog.onClosed}
        />
      )}
      {asking}
    </>
  )
}
