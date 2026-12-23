import {
  Board,
  type BoardCard,
  type BoardColumn,
  type BoardFact,
  type BoardList,
} from '@aster/board'
import { useMessages } from '@aster/i18n'
import { diffDays } from '@aster/ui'
import { useState } from 'react'
import { useDateTexts } from '../dates'
import { useViewFields } from '../fields'
import { toPerson, usePersonOf } from '../people'
import type { WorkItem, WorkItemGroup } from '../types'
import { useViewLabels } from '../view-labels'
import type { ViewContext, ViewProps } from '../view-props'
import { useSelection } from './selection'

function useCard({ schema, today }: ViewContext) {
  const t = useMessages()
  const texts = useDateTexts(today)
  const personOf = usePersonOf(schema.people)
  function note({ due, status }: WorkItem): BoardCard['note'] {
    if (!due) return undefined
    const late = diffDays(due, today)
    const done = schema.statuses.some(({ id, done }) => done && id === status)
    return late > 0 && !done
      ? { tone: 'destructive', text: t('gridLate', { count: late }) }
      : { text: texts.date(due) }
  }
  return (item: WorkItem): BoardCard => {
    const person = personOf(item.owner)
    const options = schema.labels.filter(({ id }) => item.labels.includes(id))
    const facts: BoardFact[] = []
    if (options.length > 0)
      facts.push({
        field: t('gridTags'),
        icon: 'Bookmark',
        content: {
          kind: 'options',
          options,
          overflowText: (count) => t('gridMore', { count }),
          overflowLabel: (count) => t('gridMoreLabel', { count }),
        },
      })
    if (item.estimate !== undefined)
      facts.push({
        field: t('gridEstimate'),
        icon: 'Hash',
        content: {
          kind: 'number',
          text: t('itemsHours', { hours: item.estimate }),
        },
      })
    return {
      id: item.id,
      key: item.key,
      title: item.title,
      type: item.type,
      priority: schema.priorities.find(({ id }) => id === item.priority),
      facts,
      person: person ? toPerson(person) : null,
      note: note(item),
    }
  }
}

function toggled(ids: ReadonlySet<string>, id: string) {
  const next = new Set(ids)
  if (!next.delete(id)) next.add(id)
  return next
}

export default function BoardView({ context: props }: ViewProps) {
  const { board, schema, query, opened, focusRef, onOpen, onCreate } = props
  const t = useMessages()
  const fields = useViewFields(schema)
  const { joinValues } = useViewLabels()
  const card = useCard(props)
  const selected = useSelection(
    board.key,
    board.columns.reduce((sum, { count }) => sum + count, 0),
    props,
  )
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set())
  const [closedLanes, setClosedLanes] = useState<ReadonlySet<string>>(new Set())
  const choices = new Map([
    ['status', schema.statuses],
    ['priority', schema.priorities],
    ['labels', schema.labels],
  ])
  function mark(
    field: string,
    { id, blank }: WorkItemGroup,
  ): BoardColumn['mark'] {
    if (field === 'owner') {
      if (blank) return { kind: 'unassigned' }
      const person = schema.people.find(id)
      return person && { kind: 'person', ...toPerson(person) }
    }
    const choice = choices.get(field)?.find((one) => one.id === id)
    if (choice) return { kind: 'option', hue: choice.hue }
    const source = fields.find((one) => one.id === field)
    return source && { kind: 'icon', icon: source.icon }
  }
  function head<Group extends WorkItemGroup>(
    group: Group,
    field: string,
    collapsed: ReadonlySet<string>,
  ) {
    const shown = mark(field, group)
    return {
      ...group,
      title: shown?.kind === 'unassigned' ? t('boardUnassigned') : group.title,
      mark: shown,
      collapsed: collapsed.has(group.id),
      addable: true,
    }
  }
  const { laneField } = board
  const lanes =
    laneField === undefined
      ? undefined
      : board.lanes?.map((lane) => head(lane, laneField, closedLanes))
  const sorted = query.sort.flatMap(({ fieldId }) =>
    fields.filter(({ id }) => id === fieldId).map(({ label }) => label),
  )
  const shared = {
    label: t('boardLabel'),
    resultKey: board.key,
    columns: board.columns.map((column) => head(column, board.field, closed)),
    cardIds: board.ids,
    locateCard: board.locate,
    getCard: (list: BoardList, index: number) => {
      const item = board.item(list, index)
      return item && card(item)
    },
    onRangeChange: board.onRangeChange,
    onOpen,
    opened,
    focusRef,
    onColumnToggle: (id: string) => {
      setClosed(toggled(closed, id))
    },
    onAdd: onCreate,
    selection: selected.selection,
    onSelectionChange: selected.onSelectionChange,
    bulkBar: selected.bulkBar,
    moving: {
      order: sorted.length > 0 ? ('sorted' as const) : ('manual' as const),
      targets: board.targets,
      onMove: board.onMove,
      labels: {
        moveTo: t('boardMoveTo'),
        up: t('reorderUp'),
        down: t('reorderDown'),
        sortedBy:
          sorted.length > 0
            ? t('boardSorted', { fields: joinValues(sorted) })
            : '',
        pending: t('boardMoving'),
        moved(
          { key, count }: { key: string; count: number },
          { column, lane }: { column?: string; lane?: string },
        ) {
          const record = count > 1 ? t('gridItems', { count }) : key
          if (column === undefined)
            return t('boardMovedLane', { record, lane: lane ?? '' })
          return lane === undefined
            ? t('boardMoved', { record, column })
            : t('boardMovedBoth', { record, column, lane })
        },
      },
    },
    labels: {
      showMore: (count: number) => t('boardShowMore', { count }),
      loading: t('boardLoading'),
      unassigned: t('boardUnassigned'),
      empty: t('boardEmpty'),
      add: (column: string) => t('boardAdd', { column }),
      expand: (column: string) => t('boardExpand', { column }),
      collapse: (column: string) => t('boardCollapse', { column }),
      count: (count: number, limit?: number) =>
        limit === undefined
          ? t('badgeCount', { count })
          : t('boardLimit', { count, limit }),
      overLimit: (count: number, limit: number) =>
        t('boardExceeded', { count, over: count - limit }),
    },
  }
  return lanes ? (
    <Board
      {...shared}
      lanes={lanes}
      onLaneToggle={(id) => {
        setClosedLanes(toggled(closedLanes, id))
      }}
    />
  ) : (
    <Board {...shared} />
  )
}
