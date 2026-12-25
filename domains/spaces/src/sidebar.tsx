import { useMessages } from '@aster/i18n'
import {
  MenuItem,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  Sidebar,
  SidebarGroup,
  SidebarItem,
  SidebarSection,
  Skeleton,
  SpaceIcon,
  SpaceSwitcher,
  type NavTarget,
} from '@aster/ui'
import { Calendar, FolderKanban, Settings, User } from '@aster/ui/icons'
import { useProjects, useSpaces } from './data/places'
import { spaceIcon, type Places } from './places'

function ProjectItem({
  to,
  current,
  name,
}: {
  to: NavTarget
  current: boolean | 'ancestor'
  name: string
}) {
  return (
    <SidebarItem
      href={to.href}
      onFollow={to.onFollow}
      current={current}
      mark={<FolderKanban size="sm" />}
      text={name}
    />
  )
}

// The projects of the space, beside each of its pages.
export function SpaceSidebar({
  places: { api, links },
  spaceId,
  projectId,
  page,
}: {
  places: Places
  spaceId: string
  projectId?: string | undefined
  // A page of the space, or of the project, beside its first one.
  page: 'schedule' | 'members' | 'settings' | 'audit' | undefined
}) {
  const t = useMessages()
  const answer = useSpaces(api)
  const projects = useProjects(api, spaceId)
  const spaces = answer.state === 'ready' ? answer.value : []
  const space = spaces.find(({ id }) => id === spaceId)
  const failed = [answer, projects].filter(({ state }) => state === 'failed')
  const place = page ? 'ancestor' : true
  function retry() {
    for (const one of failed) if (one.state === 'failed') one.onRetry()
  }
  return (
    <Sidebar
      label={t('shellSidebar')}
      head={
        answer.state === 'loading' ? (
          <Skeleton shape="block" size="xl" />
        ) : (
          <SpaceSwitcher
            label={t('shellSwitch')}
            current={{
              name: space?.name ?? t('shellSpaces'),
              mark: <SpaceIcon icon={spaceIcon(space)} />,
            }}
          >
            {spaces.length > 0 && (
              <>
                <MenuRadioGroup label={t('shellSpaces')} value={spaceId}>
                  {spaces.map(({ id, name }) => (
                    <MenuRadioItem
                      key={id}
                      value={id}
                      onSelect={links.space(id).onFollow}
                    >
                      {name}
                    </MenuRadioItem>
                  ))}
                </MenuRadioGroup>
                <MenuSeparator />
              </>
            )}
            <MenuItem icon="LayoutGrid" onSelect={links.spaces.onFollow}>
              {t('shellAll')}
            </MenuItem>
          </SpaceSwitcher>
        )
      }
    >
      {space && (
        <SidebarGroup>
          <SidebarItem
            href={links.schedule(spaceId).href}
            onFollow={links.schedule(spaceId).onFollow}
            current={page === 'schedule'}
            mark={<Calendar size="sm" />}
            text={t('timelinePeopleTitle')}
          />
          <SidebarItem
            href={links.members(spaceId).href}
            onFollow={links.members(spaceId).onFollow}
            current={page === 'members' && projectId === undefined}
            mark={<User size="sm" />}
            text={t('members')}
          />
          {space.role === 'admin' && (
            <SidebarItem
              href={links.settings(spaceId).href}
              onFollow={links.settings(spaceId).onFollow}
              current={
                page === 'settings'
                  ? true
                  : page === 'audit'
                    ? 'ancestor'
                    : false
              }
              mark={<Settings size="sm" />}
              text={t('settings')}
            />
          )}
        </SidebarGroup>
      )}
      {(space !== undefined || answer.state === 'failed') && (
        <SidebarSection
          title={t('shellProjects')}
          emptyText={t(
            failed.length > 0
              ? 'projectsFailed'
              : projects.state === 'loading'
                ? 'placesLoading'
                : 'projectsNone',
          )}
          emptyAction={
            failed.length > 0
              ? { label: t('drawerRetry'), onClick: retry }
              : undefined
          }
        >
          {space &&
            projects.state === 'ready' &&
            projects.value.map(({ id, name }) => (
              <ProjectItem
                key={id}
                to={links.project(spaceId, id)}
                current={id === projectId && place}
                name={name}
              />
            ))}
        </SidebarSection>
      )}
    </Sidebar>
  )
}
