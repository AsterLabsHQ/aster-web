import { useState } from 'react'
import { StoryLocale } from './story-locale'
import { useMessages } from '@aster/i18n/stories'
import {
  Inline,
  Menu,
  MenuCheckboxItem,
  MenuGroup,
  MenuItem,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  Scope,
  Stack,
} from '@aster/ui'
import { Panel, ThemePair } from '@aster/ui/foundations'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, waitFor } from 'storybook/test'

function MenuExamples({
  theme,
  density,
}: {
  theme: 'light' | 'dark'
  density: 'comfortable' | 'compact'
}) {
  const t = useMessages()
  const [selected, setSelected] = useState('')
  const [showCompleted, setShowCompleted] = useState(true)
  const [showSubtasks, setShowSubtasks] = useState(false)
  const title = t('foundationPanel', {
    section: t('menus'),
    theme: t(theme),
    density: t(density),
  })
  return (
    <Scope density={density} theme={theme}>
      <Panel title={title}>
        <Stack className="gap-4">
          <Inline className="items-center gap-2">
            <Menu
              trigger={{
                label: t('menuTrigger'),
                variant: 'outline',
                size: 'sm',
                trailingIcon: 'ChevronDown',
              }}
              label={t('menuLabel')}
            >
              <MenuGroup label={t('menuGroupEdit')}>
                <MenuItem
                  icon="Pencil"
                  shortcut={t('menuShortcutRename')}
                  onSelect={() => {
                    setSelected(t('menuEdit'))
                  }}
                >
                  {t('menuEdit')}
                </MenuItem>
                <MenuItem
                  icon="Link"
                  shortcut={t('menuShortcutCopy')}
                  onSelect={() => {
                    setSelected(t('menuCopyLink'))
                  }}
                >
                  {t('menuCopyLink')}
                </MenuItem>
                <MenuItem
                  disabled
                  onSelect={() => {
                    setSelected(t('menuArchive'))
                  }}
                >
                  {t('menuArchive')}
                </MenuItem>
              </MenuGroup>
              <MenuSeparator />
              <MenuGroup label={t('menuGroupDisplay')}>
                <MenuCheckboxItem
                  checked={showCompleted}
                  onCheckedChange={setShowCompleted}
                >
                  {t('menuShowCompleted')}
                </MenuCheckboxItem>
                <MenuCheckboxItem
                  checked={showSubtasks}
                  onCheckedChange={setShowSubtasks}
                >
                  {t('menuShowSubtasks')}
                </MenuCheckboxItem>
              </MenuGroup>
              <MenuSeparator />
              <MenuItem
                tone="destructive"
                onSelect={() => {
                  setSelected(t('menuDelete'))
                }}
              >
                {t('menuDelete')}
              </MenuItem>
            </Menu>
            <Menu
              trigger={{
                icon: 'Ellipsis',
                label: t('menuIconTrigger'),
                iconOnly: true,
                variant: 'ghost',
                size: 'xs',
              }}
              label={t('menuIconLabel')}
              align="end"
            >
              <MenuItem
                icon="Pencil"
                onSelect={() => {
                  setSelected(t('menuEdit'))
                }}
              >
                {t('menuEdit')}
              </MenuItem>
              <MenuSeparator />
              <MenuItem
                tone="destructive"
                onSelect={() => {
                  setSelected(t('menuDelete'))
                }}
              >
                {t('menuDelete')}
              </MenuItem>
            </Menu>
          </Inline>
          <output>
            {selected.length > 0
              ? t('menuSelected', { item: selected })
              : t('menuNone')}
          </output>
        </Stack>
      </Panel>
    </Scope>
  )
}

function Specimen() {
  return (
    <ThemePair>
      <StoryLocale locale="en">
        <MenuExamples theme="light" density="comfortable" />
      </StoryLocale>
      <StoryLocale locale="zh-CN">
        <MenuExamples theme="dark" density="compact" />
      </StoryLocale>
    </ThemePair>
  )
}

const meta = {
  title: 'UI/Menu',
  component: Specimen,
  parameters: { a11y: { test: 'error' } },
} satisfies Meta<typeof Specimen>
export default meta

export const All: StoryObj<typeof meta> = {
  play: async ({ canvas, userEvent }) => {
    for (const [triggerName, menuName, copyName, copyOutput, checkboxName] of [
      [
        'Actions',
        'Work item actions',
        /Copy link/,
        'Selected: Copy link',
        'Show completed',
      ],
      ['操作', '工作项操作', /复制链接/, '已选择：复制链接', '显示已完成'],
    ] as const) {
      const trigger = canvas.getByRole('button', { name: triggerName })
      await userEvent.click(trigger)
      const menu = await canvas.findByRole('menu', { name: menuName })
      await waitFor(async () => {
        await expect(menu).toBeVisible()
      })

      const disabled = canvas.getByRole('menuitem', {
        name: triggerName === 'Actions' ? 'Archive' : '归档',
      })
      await expect(disabled).toHaveAttribute('data-disabled')
      await userEvent.click(disabled)
      await expect(
        canvas.getByText(
          triggerName === 'Actions' ? 'No item selected' : '尚未选择菜单项',
        ),
      ).toBeVisible()
      await expect(menu).toBeVisible()
      const copyItem = canvas.getByRole('menuitem', { name: copyName })
      await userEvent.keyboard(triggerName === 'Actions' ? 'c' : '复')
      await waitFor(async () => {
        await expect(copyItem).toHaveFocus()
      })
      await userEvent.keyboard('{Enter}')
      await expect(canvas.getByText(copyOutput)).toBeVisible()
      await waitFor(async () => {
        await expect(canvas.queryByRole('menu', { name: menuName })).toBeNull()
      })
      await waitFor(async () => {
        await expect(trigger).toHaveFocus()
      })

      await userEvent.click(trigger)
      await canvas.findByRole('menu', { name: menuName })
      const checkboxItem = canvas.getByRole('menuitemcheckbox', {
        name: checkboxName,
      })
      await expect(checkboxItem).toHaveAttribute('aria-checked', 'true')
      await userEvent.click(checkboxItem)
      await expect(checkboxItem).toHaveAttribute('aria-checked', 'false')

      await userEvent.keyboard('{Escape}')
      await waitFor(async () => {
        await expect(canvas.queryByRole('menu', { name: menuName })).toBeNull()
      })
      await waitFor(async () => {
        await expect(trigger).toHaveFocus()
      })
      await userEvent.keyboard('{Enter}')
      const reopened = await canvas.findByRole('menuitemcheckbox', {
        name: checkboxName,
      })
      await expect(reopened).toHaveAttribute('aria-checked', 'false')
      await userEvent.keyboard('{End}{ArrowUp}{ArrowUp}')
      await waitFor(async () => {
        await expect(reopened).toHaveFocus()
      })
      await userEvent.keyboard('{Enter}')
      await expect(reopened).toHaveAttribute('aria-checked', 'true')
      await userEvent.keyboard('{Escape}')
      await waitFor(async () => {
        await expect(reopened).not.toBeInTheDocument()
      })
    }
  },
}

function OpenMenu({ controlled }: { controlled: boolean }) {
  const t = useMessages()
  const [open, setOpen] = useState(true)
  return (
    <Scope theme="dark" density="compact">
      <Menu
        trigger={t('menuTrigger')}
        label={t('menuLabel')}
        defaultOpen={controlled ? undefined : true}
        open={controlled ? open : undefined}
        onOpenChange={controlled ? setOpen : undefined}
      >
        {Array.from({ length: 40 }, (_, i) => (
          <MenuItem key={i}>{t('badgeCount', { count: i + 1 })}</MenuItem>
        ))}
        <MenuItem>{t('menuDelete')}</MenuItem>
      </Menu>
    </Scope>
  )
}

function Nested({ controlled }: { controlled: boolean }) {
  return (
    <Scope density="comfortable" theme="light">
      <StoryLocale locale="zh-CN">
        <OpenMenu controlled={controlled} />
      </StoryLocale>
    </Scope>
  )
}

const verifyOpen: NonNullable<StoryObj<typeof meta>['play']> = async ({
  canvas,
  userEvent,
}) => {
  const popup = await canvas.findByRole('menu', { name: '工作项操作' })
  const trigger = canvas.getByRole('button', { name: '操作', hidden: true })
  await waitFor(async () => {
    await expect(popup).toBeVisible()
    await expect(popup).toHaveFocus()
  })
  await userEvent.keyboard('{End}')
  await waitFor(async () => {
    await expect(
      canvas.getByRole('menuitem', { name: '删除工作项' }),
    ).toHaveFocus()
  })
  await userEvent.keyboard('{Escape}')
  await waitFor(async () => {
    await expect(popup).not.toBeInTheDocument()
    await expect(trigger).toHaveFocus()
  })
}

export const InitiallyOpen: StoryObj<typeof meta> = {
  render: () => <Nested controlled={false} />,
  play: verifyOpen,
}

export const ControlledOpen: StoryObj<typeof meta> = {
  render: () => <Nested controlled />,
  play: verifyOpen,
}

function Notifications() {
  const t = useMessages()
  const [selected, setSelected] = useState('')
  return (
    <Scope theme="light" density="comfortable">
      <Menu trigger={t('menuTrigger')} label={t('menuLabel')} defaultOpen>
        <MenuGroup label={t('menuLongHeading')}>
          <MenuItem
            shortcut={t('menuShortcutNotify')}
            onSelect={() => {
              setSelected(t('menuNotifyAll'))
            }}
          >
            {t('menuNotifyAll')}
          </MenuItem>
          <MenuItem
            onSelect={() => {
              setSelected(t('menuNotifyOwners'))
            }}
          >
            {t('menuNotifyOwners')}
          </MenuItem>
        </MenuGroup>
      </Menu>
      <output>{selected}</output>
    </Scope>
  )
}

export const Narrow: StoryObj<typeof meta> = {
  render: () => (
    <StoryLocale locale="en">
      <Notifications />
    </StoryLocale>
  ),
}

function RadioDescriptionExample({
  theme,
  density,
}: {
  theme: 'light' | 'dark'
  density: 'comfortable' | 'compact'
}) {
  const t = useMessages()
  const [value, setValue] = useState<'all' | 'mentions'>('all')
  return (
    <Scope density={density} theme={theme}>
      <Menu
        trigger={{
          label: t('menuRadioTrigger'),
          variant: 'outline',
          size: 'sm',
          trailingIcon: 'ChevronDown',
        }}
        label={t('menuRadioLabel')}
      >
        <MenuRadioGroup label={t('menuRadioLabel')} value={value}>
          <MenuRadioItem
            value="all"
            description={t('menuRadioAllDesc')}
            onSelect={() => {
              setValue('all')
            }}
          >
            {t('menuRadioAll')}
          </MenuRadioItem>
          <MenuRadioItem
            value="mentions"
            description={t('menuRadioMentionsDesc')}
            onSelect={() => {
              setValue('mentions')
            }}
          >
            {t('menuRadioMentions')}
          </MenuRadioItem>
        </MenuRadioGroup>
      </Menu>
    </Scope>
  )
}

export const RadioDescriptions: StoryObj<typeof meta> = {
  render: () => (
    <ThemePair>
      <StoryLocale locale="en">
        <RadioDescriptionExample theme="light" density="comfortable" />
      </StoryLocale>
      <StoryLocale locale="zh-CN">
        <RadioDescriptionExample theme="dark" density="compact" />
      </StoryLocale>
    </ThemePair>
  ),
  play: async ({ canvas, userEvent }) => {
    for (const [triggerName, allName, mentionsName, mentionsDesc] of [
      [
        'Notifications',
        'All updates',
        'Mentions only',
        'Only when someone mentions you',
      ],
      ['通知方式', '全部动态', '仅提及我的', '仅在有人提及你时通知'],
    ] as const) {
      const trigger = canvas.getByRole('button', { name: triggerName })
      await userEvent.click(trigger)
      const allItem = await canvas.findByRole('menuitemradio', {
        name: allName,
      })
      const mentionsItem = canvas.getByRole('menuitemradio', {
        name: mentionsName,
      })
      await expect(allItem).toHaveAttribute('aria-checked', 'true')
      await expect(mentionsItem).toHaveAccessibleDescription(mentionsDesc)
      await userEvent.click(mentionsItem)
      await waitFor(async () => {
        await expect(canvas.queryByRole('menu')).toBeNull()
        await expect(trigger).toHaveFocus()
      })
      await userEvent.click(trigger)
      const updated = await canvas.findByRole('menuitemradio', {
        name: mentionsName,
      })
      await expect(updated).toHaveAttribute('aria-checked', 'true')
      await userEvent.keyboard('{Escape}')
      await waitFor(async () => {
        await expect(canvas.queryByRole('menu')).toBeNull()
      })
    }
  },
}
