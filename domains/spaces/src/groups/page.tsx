import { useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/space-settings'
import { useAnswer, useRefreshOf } from '@aster/platform'
import {
  ActionList,
  Button,
  Description,
  EmptyState,
  ErrorMessage,
  Inline,
  PageBody,
  SearchField,
  Spinner,
  Tag,
  useOpening,
  ViewFilters,
  type ActionRow,
  type ButtonProps,
} from '@aster/ui'
import { useState, type ReactNode } from 'react'
import { spacesReading, type Space } from '../data/places'
import { SpaceGate } from '../pages'
import { PlacePage, ready } from '../place-page'
import type { Places } from '../places'
import type { Department, Directory, SpaceGroupsApi } from './api'
import { directoryReading, groupReading } from './data'
import { GrantDialog, GroupDialog } from './dialogs'

type Opening =
  { kind: 'system'; directory: Directory } | { kind: 'custom'; id?: string }
type PageProps = { places: Places; space: Space; mark: ReactNode }
type Connect = (onLost: () => void) => SpaceGroupsApi

function useDepartmentNames() {
  const t = useMessages()
  const list = new Intl.ListFormat(useLocale(), { type: 'unit' })
  return (departments: readonly Department[] = []) =>
    departments.length
      ? t('groupDepartmentNames', {
          names: list.format(departments.map(({ name }) => name)),
        })
      : t('groupNoDepartments')
}

// Custom summaries report the effective count. Their direct department bindings
// come from the same detail reading as the editor, only for rows on this page.
function Bindings({ api, id }: { api: SpaceGroupsApi; id: string }) {
  const t = useMessages()
  const names = useDepartmentNames()
  const answer = useAnswer({
    ...groupReading(api, id),
    select: (group) => group.departments,
  })
  if (answer.state === 'loading')
    return <Spinner label={t('placesLoading')} size="sm" />
  if (answer.state === 'failed')
    return (
      <Inline className="items-center gap-2">
        <ErrorMessage>{t('groupDepartmentsFailed')}</ErrorMessage>
        <Button size="sm" variant="ghost" onClick={answer.onRetry}>
          {t('drawerRetry')}
        </Button>
      </Inline>
    )
  return <Description>{names(answer.value)}</Description>
}

function SystemGroups({
  directory,
  onEdit,
}: {
  directory: Directory
  onEdit: NonNullable<ActionRow['onAction']>
}) {
  const t = useMessages()
  const names = useDepartmentNames()
  const groups = directory.systemGroups.toSorted((left, right) =>
    left.id.localeCompare(right.id),
  )
  return (
    <ActionList
      label={t('groupsSystem')}
      title={t('groupsSystem')}
      rows={groups.map(({ id, memberIds, departments }) => ({
        id,
        name: t(id === 'admin' ? 'groupAdmins' : 'members'),
        meta: t('groupPeopleCount', { count: memberIds.length }),
        detail: names(departments),
      }))}
      footer={
        <Button variant="secondary" onClick={onEdit}>
          {t('groupEditDepartments')}
        </Button>
      }
    />
  )
}

const pageSize = 10
function DirectoryPage({
  places,
  space,
  mark,
  connect,
  onLost,
}: PageProps & {
  connect: Connect
  onLost: () => void
}) {
  const t = useMessages()
  const [api] = useState(() => connect(onLost))
  const answer = useAnswer({
    ...directoryReading(api),
    select: (value) => value,
  })
  const { start, now } = useOpening<Opening>()
  const [createButton] = useState<NonNullable<ButtonProps['triggerRef']>>({
    current: null,
  })
  const [search, setSearch] = useState('')
  const [limit, setLimit] = useState(pageSize)
  function filter(text: string) {
    setSearch(text)
    setLimit(pageSize)
  }

  function content(directory: Directory) {
    const { customGroups } = directory
    const searchable = customGroups.length > pageSize
    const query = searchable ? search.trim().toLocaleLowerCase() : ''
    const found = customGroups.filter(({ name }) =>
      name.toLocaleLowerCase().includes(query),
    )
    const rows: ActionRow[] = found
      .slice(0, limit)
      .map(({ id, name, active, memberCount }) => ({
        id,
        name,
        meta: t('groupPeopleCount', { count: memberCount }),
        tag: !active && <Tag hue="gray">{t('groupInactive')}</Tag>,
        panel: <Bindings api={api} id={id} />,
        actionLabel: t('groupEditAction'),
        actionAriaLabel: t('groupEditOne', { name }),
        onAction: ({ currentTarget }) => {
          start({ kind: 'custom', id }, { current: currentTarget })
        },
      }))
    // Renaming may move the edited row beyond the current page or filter.
    const editing = now?.value.kind === 'custom' ? now.value.id : undefined
    const hidden =
      editing !== undefined && !rows.some(({ id }) => id === editing)
    return (
      <PageBody>
        <SystemGroups
          directory={directory}
          onEdit={({ currentTarget }) => {
            start({ kind: 'system', directory }, { current: currentTarget })
          }}
        />
        {searchable && (
          <ViewFilters>
            <SearchField
              label={t('groupSearch')}
              placeholder={t('groupSearch')}
              clearLabel={t('viewClearSearch')}
              value={search}
              onValueChange={filter}
            />
          </ViewFilters>
        )}
        <ActionList
          label={t('groupsCustom')}
          title={t('groupsCustom')}
          rows={rows}
          empty={
            <EmptyState
              icon="Layers"
              title={t(customGroups.length ? 'gridNoMatches' : 'groupsEmpty')}
            />
          }
          footer={
            found.length > limit && (
              <Button
                variant="secondary"
                onClick={() => {
                  setLimit(limit + pageSize)
                }}
              >
                {t('groupsMore')}
              </Button>
            )
          }
        />
        {now &&
          (now.value.kind === 'system' ? (
            <GrantDialog
              key={now.number}
              api={api}
              directory={now.value.directory}
              open={now.open}
              onClose={now.onClose}
              onClosed={now.onClosed}
              returnFocus={now.returnFocus}
            />
          ) : (
            <GroupDialog
              key={now.number}
              api={api}
              id={now.value.id}
              open={now.open}
              onClose={now.onClose}
              onSaved={() => {
                if (now.value.kind === 'custom' && now.value.id === undefined)
                  filter('')
                now.onClose()
              }}
              onClosed={now.onClosed}
              returnFocus={hidden ? createButton : now.returnFocus}
            />
          ))}
      </PageBody>
    )
  }

  return (
    <PlacePage
      places={places}
      title={t('groupsOf', { name: space.name })}
      kind={t('groupsCustom')}
      mark={mark}
      actions={
        answer.state === 'ready' && (
          <Button
            variant="primary"
            triggerRef={createButton}
            icon="Plus"
            onClick={({ currentTarget }) => {
              start({ kind: 'custom' }, { current: currentTarget })
            }}
          >
            {t('groupNew')}
          </Button>
        )
      }
      answer={answer}
    >
      {content}
    </PlacePage>
  )
}

export function SpaceGroupsPage({
  places,
  spaceId,
  connect,
}: {
  readonly places: Places
  readonly spaceId: string
  readonly connect: Connect
}) {
  const t = useMessages()
  const [lost, setLost] = useState(false)
  const refresh = useRefreshOf()
  function lose() {
    setLost(true)
    void refresh(spacesReading(places.api))
  }
  return (
    <SpaceGate places={places} spaceId={spaceId}>
      {(space, mark) =>
        space.role === 'admin' && !lost ? (
          <DirectoryPage
            key={space.id}
            places={places}
            space={space}
            mark={mark}
            connect={connect}
            onLost={lose}
          />
        ) : (
          <PlacePage
            places={places}
            title={t('groupsOf', { name: space.name })}
            kind={t('groupsCustom')}
            mark={mark}
            answer={ready(undefined)}
          >
            {() => (
              <EmptyState
                level={2}
                icon="Layers"
                title={t('groupsAdminOnly')}
              />
            )}
          </PlacePage>
        )
      }
    </SpaceGate>
  )
}
