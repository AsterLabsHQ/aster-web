import { currentDay, useLocale, useMessages, useMomentTexts } from '@aster/i18n'
import { useAnswer, usePages } from '@aster/platform'
import {
  ActionList,
  Button,
  DateField,
  EmptyState,
  PageBody,
  PlaceSkeleton,
  SearchSelect,
  Spinner,
  ViewFilter,
  ViewFilters,
  isWeekend,
  type ActionRow,
  type CalendarDate,
} from '@aster/ui'
import { useState, type ReactNode } from 'react'
import {
  auditListReading,
  auditMembersReading,
  type SpaceAuditActor,
  type SpaceAuditApi,
  type SpaceAuditQuery,
} from '../data/audit'
import { useProjects, type Space } from '../data/places'
import { SpaceGate } from '../pages'
import { PlacePage, ready } from '../place-page'
import type { Places } from '../places'
import { dateRangeToBounds, groupAuditByDay, type AuditDayGroup } from './dates'
import { AuditEventDetail } from './detail'
import {
  actorChoices,
  eventChoices,
  eventHasDetails,
  eventMessage,
  subjectOf,
} from './events'

type AuditFilter = {
  readonly actorMemberId?: string | undefined
  readonly eventType?: string | undefined
  readonly start?: CalendarDate | undefined
  readonly end?: CalendarDate | undefined
}

function AuditContent({
  places,
  api,
  space,
  mark,
}: {
  readonly places: Places
  readonly api: SpaceAuditApi
  readonly space: Space
  readonly mark: ReactNode
}) {
  const t = useMessages()
  const locale = useLocale()
  const [today] = useState(currentDay)
  const momentOf = useMomentTexts(today)
  const [filter, setFilter] = useState<AuditFilter>({})
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set())

  const membersAnswer = useAnswer({
    ...auditMembersReading(api, space.id),
    select: (all) => all,
  })
  const projectsAnswer = useProjects(places.api, space.id)
  const members = membersAnswer.state === 'ready' ? membersAnswer.value : []
  const projects = projectsAnswer.state === 'ready' ? projectsAnswer.value : []
  const memberNames = new Map(members.map((member) => [member.id, member.name]))
  const memberName = (memberId: string) => memberNames.get(memberId)
  const projectNames = new Map(
    projects.map((project) => [project.id, project.name]),
  )

  const bounds = dateRangeToBounds(filter.start, filter.end)
  const query: SpaceAuditQuery = {
    ...(filter.actorMemberId !== undefined && {
      actorMemberId: filter.actorMemberId,
    }),
    ...(filter.eventType !== undefined && { eventType: filter.eventType }),
    ...bounds,
  }
  const hasFilters =
    filter.actorMemberId !== undefined ||
    filter.eventType !== undefined ||
    filter.start !== undefined ||
    filter.end !== undefined

  const pages = usePages(auditListReading(api, space.id, query))
  const items =
    pages.answer.state === 'ready'
      ? pages.answer.value.flatMap((page) => page.items)
      : []

  const actors = actorChoices(members)
  const types = eventChoices(t)
  const selectedActor =
    filter.actorMemberId !== undefined
      ? (actors.find(({ id }) => id === filter.actorMemberId) ?? null)
      : null
  const selectedType =
    filter.eventType !== undefined
      ? (types.find(({ id }) => id === filter.eventType) ?? null)
      : null

  const dayFormatter = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' })
  function dayTitle(group: AuditDayGroup) {
    switch (group.kind) {
      case 'today':
        return t('inboxToday')
      case 'yesterday':
        return t('inboxYesterday')
      case 'date':
        return dayFormatter.format(
          new Date(group.date.year, group.date.month - 1, group.date.day),
        )
    }
  }

  function actorName(actor: SpaceAuditActor) {
    switch (actor.kind) {
      case 'system':
        return t('spaceAuditActorSystem')
      case 'cross_space':
        return t('spaceAuditActorCrossSpace')
      case 'member':
        return (
          actor.name ??
          (actor.memberId !== undefined
            ? memberName(actor.memberId)
            : undefined) ??
          t('spaceAuditActorUnknown')
        )
    }
  }

  function updateFilter(next: AuditFilter) {
    setFilter(next)
    setExpanded(new Set())
  }

  function toggle(id: string) {
    setExpanded((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const pickerBase = {
    empty: t('gridNoMatches'),
    searching: t('gridSearching'),
    failed: t('gridSearchFailed'),
    clear: t('gridClearSelection'),
    overflowText: (count: number) => t('gridMore', { count }),
    overflowLabel: (count: number) => t('gridMoreLabel', { count }),
  }

  const dateLabels = {
    startLabel: t('dateStart'),
    endLabel: t('dateEnd'),
    placeholder: t('datePlaceholder'),
    previousMonthLabel: t('datePrevious'),
    nextMonthLabel: t('dateNext'),
    clearLabel: t('dateClear'),
    invalidDateText: t('dateInvalid'),
    invalidOrderText: t('dateOrder'),
    todayLabel: t('timelineToday'),
    inRangeLabel: t('dateIncluded'),
    nonWorkingLabel: t('dateNonWorking'),
  }

  const groups = groupAuditByDay(items, today)

  function rowsOf(group: AuditDayGroup): readonly ActionRow[] {
    return group.items.map((entry) => {
      const hasDetail = eventHasDetails(entry.type)
      const isOpen = hasDetail && expanded.has(entry.id)
      return {
        id: entry.id,
        name: t(eventMessage(entry.type)),
        meta: subjectOf(entry, memberNames, projectNames),
        detail: t('timelineLinkSummary', {
          value: actorName(entry.actor),
          summary: momentOf(new Date(entry.occurredAt)).time,
        }),
        ...(hasDetail && {
          actionLabel: t('spaceAuditDetails'),
          actionExpanded: isOpen,
          onAction: () => {
            toggle(entry.id)
          },
        }),
        ...(isOpen && {
          panel: (
            <AuditEventDetail
              api={api}
              spaceId={space.id}
              entry={entry}
              nameOf={memberName}
            />
          ),
        }),
      }
    })
  }

  return (
    <PlacePage
      places={places}
      title={t('spaceAuditOf', { name: space.name })}
      kind={t('spaceAudit')}
      mark={mark}
      answer={ready(undefined)}
    >
      {() => (
        <PageBody>
          <ViewFilters>
            <ViewFilter>
              <SearchSelect
                label={t('spaceAuditActor')}
                labelHidden
                placeholder={t('spaceAuditAllActors')}
                allowClear
                items={actors}
                value={selectedActor}
                onValueChange={(next) => {
                  updateFilter({ ...filter, actorMemberId: next?.id })
                }}
                labels={{ ...pickerBase, search: t('gridFilterPeople') }}
              />
            </ViewFilter>
            <ViewFilter>
              <SearchSelect
                label={t('spaceAuditType')}
                labelHidden
                placeholder={t('spaceAuditAllTypes')}
                allowClear
                items={types}
                value={selectedType}
                onValueChange={(next) => {
                  updateFilter({ ...filter, eventType: next?.id })
                }}
                labels={{ ...pickerBase, search: t('gridFilterOptions') }}
              />
            </ViewFilter>
            <ViewFilter>
              <DateField
                label={t('spaceAuditDateRange')}
                placeholder={t('spaceAuditAllDates')}
                formatRange={(start, end) =>
                  t('timelineDateRange', { start, end })
                }
                dates={{
                  locale,
                  weekStartsOn: locale === 'zh-CN' ? 1 : 0,
                  today,
                  calendar: { isNonWorking: isWeekend },
                  labels: dateLabels,
                }}
                start={filter.start}
                end={filter.end}
                allowClear
                single={false}
                onChange={(start, end) => {
                  updateFilter({ ...filter, start, end })
                }}
              />
            </ViewFilter>
            {pages.refreshing && (
              <Spinner size="sm" label={t('placesLoading')} />
            )}
          </ViewFilters>
          {pages.answer.state === 'loading' ? (
            <PlaceSkeleton label={t('placesLoading')} />
          ) : pages.answer.state === 'failed' ? (
            <EmptyState
              level={2}
              alert
              icon="CircleAlert"
              title={t('spaceAuditFailed')}
              description={t('invitationFailedDetail')}
              action={{
                label: t('drawerRetry'),
                onClick: pages.answer.onRetry,
              }}
            />
          ) : items.length === 0 ? (
            hasFilters ? (
              <EmptyState
                level={2}
                icon="FileText"
                title={t('spaceAuditFilteredEmpty')}
                description={t('spaceAuditFilteredEmptyDetail')}
                action={{
                  label: t('spaceAuditClearFilters'),
                  onClick: () => {
                    updateFilter({})
                  },
                }}
              />
            ) : (
              <EmptyState
                level={2}
                icon="FileText"
                title={t('spaceAuditEmpty')}
                description={t('spaceAuditEmptyDetail')}
              />
            )
          ) : (
            <div className="flex flex-col gap-6">
              {groups.map((group) => (
                <ActionList
                  key={group.key}
                  title={dayTitle(group)}
                  label={dayTitle(group)}
                  rows={rowsOf(group)}
                />
              ))}
              {pages.more && (
                <div className="flex">
                  <Button
                    variant="ghost"
                    disabled={pages.more.busy}
                    keepsFocus
                    onClick={pages.more.onLoad}
                  >
                    {pages.more.failed ? t('inboxMoreFailed') : t('inboxMore')}
                  </Button>
                </div>
              )}
            </div>
          )}
        </PageBody>
      )}
    </PlacePage>
  )
}

export function SpaceAuditPage({
  places,
  api,
  spaceId,
}: {
  readonly places: Places
  readonly api: SpaceAuditApi
  readonly spaceId: string
}) {
  const t = useMessages()
  return (
    <SpaceGate places={places} spaceId={spaceId}>
      {(space, mark) =>
        space.role === 'admin' ? (
          <AuditContent
            key={space.id}
            places={places}
            api={api}
            space={space}
            mark={mark}
          />
        ) : (
          <PlacePage
            places={places}
            title={t('spaceAuditOf', { name: space.name })}
            kind={t('spaceAudit')}
            mark={mark}
            answer={ready(undefined)}
          >
            {() => (
              <EmptyState
                level={2}
                icon="FileText"
                title={t('spaceAuditAdminOnly')}
                description={t('spaceAuditAdminOnlyDetail')}
              />
            )}
          </PlacePage>
        )
      }
    </SpaceGate>
  )
}
