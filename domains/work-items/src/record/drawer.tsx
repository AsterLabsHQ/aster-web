import { useMessages } from '@aster/i18n/work-items'
import { useAnswer, type Answer } from '@aster/platform'
import {
  Breadcrumb,
  DetailDrawer,
  DrawerBody,
  IconButton,
  ItemBody,
  ItemSkeleton,
  type DetailDrawerProps,
  type NavTarget,
} from '@aster/ui'
import { useState } from 'react'
import { RecordActions } from './actions'
import type { ItemApi, RecordRead, RecordPlace, RecordType } from './api'
import {
  RecordArchived,
  RecordContent,
  RecordFailed,
  RecordGone,
  type RecordContext,
} from './record-content'
import { recordReading, useRecordQueue } from './use-record'

export type RecordProject = {
  readonly name: string
  readonly href: string
  readonly archive: NavTarget
  // This person may not change anything in it.
  readonly readOnly: boolean
  readonly types: readonly RecordType[]
  readonly flowOf?: RecordContext['flowOf']
  readonly tabsOf?: RecordContext['tabsOf']
}

export type RecordDrawerProps = {
  readonly open: boolean
  readonly api: ItemApi
  // The member who is signed in.
  readonly me: string
  // Stays while the drawer slides out.
  readonly place: RecordPlace
  // Not every person in a project sees its space.
  readonly space: string | undefined
  // `null`: it does not exist, or this person cannot see it.
  readonly project: Answer<RecordProject | null>
  // The address needs the project.
  readonly onOpenPage: (() => void) | undefined
  readonly onClose: () => void
  // Something of the item is different now.
  readonly onChanged: () => void
} & Pick<DetailDrawerProps, 'focusRequest' | 'returnFocus'>

// The same item as on its page, beside the list or the chart that it was opened from.
export function RecordDrawer({
  open,
  api,
  me,
  place,
  space,
  project,
  onOpenPage,
  onClose,
  onChanged,
  focusRequest,
  returnFocus,
}: RecordDrawerProps) {
  const t = useMessages()
  const queue = useRecordQueue(api, place)
  const [width, setWidth] = useState<number>()
  const [retried, setRetried] = useState<{
    readonly after: object | undefined
  }>()
  const answer: Answer<RecordRead> = useAnswer({
    ...recordReading(api, place),
    select: (value) => value,
  })
  const found = project.state === 'ready' ? project.value : undefined
  const value = answer.state === 'ready' ? answer.value : undefined
  const detail = value && 'record' in value ? value : undefined
  const archived = found && value && 'archived' in value ? value : undefined
  const type = found?.types.find(({ id }) => id === detail?.record.typeId)
  const failed = [project, answer].filter(({ state }) => state === 'failed')
  const loading =
    value !== null &&
    found !== null &&
    [project, answer].some(({ state }) => state === 'loading')
  function retry() {
    for (const one of failed) if (one.state === 'failed') one.onRetry()
    // The button leaves with the message, so the drawer takes the focus.
    setRetried({ after: focusRequest })
  }
  const heading =
    detail && type
      ? (detail.record.displayCode ?? type.name)
      : failed.length > 0
        ? t('recordNotLoaded')
        : loading
          ? t('placesLoading')
          : archived
            ? t('recordInArchive')
            : t('recordGone')
  const title =
    detail && type
      ? [detail.record.displayCode, detail.record.title]
          .filter(Boolean)
          .join(' ')
      : heading
  return (
    <DetailDrawer
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      title={title}
      itemKey={place.recordId}
      width={width}
      onWidthChange={setWidth}
      focusRequest={retried?.after === focusRequest ? retried : focusRequest}
      returnFocus={returnFocus}
      labels={{ close: t('close'), resize: t('drawerResize') }}
      breadcrumb={
        <Breadcrumb
          label={t('pathLabel')}
          more={t('pathMore')}
          items={[
            ...(space === undefined ? [] : [{ id: 'space', text: space }]),
            ...(found ? [{ id: 'project', text: found.name }] : []),
            { id: 'item', text: heading },
          ]}
        />
      }
      actions={
        <>
          {found && detail && type && (
            <RecordActions
              key={place.recordId}
              item={{ api, place, queue, onChanged }}
              detail={detail}
              href={found.href}
              onLeave={onClose}
            />
          )}
          <IconButton
            icon="Maximize2"
            label={t('drawerOpenPage')}
            disabled={!onOpenPage}
            onClick={onOpenPage}
          />
        </>
      }
    >
      {found && detail && type ? (
        <RecordContent
          key={place.recordId}
          detail={detail}
          type={type}
          queue={queue}
          context={{
            api,
            place,
            me,
            readOnly: found.readOnly,
            onChanged,
            onLeave: onClose,
            flowOf: found.flowOf,
            tabsOf: found.tabsOf,
          }}
        >
          {({ content, footer }) => (
            <DrawerBody footer={footer}>{content}</DrawerBody>
          )}
        </RecordContent>
      ) : (
        <DrawerBody key="notice">
          {failed.length > 0 ? (
            <RecordFailed onRetry={retry} />
          ) : loading ? (
            <ItemBody>
              <ItemSkeleton label={heading} workflow={false} />
            </ItemBody>
          ) : found && archived ? (
            <RecordArchived
              key={place.recordId}
              item={{ api, place, queue, onChanged }}
              record={archived}
              archive={found.archive}
            />
          ) : (
            <RecordGone />
          )}
        </DrawerBody>
      )}
    </DetailDrawer>
  )
}
