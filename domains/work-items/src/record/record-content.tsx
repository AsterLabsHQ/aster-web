import { currentDay, useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/work-items'
import {
  DrawerFooterBar,
  EmptyState,
  isWeekend,
  type EmptyStateProps,
} from '@aster/ui'
import { useRefreshAbout } from '@aster/platform'
import { useState, type ReactNode } from 'react'
import { CommentForm } from '../comments'
import { createPatience, itemChanged } from '../live/feed'
import { useLive } from '../live/use-live'
import { useComposerFiles } from '../files/comment-files'
import { FilesScope } from '../files/scope'
import { WorkItemContent, type ItemTab } from '../content'
import { useSaves } from '../use-saves'
import { RecordBars } from './actions'
import type { CommandProject, ItemApi } from './commands'
import type { RecordDetail, RecordPlace, RecordType } from './api'
import { itemAccess } from './access'
import { useLifecycle } from './use-lifecycle'
import { applyPatch, describeRecord } from './definition'
import { peopleOf, toMention } from './members'
import { draftPlace, useRecordComments } from './use-comments'
import {
  useRecordChanges,
  useRecordHistory,
  type RecordQueue,
} from './use-record'

export type RecordContext = {
  readonly commands: CommandProject
  readonly api: ItemApi
  readonly place: RecordPlace
  // What this person may do there.
  readonly role: 'admin' | 'editor' | 'viewer'
  // The member who is signed in.
  readonly me: string
  // The item has another value now.
  readonly onChanged?: (() => void) | undefined
  readonly onLeave: () => void
  // What loads only for an item with nodes.
  readonly flowOf?:
    | ((detail: RecordDetail, type: RecordType, readOnly: boolean) => ReactNode)
    | undefined
  readonly tabsOf?:
    ((typeId: string, readOnly: boolean) => readonly ItemTab[]) | undefined
}

// What a page and a drawer show of one item. Give it the item as its key.
export function RecordContent({
  detail,
  type,
  queue,
  context: {
    api,
    place,
    role,
    me,
    onChanged,
    onLeave,
    flowOf,
    tabsOf,
    commands,
  },
  children,
}: {
  detail: RecordDetail
  type: RecordType
  queue: RecordQueue
  context: RecordContext
  children: (parts: {
    readonly heading: string
    readonly title: string
    readonly content: ReactNode
    readonly footer: ReactNode
  }) => ReactNode
}) {
  const t = useMessages()
  const locale = useLocale()
  const [today] = useState(currentDay)
  const people = peopleOf(detail.members, me)
  const readOnly = role === 'viewer'
  const access = itemAccess(detail.record, readOnly)
  const comments = useRecordComments(api, place, me)
  const files = useComposerFiles(comments.desk, draftPlace)
  const history = useRecordHistory(api, place)
  function refreshHistory() {
    void history.refresh()
    onChanged?.()
  }
  const refreshAbout = useRefreshAbout()
  const [patience] = useState(createPatience)
  const { projectId, recordId } = place
  useLive(
    api,
    projectId,
    () => [recordId],
    (news) => {
      const { kept } = queue
      const old = itemChanged(news, recordId, kept.get()?.record.revision)
      if (!old) return
      void refreshAbout('detail', [projectId, recordId], ['record'])
      // An open editor saves with the revision that the person began with. The server
      // then refuses to replace what somebody else wrote meanwhile.
      if (old === 'item')
        patience.run(() => {
          void kept.refresh()
        })
    },
  )
  const actions = { api, place, queue, onChanged }
  const { act, archived } = useLifecycle(actions, onLeave)
  const changes = useRecordChanges(
    api,
    place,
    type,
    queue,
    refreshHistory,
    archived,
  )
  const saves = useSaves(changes.save)
  const described = describeRecord(
    detail,
    type,
    {
      owner: t('gridOwner'),
      schedule: t('gridSchedule'),
      estimate: t('gridEstimate'),
    },
    readOnly,
  )
  const item = changes.waiting.reduce(
    (current, { patch }) => applyPatch(current, patch),
    described.item,
  )
  const heading = item.key === '' ? type.name : item.key
  const title = [item.key, item.title].filter(Boolean).join(' ')
  const mentions = detail.members.map(toMention)
  return children({
    heading,
    title,
    footer: access.comments && (
      <DrawerFooterBar>
        <CommentForm
          // Nobody calls themselves.
          mentions={mentions.filter(({ id }) => id !== me)}
          people={people}
          files={files}
          text={comments.draft}
          onTextChange={comments.setDraft}
          onSend={(message) => {
            comments.add(message)
          }}
        />
      </DrawerFooterBar>
    ),
    content: (
      <FilesScope
        scope={{
          api: api.files,
          desk: comments.desk,
          projectId: place.projectId,
          recordId: place.recordId,
        }}
      >
        <WorkItemContent
          key={type.id}
          onEditing={patience.setBusy}
          notices={
            <RecordBars
              linkTo={commands.linkTo}
              item={actions}
              act={act}
              detail={detail}
              today={today}
            />
          }
          kind={type.name}
          flow={
            detail.record.hasNodeFlow === true &&
            flowOf?.(detail, type, !access.edit)
          }
          tabs={tabsOf?.(type.id, !access.edit)}
          layout={described.layout}
          detail={{
            item,
            mentions,
            recordFeed: {
              detail,
              type,
              people,
              today,
              comments,
              history,
              readOnly: !access.comments,
            },
            onCorrect: access.comments ? comments.correct : undefined,
          }}
          page={{
            locale,
            today,
            calendar: { isNonWorking: isWeekend },
            schema: {
              statuses: described.statuses,
              fields: described.fields,
              roles: {},
              card: [],
              kind: type.name,
              people,
            },
            saves,
            locked: described.readOnly,
          }}
        />
      </FilesScope>
    ),
  })
}

export function RecordFailed({ onRetry }: { onRetry: () => void }) {
  const t = useMessages()
  return (
    <EmptyState
      level={2}
      icon="CircleAlert"
      title={t('recordNotLoaded')}
      description={t('invitationFailedDetail')}
      action={{ label: t('drawerRetry'), onClick: onRetry }}
    />
  )
}

// It does not exist, or this person cannot see it. The server does not say which.
export function RecordGone({ action }: Pick<EmptyStateProps, 'action'>) {
  const t = useMessages()
  return (
    <EmptyState
      level={2}
      icon="CircleHelp"
      title={t('placeGone')}
      description={t('placeGoneDetail')}
      action={action}
    />
  )
}
