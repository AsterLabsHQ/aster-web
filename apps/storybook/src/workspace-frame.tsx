import { AccountExample } from '@aster/ui/foundations'
import { useMessages } from '@aster/i18n'
import {
  AppRail,
  AppShell,
  Avatar,
  Button,
  EmptyState,
  IconButton,
  Menu,
  MenuItem,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  PageHeader,
  Sidebar,
  SidebarItem,
  SidebarSection,
  SpaceSwitcher,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  TypeIcon,
  type RailItem,
} from '@aster/ui'
import { Pin, Table, type IconName } from '@aster/ui/icons'
import { useState, type ComponentProps, type ReactNode } from 'react'
import type { FormArgs } from './form-examples'
import { useCountFormat } from './story-locale'
import { WorkItemView } from './work-item-view'

type Page = {
  id: string
  text: string
  type?: ComponentProps<typeof TypeIcon>['type']
}

export type WorkspaceExample = 'workspace' | 'long' | 'inbox' | 'states'

export function WorkspaceFrame({
  locale,
  example,
  content,
}: {
  locale: FormArgs['locale']
  example: WorkspaceExample
  // Shows the page of a type of work item, with its own header.
  content?: (page: {
    title: string
    type: NonNullable<Page['type']>
    space: string
    sidebarButton: ReactNode
  }) => ReactNode
}) {
  const t = useMessages()
  const format = useCountFormat()
  const long = example === 'long'
  const hasSidebar = example !== 'inbox'
  const [open, setOpen] = useState(false)
  const [width, setWidth] = useState<number>()
  const [focus, setFocus] = useState<object>()
  const [expanded, setExpanded] = useState(!long)
  const [personal, setPersonal] = useState(true)
  const [space, setSpace] = useState(long ? t('shellLong') : t('shellProduct'))
  const [unread, setUnread] = useState(long ? 123 : hasSidebar ? 12 : 0)
  const [unpinned, setUnpinned] = useState<string[]>([])
  const [copies, setCopies] = useState<Page[]>([])
  const requirements: Page = {
    id: 'requirements',
    text: t('shellRequirements'),
    type: 'requirement',
  }
  const sprint = { id: 'sprint', text: t('shellSprint') }
  const inbox = { id: 'inbox', text: t('inbox') }
  const [page, setPage] = useState<Page>(
    long ? sprint : hasSidebar ? requirements : inbox,
  )
  const features: Page[] = [
    requirements,
    { id: 'bugs', text: t('shellBugs'), type: 'defect' },
    { id: 'tasks', text: t('shellTasks'), type: 'task' },
    { id: 'iterations', text: t('shellIterations'), type: 'iteration' },
  ]
  const views = [sprint, { id: 'release', text: t('shellRelease') }]
  const mine = long
    ? Array.from({ length: 60 }, (_, i) => ({
        id: 'sprint-' + String(i + 1),
        text: i === 1 ? t('shellLong') : t('gridSprint', { number: i + 1 }),
      }))
    : [
        { id: 'assigned', text: t('shellAssigned') },
        { id: 'review', text: t('shellReview') },
      ]
  function follow(next: Page) {
    setPage(next)
    if (next.id === 'inbox') setUnread(0)
  }
  function saveView() {
    const copy = {
      id: 'copy-' + String(copies.length),
      text: t('shellSaved', { name: page.text }),
    }
    setCopies([copy, ...copies])
    setPersonal(true)
    setPage(copy)
  }
  function railItem(item: Page, icon: IconName): RailItem {
    return {
      ...item,
      icon,
      href: '/views/' + item.id,
      current: page.id === item.id,
      onFollow: () => {
        follow(item)
      },
    }
  }
  const home = { id: 'home', text: t('home') }
  const other = [
    railItem({ id: 'work', text: t('shellWork') }, 'SquareCheck'),
    railItem({ id: 'agents', text: t('shellAgents') }, 'Bot'),
    railItem({ id: 'automation', text: t('shellAutomation') }, 'Zap'),
    railItem({ id: 'help', text: t('shellHelp') }, 'CircleHelp'),
  ] as const
  const inSpace =
    page.id !== home.id &&
    page.id !== inbox.id &&
    !other.some((item) => item.current === true)
  const spaces = { id: 'spaces', text: t('shellSpaces') }
  const rail = (
    <AppRail
      label={t('shellMain')}
      home={{
        label: home.text,
        href: '/views/home',
        onFollow: () => {
          follow(home)
        },
        current: page.id === home.id,
      }}
      items={[
        {
          ...railItem(inbox, 'Inbox'),
          unread: {
            count: unread,
            label: t('shellUnread', { count: unread }),
            format,
          },
        },
        other[0],
        {
          ...railItem(spaces, 'LayoutGrid'),
          current: page.id === spaces.id || (inSpace && 'ancestor'),
        },
        other[1],
        other[2],
      ]}
      endItems={[other[3]]}
      account={
        <AccountExample
          name={t('avatarMaya')}
          avatar={<Avatar size="lg" memberId="maya" name={t('avatarMaya')} />}
        >
          <MenuItem
            onSelect={() => {
              follow(other[0])
            }}
          >
            {t('shellWork')}
          </MenuItem>
          <MenuItem
            onSelect={() => {
              follow(inbox)
            }}
          >
            {t('inbox')}
          </MenuItem>
        </AccountExample>
      }
    />
  )
  function link(item: Page, pinned = false) {
    const label = t('shellViewActions', { name: item.text })
    const value = long ? 184 : 32
    return (
      <SidebarItem
        key={item.id}
        text={item.text}
        href={'/views/' + item.id}
        current={item.id === page.id}
        onFollow={() => {
          follow(item)
        }}
        mark={
          item.type ? (
            <TypeIcon type={item.type} size="sm" />
          ) : pinned ? (
            <Pin size="sm" />
          ) : (
            <Table size="sm" />
          )
        }
        count={
          item.id === sprint.id
            ? {
                value: t('badgeCount', { count: value }),
                label: t('gridItems', { count: value }),
              }
            : undefined
        }
        menu={
          pinned && (
            <Menu
              trigger={{ iconOnly: true, icon: 'Ellipsis', label }}
              label={label}
              align="end"
            >
              <MenuItem
                onSelect={() => {
                  setUnpinned([...unpinned, item.id])
                }}
              >
                {t('shellUnpin')}
              </MenuItem>
            </Menu>
          )
        }
      />
    )
  }
  const pinned = views.filter((item) => !unpinned.includes(item.id))
  const sidebar = (
    <Sidebar
      label={t('shellSidebar')}
      head={
        <SpaceSwitcher
          label={t('shellSwitch')}
          current={{ name: space, mark: <TypeIcon type="home" size="lg" /> }}
        >
          <MenuRadioGroup label={t('shellSpaces')} value={space}>
            {[long ? t('shellLong') : t('shellProduct'), t('shellStudio')].map(
              (name) => (
                <MenuRadioItem
                  key={name}
                  value={name}
                  onSelect={() => {
                    setSpace(name)
                  }}
                >
                  {name}
                </MenuRadioItem>
              ),
            )}
          </MenuRadioGroup>
          <MenuSeparator />
          <MenuItem
            icon="LayoutGrid"
            onSelect={() => {
              follow(spaces)
            }}
          >
            {t('shellAll')}
          </MenuItem>
        </SpaceSwitcher>
      }
    >
      <SidebarSection title={t('shellFeatures')}>
        {features.map((item) => link(item))}
      </SidebarSection>
      <SidebarSection
        title={t('shellPinned')}
        open={expanded}
        onOpenChange={setExpanded}
        emptyText={t('shellEmpty')}
      >
        {pinned.length ? pinned.map((item) => link(item, true)) : null}
      </SidebarSection>
      <SidebarSection
        title={t('shellMine')}
        open={personal}
        onOpenChange={setPersonal}
        action={
          <IconButton label={t('shellSave')} icon="Plus" onClick={saveView} />
        }
      >
        {[
          ...copies,
          ...views.filter((item) => unpinned.includes(item.id)),
          ...mine,
        ].map((item) => link(item))}
      </SidebarSection>
    </Sidebar>
  )
  const table = inSpace && example !== 'states'
  const sidebarButton = hasSidebar && (
    <IconButton
      focusRequest={focus}
      icon="Rows3"
      label={t('shellOpen')}
      onClick={() => {
        setFocus({})
        setOpen(true)
      }}
    />
  )
  const header = (
    <PageHeader
      title={page.text}
      sidebarButton={sidebarButton}
      mark={page.type && <TypeIcon type={page.type} />}
      tabs={
        table && (
          <TabList label={t('tabsViewList')}>
            <Tab value="table">{t('tabTable')}</Tab>
            <Tab value="status">{t('shellByStatus')}</Tab>
          </TabList>
        )
      }
      actions={
        table &&
        hasSidebar && (
          <Button size="sm" icon="Plus" onClick={saveView}>
            {t('shellSave')}
          </Button>
        )
      }
    />
  )
  return (
    <AppShell
      skipLabel={t('shellSkip')}
      rail={rail}
      sidebar={hasSidebar ? sidebar : null}
      sidebarWidth={width}
      onSidebarWidthChange={setWidth}
      sidebarOpen={open}
      onSidebarOpenChange={setOpen}
      labels={{
        sidebar: t('shellSidebar'),
        resize: t('shellResize'),
        close: t('close'),
      }}
    >
      {content && page.type ? (
        content({ title: page.text, type: page.type, space, sidebarButton })
      ) : table ? (
        <Tabs defaultValue="table">
          {header}
          <TabPanel value="table" focusable={false}>
            <WorkItemView locale={locale} example="grid" fill wide={long} />
          </TabPanel>
          <TabPanel value="status" focusable={false}>
            <WorkItemView
              locale={locale}
              example="grid"
              fill
              wide={long}
              byStatus
            />
          </TabPanel>
        </Tabs>
      ) : (
        <>
          {header}
          {example !== 'states' && (
            <EmptyState
              icon={page.id === inbox.id ? 'Inbox' : 'LayoutGrid'}
              level={2}
              title={page.id === inbox.id ? t('shellCaughtUp') : t('gridEmpty')}
            />
          )}
        </>
      )}
    </AppShell>
  )
}
