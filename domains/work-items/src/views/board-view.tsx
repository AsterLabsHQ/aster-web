import {
  Board,
  type BoardCard,
  type BoardColumn,
  type BoardFact,
  type BoardList,
  type BoardProps,
} from '@aster/board'
import { useMessages } from '@aster/i18n/work-items'
import { diffDays } from '@aster/ui'
import { useState } from 'react'
import { useDateTexts } from '../dates'
import { fieldIcon, fieldOf, kindOf, useFieldReading } from '../fields'
import { useViewFields } from '../fields/query'
import { toPerson, useOwnerOf } from '../people'
import type { WorkItem, WorkItemField, WorkItemGroup } from '../types'
import { datesOf } from '../values'
import { useJoinValues } from '../join-values'
import { currentStatus, type BoardContext } from '../view-props'
import { useFieldCell } from './cell-content'
import { useSelection } from './selection'

function useCard(context: BoardContext) {
  const { schema, today, board } = context
  const t = useMessages()
  const texts = useDateTexts(today)
  const reading = useFieldReading(today, schema.people)
  const cellOf = useFieldCell()
  const ownerOf = useOwnerOf(schema)
  const { fields, roles } = schema
  const priority = fieldOf(schema, roles.priority)
  function note(item: WorkItem): BoardCard['note'] {
    const { end } = datesOf(item, roles.schedule)
    if (!end) return undefined
    const late = diffDays(end, today)
    const done = currentStatus(item, context)?.done
    return late > 0 && done !== true
      ? { tone: 'destructive', text: t('gridLate', { count: late }) }
      : { text: texts.date(end) }
  }
  function content(
    { values }: WorkItem,
    { id, name, type }: WorkItemField,
  ): BoardFact['content'] | undefined {
    const shown = kindOf(type).display(values.get(id), reading)
    switch (shown?.kind) {
      case undefined:
        return undefined
      case 'number':
        return { kind: 'number', text: shown.text }
      // A yes shows as the name of its field. A no is nothing to tell.
      case 'flag':
        return shown.on ? { kind: 'text', text: name } : undefined
      case 'text':
      case 'date':
      case 'link':
      case 'options':
      case 'words':
      case 'people':
        return cellOf(shown)
    }
  }
  return (item: WorkItem): BoardCard => {
    const person = ownerOf(item)
    const urgency =
      priority &&
      kindOf(priority.type).display(item.values.get(priority.id), reading)
    return {
      id: item.id,
      key: item.key,
      title: item.title,
      type: item.type,
      priority: urgency?.kind === 'options' ? urgency.options[0] : undefined,
      // The column and the lane already tell the values of their fields.
      facts: schema.card.flatMap((id): BoardFact[] => {
        const field = fields.find(
          (one) =>
            one.id === id && id !== board.field && id !== board.laneField,
        )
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

function emptyIds(): ReadonlySet<string> {
  return new Set()
}

export default function BoardView({
  context: props,
}: {
  context: BoardContext
}) {
  const { board, schema, query, opened, focusRef, onOpen, onCreate } = props
  const t = useMessages()
  const fields = useViewFields(schema)
  const joinValues = useJoinValues()
  const card = useCard(props)
  const itemCount =
    board.itemCount ?? board.columns.reduce((sum, { count }) => sum + count, 0)
  const selected = useSelection(board.key, itemCount, props, board.revision)
  const [closed, setClosed] = useState(emptyIds)
  const [closedLanes, setClosedLanes] = useState(emptyIds)
  function mark(field: string, group: WorkItemGroup): BoardColumn['mark'] {
    const { blank, hue } = group
    if (hue !== undefined) return { kind: 'option', hue }
    const id = group.value ?? group.id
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
      addable: onCreate !== undefined && group.addable !== false,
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
  const columns = board.columns.map((column) =>
    head(column, board.field, closed),
  )
  function getCard(list: BoardList, index: number) {
    const item = board.item(list, index)
    return item && card(item)
  }
  function toggle(id: string) {
    setClosed((previous) => toggled(previous, id))
  }
  const hasSort = board.sorted ?? sorted.length > 0
  const moving: BoardProps['moving'] =
    board.readOnly === true
      ? undefined
      : {
          order: hasSort ? 'sorted' : 'manual',
          selectionLimit: board.selectionLimit,
          addsCard: board.addsCard,
          targets: board.targets,
          onMove: board.onMove,
          labels: {
            moveTo: t('boardMoveTo'),
            up: t('reorderUp'),
            down: t('reorderDown'),
            sortedBy:
              sorted.length > 0
                ? t('boardSorted', { fields: joinValues(sorted) })
                : t('itemsSortedOrder'),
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
        }
  const labels = {
    addItem: props.rules ? t('itemsNew') : undefined,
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
  }
  return lanes ? (
    <Board
      label={t('boardLabel')}
      resultKey={board.key}
      itemCount={itemCount}
      columns={columns}
      cardIds={board.ids}
      locateCard={board.locate}
      getCard={getCard}
      onRangeChange={board.onRangeChange}
      onOpen={onOpen}
      opened={opened}
      focusRef={focusRef}
      onColumnToggle={toggle}
      onAdd={onCreate}
      selection={selected.selection}
      onSelectionChange={selected.onSelectionChange}
      bulkBar={selected.bulkBar}
      moving={moving}
      labels={labels}
      lanes={lanes}
      onLaneToggle={(id) => {
        setClosedLanes((previous) => toggled(previous, id))
      }}
    />
  ) : (
    <Board
      label={t('boardLabel')}
      resultKey={board.key}
      itemCount={itemCount}
      columns={columns}
      cardIds={board.ids}
      locateCard={board.locate}
      getCard={getCard}
      onRangeChange={board.onRangeChange}
      onOpen={onOpen}
      opened={opened}
      focusRef={focusRef}
      onColumnToggle={toggle}
      onAdd={onCreate}
      selection={selected.selection}
      onSelectionChange={selected.onSelectionChange}
      bulkBar={selected.bulkBar}
      moving={moving}
      labels={labels}
    />
  )
}
