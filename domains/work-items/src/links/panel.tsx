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
  const { pages, noteOf, remove, refresh } = useLinks(api, place)
  const [adding, setAdding] =
    useState<Pick<FormDialogProps, 'open' | 'returnFocus'>>()
  const { answer, more } = pages
  if (answer.state === 'loading')
    return <PlaceSkeleton label={t('placesLoading')} />
  if (answer.state === 'failed')
    return (
      <EmptyState
        icon="CircleAlert"
        title={t('linksFailed')}
        description={t('invitationFailedDetail')}
        action={{ label: t('drawerRetry'), onClick: answer.onRetry }}
      />
    )
  const ends = endsOf(relations, typeId)
  const [first, ...others] = ends
  const items = answer.value.flatMap((page) => page.items)
  const groups = groupLinks(ends, items)
  const canAdd = !readOnly && first !== undefined
  return (
    <div className="flex flex-col gap-4">
      {canAdd && (
        <div className="flex">
          <Button
            icon="Plus"
            onClick={({ currentTarget }) => {
              setAdding({ open: true, returnFocus: { current: currentTarget } })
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
          description={first ? t('linksNoneDetail') : t('linksNoRelations')}
        />
      )}
      {groups.map((group) => (
        <ActionList
          key={group.end.key}
          title={group.end.name}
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
          api={api}
          place={place}
          ends={[first, ...others]}
          types={types}
          linked={items}
          open={adding.open}
          returnFocus={adding.returnFocus}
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
