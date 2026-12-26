import type { useMessages } from '@aster/i18n/work-items'
import type { GroupedLinkListProps, GroupedLinkRow, NavTarget } from '@aster/ui'
import { Bookmark, CircleCheck } from '@aster/ui/icons'
import type { RecordType } from '../record/api'
import { statusHue } from '../record/hues'
import { formatDuration } from '../work-time/texts'
import type { SprintItem, SprintReport, SprintTotals } from './api'
import { itemsByGroup } from './groups'
import { groupText } from './texts'

type Translate = ReturnType<typeof useMessages>

function itemRow(
  t: Translate,
  item: SprintItem,
  types: readonly RecordType[],
  linkTo: (recordId: string) => NavTarget,
): GroupedLinkRow {
  const { id, displayCode, title, completed, scope, estimateMinutes } = item
  const type = types.find((one) => one.id === item.typeId)
  const status = type?.workflow?.statuses.find((one) => one.id === item.status)
  const facts = [
    type?.name,
    scope === 'added' ? t('sprintAddedLater') : undefined,
    estimateMinutes === undefined
      ? undefined
      : formatDuration(t, estimateMinutes),
  ].filter((text) => text !== undefined)
  return {
    id,
    to: linkTo(id),
    mark: completed ? <CircleCheck /> : <Bookmark />,
    code: displayCode,
    title,
    finished: completed || scope === 'removed',
    facts,
    tag: status && {
      label: status.name,
      hue: statusHue(status.color, status.category),
      variant: status.category === 'done' ? 'solid' : 'subtle',
    },
    hint: [...facts, status?.name]
      .filter((text) => text !== undefined)
      .reduce(
        (value, summary) => t('timelineLinkSummary', { value, summary }),
        title,
      ),
  }
}

export const itemGroups = (
  t: Translate,
  items: readonly SprintItem[],
  most: number,
  types: readonly RecordType[],
  linkTo: (recordId: string) => NavTarget,
): GroupedLinkListProps['groups'] =>
  itemsByGroup(items, most).map(({ group, count, items: shown }) => ({
    id: group,
    title: groupText(t, group),
    count: t('mineCount', { count }),
    rows: shown.map((item) => itemRow(t, item, types, linkTo)),
  }))

// The totals of a sprint. One that has not started has only what is planned.
export function totalsOf(t: Translate, report: SprintReport) {
  const { sprint, committed, added, removed, completed, incomplete } = report
  const format = (value: number) => t('sprintNumber', { value })
  const card = (label: string, totals: SprintTotals) => ({
    id: label,
    label,
    value: totals.itemCount,
    format,
    // Without estimates there is nothing to say about them.
    detail:
      sprint.estimateMinutes > 0
        ? formatDuration(t, totals.estimateMinutes)
        : undefined,
  })
  return [
    ...(sprint.state === 'planned'
      ? [card(t('sprintPlannedItems'), committed)]
      : [
          card(t('sprintCommitted'), committed),
          card(t('sprintAdded'), added),
          card(t('sprintRemoved'), removed),
        ]),
    card(t('mineFinished'), completed),
    card(t('sprintOpen'), incomplete),
  ]
}
