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
import { fieldIcon, fieldOf, toTag, useFieldTexts } from '../field-kinds'
import { useViewFields } from '../fields'
import { toPerson, useNames, useOwnerOf, usePersonOf } from '../people'
import type { WorkItem, WorkItemField, WorkItemGroup } from '../types'
import { datesOf, flagOf, idsOf, textOf } from '../values'
import { useViewLabels } from '../view-labels'
import type { BoardContext, ViewContext } from '../view-props'
import { useSelection } from './selection'

function useCard({ schema, today }: ViewContext) {
  const t = useMessages()
  const texts = useDateTexts(today)
  const { amount } = useFieldTexts()
  const personOf = usePersonOf(schema.people)
  const names = useNames()
  const ownerOf = useOwnerOf(schema)
  const { fields, roles, statuses } = schema
  const priority = fieldOf(schema, roles.priority)
  const more = {
    overflowText: (count: number) => t('gridMore', { count }),
    overflowLabel: (count: number) => t('gridMoreLabel', { count }),
  }
  function note(item: WorkItem): BoardCard['note'] {
    const { end } = datesOf(item, roles.schedule)
    if (!end) return undefined
    const late = diffDays(end, today)
    const done = statuses.some(({ id, done }) => done && id === item.status)
    return late > 0 && !done
      ? { tone: 'destructive', text: t('gridLate', { count: late }) }
      : { text: texts.date(end) }
  }
  function content(
    item: WorkItem,
    field: WorkItemField,
  ): BoardFact['content'] | undefined {
    const { id, type } = field
    switch (type.kind) {
      case 'options': {
        const ids = idsOf(item, id)
        const options = type.options.filter((choice) => ids.includes(choice.id))
        return options.length === 0
          ? undefined
          : { kind: 'options', options, ...more }
      }
      case 'tags': {
        const words = idsOf(item, id)
        return words.length === 0
          ? undefined
          : { kind: 'options', options: words.map(toTag), ...more }
      }
      case 'number':
      case 'text': {
        const value = textOf(item, id)
        return value === ''
          ? undefined
          : { kind: type.kind, text: amount(field.type, value) }
      }
      case 'person': {
        const people = idsOf(item, id).flatMap((one) => {
          const known = personOf(one)
          return known ? [toPerson(known)] : []
        })
        const [first] = people
        if (!first) return undefined
        return type.multiple
          ? { kind: 'people', people, label: names(people), ...more }
          : { kind: 'person', ...first }
      }
      case 'date':
      case 'dateRange': {
        const { start, end } = datesOf(item, id)
        if (!start && !end) return undefined
        return {
          kind: 'date',
          text:
            type.kind === 'date' && start
              ? texts.date(start)
              : texts.range(start, end),
        }
      }
      case 'flag':
        return flagOf(item, id) === true
          ? { kind: 'text', text: field.name }
          : undefined
    }
  }
  return (item: WorkItem): BoardCard => {
    const person = ownerOf(item)
    const [chosen] = idsOf(item, priority?.id)
    return {
      id: item.id,
      key: item.key,
      title: item.title,
      type: item.type,
      priority:
        priority?.type.kind === 'options'
          ? priority.type.options.find(({ id }) => id === chosen)
          : undefined,
      facts: schema.card.flatMap((id): BoardFact[] => {
        const field = fields.find((one) => one.id === id)
        const shown = field && content(item, field)
        return shown
          ? [
              {
                field: field.name,
                icon: fieldIcon(field, roles),
                content: shown,
              },
            ]
          : []
      }),
      // A type without an owner has nobody to miss.
      person:
        roles.owner === undefined
          ? undefined
          : person
            ? toPerson(person)
            : null,
      note: note(item),
    }
  }
}

function toggled(ids: ReadonlySet<string>, id: string) {
  const next = new Set(ids)
  if (!next.delete(id)) next.add(id)
  return next
}

function ignore() {
  return undefined
}

export default function BoardView({
  context: props,
}: {
  context: BoardContext
}) {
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
  function mark(
    field: string,
    { id, blank }: WorkItemGroup,
  ): BoardColumn['mark'] {
    const source = fields.find((one) => one.id === field)
    if (source?.type.kind === 'people') {
      if (blank) return { kind: 'unassigned' }
      const person = schema.people.find(id)
      if (person) return { kind: 'person', ...toPerson(person) }
    }
    if (source?.type.kind === 'options') {
      const choice = source.type.options.find((one) => one.id === id)
      if (choice?.hue) return { kind: 'option', hue: choice.hue }
    }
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
      addable: onCreate !== undefined,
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
    onAdd: onCreate ?? ignore,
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
