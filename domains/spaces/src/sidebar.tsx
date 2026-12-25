import { useMessages } from '@aster/i18n/spaces'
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
import { FolderKanban } from '@aster/ui/icons'
import type { ReactNode } from 'react'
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

export type SpaceMenuItem = Required<NavTarget> & {
  readonly id: string
  readonly mark: ReactNode
  readonly text: string
  // Only administrators of the space see it.
  readonly admin: boolean
}

// The projects of the space, beside each of its pages.
export function SpaceSidebar({
  places: { api, links },
  spaceId,
  project,
  menu,
}: {
  places: Places
  spaceId: string
  // The project on the screen, or a page beside its first one.
  project?: { readonly id: string; readonly beside: boolean } | undefined
  // The pages of the space, which the shell knows.
  menu: readonly SpaceMenuItem[]
}) {
  const t = useMessages()
  const answer = useSpaces(api)
  const projects = useProjects(api, spaceId)
  const spaces = answer.state === 'ready' ? answer.value : []
  const space = spaces.find(({ id }) => id === spaceId)
  const failed = [answer, projects].filter(({ state }) => state === 'failed')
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
          {menu
            .filter(({ admin }) => !admin || space.role === 'admin')
            .map(({ id, href, onFollow, current, mark, text }) => (
              <SidebarItem
                key={id}
                href={href}
                onFollow={onFollow}
                current={current}
                mark={mark}
                text={text}
              />
            ))}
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
                current={
                  id === project?.id && (project.beside ? 'ancestor' : true)
                }
                name={name}
              />
            ))}
        </SidebarSection>
      )}
    </Sidebar>
  )
}
