import type { useMessages, Message } from '@aster/i18n/work-items'
import {
  formatCalendarDate,
  parseCalendarDate,
  type CalendarDate,
  type GroupedLinkListProps,
  type GroupedLinkRow,
  type NavTarget,
} from '@aster/ui'
import { Bookmark, CircleCheck } from '@aster/ui/icons'
import { statusHue } from '../record/hues'
import type { RecordPlace } from '../record/api'
import type { MyWorkItem, WorkOrder, WorkPage } from './api'
import { byDueDate, byProject, type Period } from './groups'
import { stateOf } from './states'

type Say = ReturnType<typeof useMessages>
const headings: Record<Period, Message> = {
  overdue: 'mineOverdue',
  today: 'timelineToday',
  week: 'chartWeek',
  later: 'mineLater',
  undated: 'mineUndated',
}

export function nodeTexts(
  reasons: MyWorkItem['reasons'],
  t: Say,
  date: (iso: string) => string,
) {
  const nodes = reasons.flatMap(({ kind, nodeName, dueDate }) =>
    kind === 'node' && nodeName !== undefined
      ? [{ name: nodeName, dueDate }]
      : [],
  )
  const [first, second] = nodes
  if (!first) return
  const pair = (a: string, b: string) =>
    t('viewValues', { first: a, second: b })
  const names = second ? pair(first.name, second.name) : first.name
  const brief =
    nodes.length > 2
      ? t('mineMore', { names, count: nodes.length - 2 })
      : t(second ? 'mineNodes' : 'mineNode', { names })
  // The item has one due date. A node can have a different one.
  const full = nodes
    .map(({ name, dueDate }) =>
      t('mineNodeDate', {
        name,
        date: dueDate === undefined ? t('mineUndated') : date(dueDate),
      }),
    )
    .reduce(pair)
  return { brief, full: t(second ? 'mineNodes' : 'mineNode', { names: full }) }
}

type Display = {
  readonly t: Say
  readonly finishedLabel: string
  // Finished work of the past is not overdue, and the totals do not tell it apart.
  readonly includeCompleted: boolean
  // All rows have the state that the list was asked for.
  readonly sameState: boolean
  readonly today: CalendarDate
  readonly weekStartsOn: 0 | 1
  readonly date: (day: CalendarDate) => string
  readonly linkTo: (
    spaceId: string,
    projectId: string,
    recordId: string,
  ) => NavTarget
  readonly onOpen: (place: RecordPlace) => void
}

export function rowsOf(
  pages: readonly WorkPage[],
  sort: WorkOrder,
  {
    t,
    today,
    weekStartsOn,
    date,
    linkTo,
    onOpen,
    finishedLabel,
    includeCompleted,
    sameState,
  }: Display,
): GroupedLinkListProps['groups'] {
  const now = formatCalendarDate(today)
  const day = (iso: string) => date(parseCalendarDate(iso))
  function endOf(
    dueDate: string | undefined,
    finished: boolean,
  ): GroupedLinkRow['end'] {
    if (dueDate === undefined) return
    const text = day(dueDate)
    if (finished) return { text, full: text, tone: 'quiet' }
    if (dueDate < now)
      return { text, full: t('minePastDue', { date: text }), tone: 'danger' }
    if (dueDate === now)
      return { text, full: t('mineDueToday', { date: text }), tone: 'strong' }
    return { text, full: text, tone: 'quiet' }
  }

  function row(item: MyWorkItem): GroupedLinkRow {
    const {
      project,
      record,
      typeName,
      statusName,
      statusColor,
      statusCategory,
    } = item
    const { title, displayCode } = record
    const finished = statusCategory === 'done'
    const nodes = nodeTexts(item.reasons, t, day)
    const end = endOf(item.dueDate, finished)
    const projectName = sort === 'project' ? undefined : project.name
    const state = sameState ? undefined : stateOf(item.reasons, t)
    const facts = [typeName, nodes?.brief, state, projectName].filter(
      (text) => text !== undefined,
    )
    const heading =
      displayCode === undefined ? title : displayCode + ' ' + title
    const hint = [
      typeName,
      nodes?.full,
      state,
      statusName,
      projectName,
      end?.full,
    ]
      .filter((text) => text !== undefined)
      .reduce(
        (value, summary) => t('timelineLinkSummary', { value, summary }),
        heading,
      )
    return {
      id: record.id,
      to: {
        href: linkTo(project.spaceId, project.id, record.id).href,
        onFollow: () => {
          onOpen({ projectId: project.id, recordId: record.id })
        },
      },
      mark: finished ? (
        <CircleCheck aria-label={finishedLabel} />
      ) : (
        <Bookmark />
      ),
      finished,
      code: displayCode,
      title,
      facts,
      tag:
        statusName === undefined
          ? undefined
          : {
              label: statusName,
              hue: statusHue(statusColor, statusCategory),
              variant: finished ? 'solid' : 'subtle',
            },
      end,
      hint,
    }
  }

  return sort === 'project'
    ? byProject(pages).map(({ id, name, items }) => ({
        id,
        title: name,
        rows: items.map(row),
      }))
    : byDueDate(pages, today, weekStartsOn).map(({ period, count, items }) => ({
        id: period,
        title: t(
          includeCompleted && period === 'overdue'
            ? 'mineEarlier'
            : headings[period],
        ),
        count: t('mineCount', { count }),
        rows: items.map(row),
      }))
}
