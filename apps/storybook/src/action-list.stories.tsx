import { useMessages } from '@aster/i18n/stories'
import { ActionList, Button, MenuItem, Stack, type ActionRow } from '@aster/ui'
import { FolderKanban, Layers } from '@aster/ui/icons'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect } from 'storybook/test'
import {
  FormExample,
  formArgs,
  popupGone,
  type FormArgs,
} from './form-examples'

type Item = {
  readonly id: string
  readonly name: string
  readonly detail: string
  readonly pending?: string
  readonly error?: string
}

function InteractiveDemo() {
  const t = useMessages()
  const [items, setItems] = useState<readonly Item[]>(() => [
    {
      id: 'apollo',
      name: t('actionListItemOne'),
      detail: t('actionListDetailOne'),
    },
    {
      id: 'voyager',
      name: t('actionListItemTwo'),
      detail: t('actionListDetailTwo'),
    },
    {
      id: 'trailer',
      name: t('actionListItemThree'),
      detail: t('actionListDetailThree'),
    },
  ])
  const rows: readonly ActionRow[] = items.map((item) => ({
    id: item.id,
    mark: <FolderKanban />,
    name: item.name,
    detail: item.detail,
    actionLabel: t('actionListRestore'),
    actionAriaLabel: t('actionListRestoreOne', { name: item.name }),
    onAction: () => {
      setItems((prev) => prev.filter((one) => one.id !== item.id))
    },
  }))
  return (
    <ActionList
      title={t('actionListHeading')}
      label={t('actionListHeading')}
      rows={rows}
      empty={t('actionListEmpty')}
    />
  )
}

function StatesDemo() {
  const t = useMessages()
  const [items, setItems] = useState<readonly Item[]>(() => [
    {
      id: 'design',
      name: t('actionListItemOne'),
      detail: t('actionListDetailOne'),
      pending: t('actionListRestoring'),
    },
    {
      id: 'studio',
      name: t('actionListItemTwo'),
      detail: t('actionListDetailTwo'),
      error: t('actionListError'),
    },
  ])
  const rows: readonly ActionRow[] = items.map((item) => ({
    id: item.id,
    mark: <Layers />,
    name: item.name,
    detail: item.detail,
    actionLabel: t('actionListRestore'),
    actionAriaLabel: t('actionListRestoreOne', { name: item.name }),
    pending: item.pending,
    error: item.error,
    onAction: () => {
      setItems((prev) => prev.filter((one) => one.id !== item.id))
    },
  }))
  return (
    <ActionList
      title={t('actionListHeading')}
      label={t('actionListHeading')}
      rows={rows}
      empty={t('actionListEmpty')}
    />
  )
}

function ExternalRemovalDemo() {
  const t = useMessages()
  const [items, setItems] = useState<readonly Item[]>(() => [
    {
      id: 'apollo',
      name: t('actionListItemOne'),
      detail: t('actionListDetailOne'),
    },
    {
      id: 'voyager',
      name: t('actionListItemTwo'),
      detail: t('actionListDetailTwo'),
    },
  ])
  const rows: readonly ActionRow[] = items.map((item) => ({
    id: item.id,
    mark: <FolderKanban />,
    name: item.name,
    detail: item.detail,
    actionLabel: t('actionListRestore'),
    actionAriaLabel: t('actionListRestoreOne', { name: item.name }),
    onAction: () => {
      setItems((prev) => prev.filter((one) => one.id !== item.id))
    },
  }))
  return (
    <Stack className="gap-3">
      <ActionList
        title={t('actionListHeading')}
        label={t('actionListHeading')}
        rows={rows}
        empty={t('actionListEmpty')}
      />
      <div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            setItems((prev) => prev.slice(1))
          }}
        >
          {t('actionListRemoveFirst')}
        </Button>
      </div>
    </Stack>
  )
}

function MenuAndBodyDemo() {
  const t = useMessages()
  const [items, setItems] = useState(() => [
    {
      id: 'first',
      name: t('actionListItemOne'),
      meta: t('actionListMetaOne'),
      body: t('actionListLongBody'),
    },
    {
      id: 'second',
      name: t('actionListItemTwo'),
      meta: t('actionListMetaTwo'),
      body: t('actionListShortBody'),
    },
  ])
  const rows: readonly ActionRow[] = items.map((item) => ({
    id: item.id,
    name: item.name,
    meta: item.meta,
    body: {
      text: item.body,
      expandLabel: t('actionListExpand'),
      collapseLabel: t('actionListCollapse'),
    },
    menu: {
      label: t('actionListActionsOf', { name: item.name }),
      items: (
        <MenuItem
          tone="destructive"
          onSelect={() => {
            setItems((prev) => prev.filter((one) => one.id !== item.id))
          }}
        >
          {t('actionListRemove')}
        </MenuItem>
      ),
    },
  }))
  return (
    <ActionList
      label={t('actionListHeading')}
      rows={rows}
      empty={t('actionListEmpty')}
    />
  )
}

function LinksDemo() {
  const t = useMessages()
  const [followed, setFollowed] = useState('')
  return (
    <Stack className="gap-3">
      <ActionList
        title={t('actionListHeading')}
        label={t('actionListHeading')}
        rows={(['actionListItemOne', 'actionListItemTwo'] as const).map(
          (key) => ({
            id: key,
            mark: <FolderKanban />,
            name: t(key),
            to: {
              href: '#' + key,
              onFollow: () => {
                setFollowed(t(key))
              },
            },
          }),
        )}
      />
      <output>{followed}</output>
    </Stack>
  )
}

function PanelDemo() {
  const t = useMessages()
  const [open, setOpen] = useState(false)
  return (
    <ActionList
      label={t('actionListHeading')}
      rows={[
        {
          id: 'detail',
          name: t('actionListItemOne'),
          detail: t('actionListDetailOne'),
          actionLabel: t('actionListExpand'),
          actionExpanded: open,
          onAction: () => {
            setOpen((current) => !current)
          },
          panel: open ? <p>{t('actionListShortBody')}</p> : undefined,
        },
      ]}
    />
  )
}

const meta: Meta<FormArgs> = {
  title: 'UI/ActionList',
  args: formArgs,
}
export default meta
type Story = StoryObj<FormArgs>

export const Interactive: Story = {
  render: (args) => (
    <FormExample settings={args} width="details">
      <InteractiveDemo />
    </FormExample>
  ),
  play: async ({ canvas, userEvent, args }) => {
    const zh = args.locale === 'zh-CN'
    await userEvent.tab()
    await userEvent.tab()
    const second = canvas.getByRole('button', {
      name: zh ? '恢复远航项目' : 'Restore Voyager',
    })
    await expect(second).toHaveFocus()
    await userEvent.keyboard('{Enter}')

    // Next row receives focus when the middle row leaves.
    const third = canvas.getByRole('button', {
      name: zh ? '恢复预告片' : 'Restore Trailer',
    })
    await expect(third).toHaveFocus()
    await userEvent.keyboard('{Enter}')

    // Previous row receives focus when the last row leaves.
    const first = canvas.getByRole('button', {
      name: zh ? '恢复阿波罗' : 'Restore Apollo',
    })
    await expect(first).toHaveFocus()
    await userEvent.keyboard('{Enter}')

    // Empty list region receives focus when no rows remain.
    const region = canvas.getByRole('region', {
      name: zh ? '已删除项目' : 'Deleted projects',
    })
    await expect(region).toHaveFocus()
    await expect(region).toHaveTextContent(
      zh ? '没有可恢复的项目' : 'Nothing to restore',
    )
  },
}

export const BusyAndError: Story = {
  render: (args) => (
    <FormExample settings={args} width="details">
      <StatesDemo />
    </FormExample>
  ),
  play: async ({ canvas, userEvent, args }) => {
    const zh = args.locale === 'zh-CN'
    await expect(canvas.getByRole('status')).toHaveTextContent(
      zh ? '正在恢复…' : 'Restoring…',
    )
    const busy = canvas.getByRole('button', {
      name: zh ? '恢复阿波罗' : 'Restore Apollo',
    })
    await expect(busy).toHaveAttribute('aria-disabled', 'true')
    await expect(busy).toHaveAttribute('aria-busy', 'true')
    await userEvent.tab()
    await expect(busy).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    await expect(canvas.getAllByRole('listitem')).toHaveLength(2)
    await expect(busy).toHaveFocus()

    const failed = canvas.getByRole('button', {
      name: zh ? '恢复远航项目' : 'Restore Voyager',
    })
    const reason = zh
      ? '所属空间也在回收站中，请先恢复空间。'
      : 'Restore its space first.'
    await expect(canvas.getByRole('alert')).toHaveTextContent(reason)
    await expect(failed).toHaveAccessibleDescription(reason)
  },
}

export const FocusStaysOutside: Story = {
  render: (args) => (
    <FormExample settings={args} width="details">
      <ExternalRemovalDemo />
    </FormExample>
  ),
  play: async ({ canvas, userEvent, args }) => {
    const zh = args.locale === 'zh-CN'
    const first = canvas.getByRole('button', {
      name: zh ? '恢复阿波罗' : 'Restore Apollo',
    })
    await userEvent.tab()
    await expect(first).toHaveFocus()
    const outside = canvas.getByRole('button', {
      name: zh ? '移除第一项' : 'Remove first item',
    })
    await userEvent.click(outside)
    await expect(canvas.getAllByRole('listitem')).toHaveLength(1)
    await expect(outside).toHaveFocus()
  },
}

export const WithMenuAndBody: Story = {
  render: (args) => (
    <FormExample settings={args} width="details">
      <MenuAndBodyDemo />
    </FormExample>
  ),
  play: async ({ canvas, userEvent, args }) => {
    const zh = args.locale === 'zh-CN'
    await expect(canvas.getByText(zh ? '1 小时 30 分' : '1h 30m')).toBeVisible()
    const expand = canvas.getByRole('button', {
      name: zh ? '展开' : 'Show more',
    })
    await expect(expand).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(expand)
    const collapse = canvas.getByRole('button', {
      name: zh ? '收起' : 'Show less',
    })
    await expect(collapse).toHaveAttribute('aria-expanded', 'true')
    await userEvent.click(collapse)
    await expect(
      canvas.getByRole('button', { name: zh ? '展开' : 'Show more' }),
    ).toHaveAttribute('aria-expanded', 'false')

    const firstMenu = canvas.getByRole('button', {
      name: zh ? '阿波罗的操作' : 'Actions for Apollo',
    })
    await userEvent.click(firstMenu)
    await userEvent.click(
      await canvas.findByRole('menuitem', { name: zh ? '移除' : 'Remove' }),
    )
    await expect(canvas.getAllByRole('listitem')).toHaveLength(1)
    const secondMenu = canvas.getByRole('button', {
      name: zh ? '远航项目的操作' : 'Actions for Voyager',
    })
    await expect(secondMenu).toHaveFocus()
    await popupGone(canvas)
  },
}

export const Links: Story = {
  render: (args) => (
    <FormExample settings={args} width="details">
      <LinksDemo />
    </FormExample>
  ),
  play: async ({ canvas, userEvent, args }) => {
    const name = args.locale === 'zh-CN' ? '远航项目' : 'Voyager'
    await userEvent.click(canvas.getByRole('link', { name }))
    await expect(canvas.getByRole('status')).toHaveTextContent(name)
    // Without an action, a row has no button.
    await expect(canvas.queryByRole('button')).toBeNull()
  },
}

export const Panel: Story = {
  render: (args) => (
    <FormExample settings={args} width="details">
      <PanelDemo />
    </FormExample>
  ),
  play: async ({ canvas, userEvent, args }) => {
    const zh = args.locale === 'zh-CN'
    const toggle = canvas.getByRole('button', {
      name: zh ? '展开' : 'Show more',
    })
    const bodyText = zh ? '核对焦点顺序。' : 'Checked focus order.'
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(canvas.queryByText(bodyText)).toBeNull()
    await userEvent.click(toggle)
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await expect(canvas.getByText(bodyText)).toBeVisible()
    await userEvent.click(toggle)
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(canvas.queryByText(bodyText)).toBeNull()
  },
}
