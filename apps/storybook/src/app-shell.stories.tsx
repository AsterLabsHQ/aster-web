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
  Scope,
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
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState, type ComponentProps } from 'react'
import { expect, waitFor } from 'storybook/test'
import { formArgs, type FormArgs } from './form-examples'
import { StoryLocale, useCountFormat } from './story-locale'
import { WorkItemView } from './work-item-view'

type Args = FormArgs & { example: 'workspace' | 'long' | 'inbox' | 'states' }
type Page = {
  id: string
  text: string
  type?: ComponentProps<typeof TypeIcon>['type']
}

function WorkspaceFrame({ locale, example }: Pick<Args, 'locale' | 'example'>) {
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
  const header = (
    <PageHeader
      title={page.text}
      sidebarButton={
        hasSidebar && (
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
      }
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
      {table ? (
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

function ShellStory({ theme, density, locale, example }: Args) {
  return (
    <StoryLocale key={locale} locale={locale}>
      <div className="min-w-0">
        <Scope theme={theme} density={density}>
          <WorkspaceFrame locale={locale} example={example} />
        </Scope>
      </div>
    </StoryLocale>
  )
}

const meta = {
  title: 'UI/App shell',
  component: ShellStory,
  parameters: { layout: 'fullscreen' },
  args: formArgs,
} satisfies Meta<typeof ShellStory>
export default meta
type Story = StoryObj<typeof meta>

export const Workspace: Story = {
  args: { example: 'workspace' },
  play: async ({ canvas, userEvent, args }) => {
    const zh = args.locale === 'zh-CN'
    await userEvent.click(
      canvas.getByRole('link', { name: zh ? '缺陷' : 'Bugs' }),
    )
    await expect(
      canvas.getByRole('heading', { name: zh ? '缺陷' : 'Bugs' }),
    ).toBeVisible()
    await userEvent.click(
      canvas.getByRole('tab', { name: zh ? '按状态分组' : 'By status' }),
    )
    await expect(
      await canvas.findByRole('tabpanel', {
        name: zh ? '按状态分组' : 'By status',
      }),
    ).toBeVisible()
    await userEvent.click(
      canvas.getByRole('button', { name: zh ? /切换空间/ : /Switch space/ }),
    )
    await userEvent.click(
      await canvas.findByRole('menuitemradio', {
        name: zh ? '设计体系' : 'Design systems',
      }),
    )
    await waitFor(async () => {
      await expect(canvas.queryByRole('menu')).toBeNull()
    })
    await expect(
      canvas.getByRole('button', { name: zh ? /切换空间/ : /Switch space/ }),
    ).toHaveTextContent(zh ? '设计体系' : 'Design systems')
  },
}

export const Long: Story = {
  args: { example: 'long' },
  play: async ({ canvas, userEvent, args }) => {
    const zh = args.locale === 'zh-CN'
    const toggle = canvas.getByRole('button', {
      name: zh ? '置顶视图' : 'Pinned views',
    })
    await userEvent.click(toggle)
    await userEvent.click(
      canvas.getByRole('link', { name: zh ? '发版计划' : 'Release planning' }),
    )
    await userEvent.click(toggle)
    await expect(
      canvas.getByRole('link', { name: zh ? '发版计划' : 'Release planning' }),
    ).toBeVisible()
    await expect(
      canvas.queryByRole('link', { name: zh ? /当前迭代/ : /This sprint/ }),
    ).toBeNull()
  },
}

export const NoSidebar: Story = {
  args: { example: 'inbox' },
  play: async ({ canvas, userEvent, args }) => {
    const zh = args.locale === 'zh-CN'
    await userEvent.click(
      canvas.getByRole('link', { name: zh ? '我的工作' : 'My work' }),
    )
    await expect(
      canvas.getByRole('heading', { name: zh ? '我的工作' : 'My work' }),
    ).toBeVisible()
    await expect(canvas.getAllByRole('navigation')).toHaveLength(1)
    await userEvent.click(
      canvas.getByRole('button', { name: zh ? '周明远' : 'Maya Patel' }),
    )
    await userEvent.click(
      await canvas.findByRole('menuitem', { name: zh ? '收件箱' : 'Inbox' }),
    )
    await expect(
      canvas.getByRole('heading', { level: 1, name: zh ? '收件箱' : 'Inbox' }),
    ).toBeVisible()
  },
}

export const States: Story = {
  args: { example: 'states' },
  play: async ({ canvas, userEvent, args }) => {
    const zh = args.locale === 'zh-CN'
    const name = zh ? '当前迭代的操作' : 'This sprint actions'
    await userEvent.click(
      canvas.getByRole('link', { name: zh ? /当前迭代/ : /This sprint/ }),
    )
    await userEvent.tab()
    await expect(canvas.getByRole('button', { name })).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    await userEvent.click(
      await canvas.findByRole('menuitem', {
        name: zh ? '取消置顶' : 'Unpin view',
      }),
    )
    await waitFor(async () => {
      await expect(canvas.queryByRole('button', { name })).toBeNull()
    })
    await userEvent.click(
      canvas.getByRole('button', { name: zh ? '我的视图' : 'My views' }),
    )
    await expect(
      canvas.getByRole('link', { name: zh ? /当前迭代/ : /This sprint/ }),
    ).toBeVisible()
    await expect(
      canvas.queryByRole('link', { name: zh ? '我负责的' : 'Assigned to me' }),
    ).toBeNull()
  },
}
