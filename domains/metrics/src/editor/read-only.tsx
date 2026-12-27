import { useMessages } from '@aster/i18n/metrics'
import { FormValue } from '@aster/ui'
import type { ViewQueryLabels } from '@aster/view-query'
import type { MetricChart, MetricQuery, MetricSource } from '../data/api'
import { kindLabel } from './captions'
import { dimensionsOf } from './draft'
import { useMetricLabels } from './labels'
import type { MetricNames } from './names'
import {
  describeFilter,
  describeGroup,
  describeMeasure,
  describeOrder,
} from './summary'

type Props = {
  readonly chart: MetricChart
  readonly names: MetricNames
  readonly labels: ViewQueryLabels
}

function useObjectName(object: MetricQuery['object']) {
  const t = useMessages()
  switch (object) {
    case 'node':
      return t('mcNodes')
    case 'subtask':
      return t('mcSubtasks')
    case 'node_contributor':
    case 'subtask_contributor':
      return t('mcContributors')
    case 'node_personal_plan':
      return t('mcPlans')
    case 'node_personal_workload':
    case 'work_item_personal_workload':
      return t('mcMyLoad')
    case 'node_team_workload':
    case 'work_item_team_workload':
      return t('mcTeamLoad')
    case 'work_item':
    case undefined:
      return t('mcWorkItems')
  }
}

function useSourceName(source: MetricSource | undefined, names: MetricNames) {
  const t = useMessages()
  switch (source?.kind) {
    case 'project':
      return source.projectId === names.projectId
        ? names.projectName
        : t('project')
    case 'project_view':
      return t('mcProjectView')
    case 'panorama_view':
      return t('mcPanorama')
    case 'cross_project':
      return t('mcCrossProject')
    case undefined:
      return t('mcUnknown')
  }
}

export function ReadOnly({ chart, names, labels: view }: Props) {
  const t = useMessages()
  const labels = useMetricLabels()
  const { display, query, source } = chart
  const scope =
    source && 'projectId' in source && source.projectId === names.projectId
      ? names
      : { ...names, types: [] }
  const sourceName = useSourceName(source, names)
  const object = useObjectName(query?.object)
  const groupLabels =
    query &&
    dimensionsOf(query).map((group) => describeGroup(group, scope, labels))
  const order = display?.sort
  return (
    <>
      <FormValue label={t('mcName')} emptyText={labels.unknown}>
        {chart.name}
      </FormValue>
      <FormValue label={t('mcSource')} emptyText={labels.unknown}>
        {sourceName}
      </FormValue>
      {query && (
        <FormValue label={t('mcObject')} emptyText={labels.unknown}>
          {object}
        </FormValue>
      )}
      <FormValue label={t('mcKind')} emptyText={labels.unknown}>
        {display && kindLabel(display.type, labels)}
      </FormValue>
      {chart.updateMode === 'snapshot' && (
        <FormValue label={t('mcSnapshot')} emptyText={labels.unknown}>
          {labels.yes}
        </FormValue>
      )}
      {query && (
        <FormValue label={t('mcMeasure')} emptyText={labels.unknown}>
          {view.joinValues(
            query.measures.map((item) =>
              describeMeasure(item, query, scope, labels, view),
            ),
          )}
        </FormValue>
      )}
      {groupLabels && (
        <FormValue label={t('mcGroup')} emptyText={labels.none}>
          {groupLabels.length > 0 && view.joinValues(groupLabels)}
        </FormValue>
      )}
      {query?.search !== undefined && (
        <FormValue label={view.searchLabel} emptyText={labels.none}>
          {query.search}
        </FormValue>
      )}
      {query?.filter && (
        <FormValue label={view.filter} emptyText={labels.none}>
          {describeFilter(query.filter, scope, labels, view)}
        </FormValue>
      )}
      {query && order && (
        <FormValue label={view.order.sort} emptyText={labels.none}>
          {describeOrder(order, query, scope, labels, view)}
        </FormValue>
      )}
      {display?.topN !== undefined && (
        <FormValue label={t('mcTop')} emptyText={labels.none}>
          {display.topN}
        </FormValue>
      )}
      {display && (
        <FormValue label={t('mcShow')} emptyText={labels.none}>
          {display.showValues === true ? labels.yes : labels.no}
        </FormValue>
      )}
    </>
  )
}
