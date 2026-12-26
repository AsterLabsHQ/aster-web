import { currentDay } from '@aster/i18n'
import { useMessages } from '@aster/i18n/work-items'
import { usePages } from '@aster/platform'
import {
  EmptyState,
  GroupedLinkList,
  LoadMore,
  PageHeader,
  PlaceSkeleton,
  type GroupedLinkRow,
  type NavTarget,
} from '@aster/ui'
import { CircleCheck, Rocket } from '@aster/ui/icons'
import { useLayoutEffect, useState, type ReactNode } from 'react'
import { useDateTexts } from '../dates'
import type { RecordType } from '../record/api'
import type { Sprint, SprintsApi } from './api'
import { sprintsByState } from './groups'
import { stateText, timeFacts } from './texts'

export type SprintsPageProps = {
  readonly api: SprintsApi
  readonly project: { readonly id: string; readonly name: string }
  readonly types: readonly RecordType[]
  readonly sidebarButton?: ReactNode
  // What a person can do here. A change shows once it is told.
  readonly actions?: (onChanged: () => void) => ReactNode
  readonly onTitle: (title: string) => void
  readonly linkTo: (sprintId: string) => NavTarget
}

// The sprints of a project: those that run, those to come, and those that are over.
export function SprintsPage({
  api,
  project,
  types,
  sidebarButton,
  actions,
  onTitle,
  linkTo,
}: SprintsPageProps) {
  const t = useMessages()
  const title = t('sprintsOf', { project: project.name })
  useLayoutEffect(() => {
    onTitle(title)
  }, [onTitle, title])
  const [today] = useState(currentDay)
  const dates = useDateTexts(today)
  const { answer, more, refresh } = usePages({
    kind: 'detail',
    name: ['sprints', project.id],
    staleTime: 0,
    read: (cursor, signal) => api.list(project.id, cursor, signal),
  })
  function readAgain() {
    void refresh()
  }
  // One kind of sprint needs no name.
  const several = new Set<string>()
  if (answer.state === 'ready')
    for (const { items } of answer.value)
      for (const { typeId } of items) several.add(typeId)

  function row(sprint: Sprint): GroupedLinkRow {
    const { id, displayCode, state, itemCount, completedItemCount } = sprint
    const facts = [
      ...timeFacts(t, sprint, today, dates),
      ...(several.size > 1
        ? types
            .filter((type) => type.id === sprint.typeId)
            .map(({ name }) => name)
        : []),
    ]
    const done = t('sprintDone', {
      done: completedItemCount,
      count: itemCount,
    })
    return {
      id,
      to: linkTo(id),
      mark: state === 'completed' ? <CircleCheck /> : <Rocket />,
      code: displayCode,
      title: sprint.title,
      finished: state === 'completed',
      facts,
      progress:
        itemCount > 0
          ? { value: completedItemCount, max: itemCount }
          : undefined,
      end: {
        text: t('sprintShare', { done: completedItemCount, count: itemCount }),
        full: done,
        tone: 'quiet',
      },
      hint: [...facts, done].reduce(
        (value, summary) => t('timelineLinkSummary', { value, summary }),
        sprint.title,
      ),
    }
  }
  function content() {
    if (answer.state === 'loading')
      return <PlaceSkeleton label={t('placesLoading')} />
    if (answer.state === 'failed')
      return (
        <EmptyState
          level={2}
          icon="CircleAlert"
          title={t('sprintsFailed')}
          description={t('invitationFailedDetail')}
          action={{ label: t('drawerRetry'), onClick: answer.onRetry }}
        />
      )
    const sprints = answer.value.flatMap(({ items }) => items)
    if (sprints.length === 0)
      return (
        <EmptyState
          level={2}
          icon="Rocket"
          title={t('sprintsNone')}
          description={t('sprintsNoneDetail')}
        />
      )
    return (
      <GroupedLinkList
        groups={sprintsByState(sprints).map((group) => ({
          id: group.state,
          title: stateText(t, group.state),
          rows: group.sprints.map(row),
        }))}
        footer={
          <LoadMore
            more={more}
            labels={{
              load: t('inboxMore'),
              failed: t('inboxMoreFailed'),
              all: t('sprintsAll'),
            }}
          />
        }
      />
    )
  }
  return (
    <>
      <PageHeader
        title={title}
        mark={<Rocket />}
        actions={actions?.(readAgain)}
        sidebarButton={sidebarButton}
      />
      {content()}
    </>
  )
}
