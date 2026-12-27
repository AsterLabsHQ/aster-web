import { dateProblem } from '../defaults/values'
import { allStages } from '../workflows/kinds'
import { onlyKeys } from './entry'
import type { Context, Trigger } from './port'
import type { Clock, CollectionFilter, Schedule } from './schedule'
import {
  dateFields,
  filterStatuses,
  nodesIn,
  nodeWorkflows,
  selectedNodes,
} from './schedule-options'

export const inRange = (n: number, min: number, max: number) =>
  Number.isInteger(n) && n >= min && n <= max

export const validTime = (time: string) =>
  /^([01]\d|2[0-3]):[0-5]\d$/.test(time)

// The picker supplies UTC and named zones. Only the server knows its full list.
export function validClock({ localTime, timeZone }: Clock) {
  return (
    validTime(localTime) &&
    timeZone.length > 0 &&
    timeZone.length <= 128 &&
    !/\s/.test(timeZone)
  )
}

export function validSchedule(value: Schedule) {
  const { frequency, every, weekday, monthDay, startDate, endDate } = value
  return (
    validClock(value) &&
    inRange(every, 1, 365) &&
    !dateProblem(startDate) &&
    (endDate === undefined ||
      (!dateProblem(endDate) && startDate <= endDate)) &&
    (frequency === 'week'
      ? weekday !== undefined && inRange(weekday, 1, 7)
      : weekday === undefined) &&
    (frequency === 'month'
      ? monthDay !== undefined && (monthDay === -1 || inRange(monthDay, 1, 31))
      : monthDay === undefined)
  )
}

function selected(
  ids: readonly string[],
  choices: readonly { readonly id: string }[],
) {
  return (
    inRange(ids.length, 1, 50) &&
    new Set(ids).size === ids.length &&
    ids.every((id) => choices.some((one) => one.id === id))
  )
}

export function validNodeSelection(trigger: Trigger, context: Context) {
  const { workflowId, nodeId, nodeIds } = trigger
  const source = { definition: context.definition, trigger }
  return (
    nodeWorkflows(source).some(({ id }) => id === workflowId) &&
    ((nodeId === undefined && nodeIds === undefined) ||
      ((nodeId === undefined || nodeIds === undefined) &&
        selected(selectedNodes(trigger), nodesIn(source, workflowId))))
  )
}

export function knownFilter(filter: CollectionFilter) {
  switch (filter.kind) {
    case 'status':
      return onlyKeys(filter, ['kind', 'operator', 'statusIds', 'workflowId'])
    case 'status_category':
      return onlyKeys(filter, ['kind', 'operator', 'categories'])
    case 'active_node':
    case 'workflow_node':
      return onlyKeys(filter, ['kind', 'workflowId', 'nodeIds'])
    case 'date_window': {
      const common = ['kind', 'source', 'fromDays', 'toDays'] as const
      switch (filter.source) {
        case 'planned_start_date':
        case 'planned_due_date':
          return onlyKeys(filter, common)
        case 'date_field':
          return onlyKeys(filter, [...common, 'fieldId'])
        case 'node_completed_date':
        case 'node_planned_start_date':
        case 'node_planned_due_date':
          return onlyKeys(filter, [...common, 'workflowId', 'nodeId'])
      }
    }
  }
}

export function validFilter(context: Context, filter: CollectionFilter) {
  if (!knownFilter(filter)) return false
  switch (filter.kind) {
    case 'status':
      return selected(
        filter.statusIds,
        filterStatuses(context, filter.workflowId),
      )
    case 'status_category':
      return selected(
        filter.categories,
        allStages.map((id) => ({ id })),
      )
    case 'active_node':
    case 'workflow_node':
      return selected(filter.nodeIds, nodesIn(context, filter.workflowId))
    case 'date_window': {
      const { fromDays, toDays, source, fieldId, workflowId, nodeId } = filter
      if (!inRange(fromDays, -365, 365) || !inRange(toDays, fromDays, 365))
        return false
      if (source === 'date_field')
        return dateFields(context).some(({ id }) => id === fieldId)
      if (source === 'planned_due_date' || source === 'planned_start_date')
        return true
      return nodesIn(context, workflowId).some(({ id }) => id === nodeId)
    }
  }
}
