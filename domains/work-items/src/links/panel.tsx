import { useMessages } from '@aster/i18n'
import {
  ActionList,
  Button,
  EmptyState,
  PlaceSkeleton,
  type FormDialogProps,
  type NavTarget,
} from '@aster/ui'
import { useState, type ReactNode } from 'react'
import type { RecordPlace, RecordType } from '../record/api'
import type { LinksApi, Relation } from './api'
import { AddLinksDialog } from './dialog'
import { endsOf, groupLinks, idOfLink } from './ends'
import { useLinks } from './use-links'

export type RecordLinksProps = {
  readonly api: LinksApi
  readonly place: RecordPlace
  // The type of the item.
  readonly typeId: string
  readonly types: readonly RecordType[]
  readonly relations: readonly Relation[]
  // This person may not change anything in the project.
  readonly readOnly: boolean
  readonly mark: (typeId: string) => ReactNode
  readonly linkToItem: (recordId: string) => NavTarget
}

// What other items of the project belong to an item, by the kind of relation.
export function RecordLinks({
  api,
  place,
  typeId,
  types,
  relations,
  readOnly,
  mark,
  linkToItem,
}: RecordLinksProps) {
  const t = useMessages()
  const { pages, noteOf, add, remove, refresh } = useLinks(api, place)
  // Each opening starts with a new form, also while the last one fades out.
  const [adding, setAdding] = useState<
    { readonly number: number } & Pick<FormDialogProps, 'open' | 'returnFocus'>
  >()
  // A group that lost its last item stays, so the focus and the undo have their place.
  const [shown, setShown] = useState<ReadonlySet<string>>(new Set())
  const { answer, more } = pages
  if (answer.state === 'loading')
    return <PlaceSkeleton label={t('placesLoading')} />
  if (answer.state === 'failed')
    return (
      <EmptyState
        icon="CircleAlert"
        alert
        title={t('linksFailed')}
        description={t('invitationFailedDetail')}
        action={{ label: t('drawerRetry'), onClick: answer.onRetry }}
      />
    )
  const ends = endsOf(relations, typeId)
  const [first, ...others] = ends
  const items = answer.value.flatMap((page) => page.items)
  const all = groupLinks(ends, items)
  const filled = all.filter((group) => group.items.length > 0)
  if (filled.some(({ end }) => !shown.has(end.key)))
    setShown(new Set([...shown, ...filled.map(({ end }) => end.key)]))
  const groups = all.filter(({ end }) => shown.has(end.key))
  const canAdd = !readOnly && first !== undefined
  const note = first ? undefined : t('linksNoRelations')
  return (
    <div className="flex flex-col gap-4">
      {canAdd && (
        <div className="flex">
          <Button
            icon="Plus"
            onClick={({ currentTarget }) => {
              setAdding({
                number: (adding?.number ?? 0) + 1,
                open: true,
                returnFocus: { current: currentTarget },
              })
            }}
          >
            {t('linksAdd')}
          </Button>
        </div>
      )}
      {groups.length === 0 && !more && (
        <EmptyState
          icon="Link"
          title={t('linksNone')}
          description={canAdd ? t('linksNoneDetail') : note}
        />
      )}
      {groups.map((group) => (
        <ActionList
          key={group.end.key}
          title={group.end.name}
          level={3}
          empty={t('linksGroupEmpty')}
          label={group.end.name}
          rows={group.items.map((item) => ({
            id: idOfLink(item),
            mark: mark(item.record.typeId),
            name: item.record.title,
            to: linkToItem(item.record.id),
            detail: types.find(({ id }) => id === item.record.typeId)?.name,
            ...(!readOnly && {
              actionLabel: t('linksRemove'),
              actionAriaLabel: t('linksRemoveOne', {
                title: item.record.title,
              }),
              onAction: () => {
                remove(item)
              },
            }),
            ...noteOf(item),
          }))}
        />
      ))}
      {more && (
        <div className="flex">
          <Button
            variant="ghost"
            disabled={more.busy}
            keepsFocus
            onClick={more.onLoad}
          >
            {more.failed ? t('inboxMoreFailed') : t('inboxMore')}
          </Button>
        </div>
      )}
      {adding && first && (
        <AddLinksDialog
          key={adding.number}
          api={api}
          place={place}
          ends={[first, ...others]}
          types={types}
          linked={items}
          open={adding.open}
          returnFocus={adding.returnFocus}
          onAdd={add}
          onAdded={refresh}
          onClose={() => {
            setAdding({ ...adding, open: false })
          }}
          onClosed={() => {
            setAdding(undefined)
          }}
        />
      )}
    </div>
  )
}
