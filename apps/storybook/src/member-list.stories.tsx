import { useMessages } from '@aster/i18n/stories'
import { Button, MemberList, MenuItem, Stack, type MemberRow } from '@aster/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect, waitFor } from 'storybook/test'
import {
  FormExample,
  formArgs,
  popupGone,
  type FormArgs,
} from './form-examples'

type Role = 'admin' | 'member' | 'viewer'

function useRoles() {
  const t = useMessages()
  return [
    {
      value: 'admin',
      label: t('memberListRoleAdmin'),
      description: t('memberListRoleAdminDesc'),
    },
    {
      value: 'member',
      label: t('memberListRoleMember'),
      description: t('memberListRoleMemberDesc'),
    },
    {
      value: 'viewer',
      label: t('memberListRoleViewer'),
      description: t('memberListRoleViewerDesc'),
    },
  ] as const
}

function EditableDemo() {
  const t = useMessages()
  const roles = useRoles()
  const [rows, setRows] = useState<readonly MemberRow<Role>[]>(() => [
    {
      id: 'maya',
      name: t('avatarMaya'),
      role: 'admin',
      note: t('memberListYou'),
    },
    { id: 'noah', name: t('avatarNoah'), role: 'member' },
    { id: 'sam', name: t('avatarSam'), role: 'viewer' },
  ])
  return (
    <MemberList
      label={t('memberListLabel')}
      empty={t('memberListNobody')}
      members={rows}
      roles={roles}
      edit={{
        role: {
          label: (name) => t('memberListRoleLabel', { name }),
          onChange: (id, role) => {
            setRows((previous) =>
              previous.map((row) => (row.id === id ? { ...row, role } : row)),
            )
          },
        },
        remove: {
          label: (name) => t('memberListRemoveLabel', { name }),
          onRemove: (id) => {
            setRows((previous) => previous.filter((row) => row.id !== id))
          },
        },
      }}
    />
  )
}

function ReadOnlyDemo() {
  const t = useMessages()
  const roles = useRoles()
  const rows: readonly MemberRow<Role>[] = [
    {
      id: 'maya',
      name: t('avatarMaya'),
      role: 'admin',
      note: t('memberListYou'),
    },
    { id: 'noah', name: t('avatarNoah'), role: 'member' },
    { id: 'sam', name: t('avatarSam'), role: 'viewer' },
  ]
  return (
    <MemberList
      label={t('memberListLabel')}
      empty={t('memberListNobody')}
      members={rows}
      roles={roles}
    />
  )
}

function SavingAndFailedDemo() {
  const t = useMessages()
  const roles = useRoles()
  const [rows, setRows] = useState<readonly MemberRow<Role>[]>(() => [
    {
      id: 'maya',
      name: t('avatarMaya'),
      role: 'admin',
      note: t('memberListYou'),
      pending: t('memberListSaving'),
    },
    {
      id: 'noah',
      name: t('avatarNoah'),
      role: 'admin',
      error: t('memberListErrorLastAdmin'),
    },
    { id: 'sam', name: t('avatarSam'), role: 'member' },
  ])
  return (
    <MemberList
      label={t('memberListLabel')}
      empty={t('memberListNobody')}
      members={rows}
      roles={roles}
      edit={{
        role: {
          label: (name) => t('memberListRoleLabel', { name }),
          onChange: (id, role) => {
            setRows((previous) =>
              previous.map((row) =>
                row.id === id ? { ...row, role, error: undefined } : row,
              ),
            )
          },
        },
        remove: {
          label: (name) => t('memberListRemoveLabel', { name }),
          onRemove: (id) => {
            setRows((previous) => previous.filter((row) => row.id !== id))
          },
        },
      }}
    />
  )
}

function LongNamesNarrowDemo() {
  const t = useMessages()
  const roles = useRoles()
  const [rows, setRows] = useState<readonly MemberRow<Role>[]>(() => [
    {
      id: 'long-1',
      name: t('memberListLongName'),
      role: 'admin',
      note: t('memberListYou'),
    },
    {
      id: 'long-2',
      name: t('memberListLongNameTwo'),
      role: 'member',
      error: t('memberListErrorLastAdmin'),
    },
    {
      id: 'sam',
      name: t('avatarSam'),
      role: 'viewer',
      pending: t('memberListSaving'),
    },
  ])
  return (
    <MemberList
      label={t('memberListLabel')}
      empty={t('memberListNobody')}
      members={rows}
      roles={roles}
      edit={{
        role: {
          label: (name) => t('memberListRoleLabel', { name }),
          onChange: (id, role) => {
            setRows((previous) =>
              previous.map((row) => (row.id === id ? { ...row, role } : row)),
            )
          },
        },
        remove: {
          label: (name) => t('memberListRemoveLabel', { name }),
          onRemove: (id) => {
            setRows((previous) => previous.filter((row) => row.id !== id))
          },
        },
      }}
    />
  )
}

function ExternalRemovalDemo() {
  const t = useMessages()
  const roles = useRoles()
  const [rows, setRows] = useState<readonly MemberRow<Role>[]>(() => [
    {
      id: 'maya',
      name: t('avatarMaya'),
      role: 'admin',
      note: t('memberListYou'),
    },
    { id: 'noah', name: t('avatarNoah'), role: 'member' },
    { id: 'sam', name: t('avatarSam'), role: 'viewer' },
  ])
  return (
    <Stack className="gap-3">
      <MemberList
        label={t('memberListLabel')}
        empty={t('memberListNobody')}
        members={rows}
        roles={roles}
        edit={{
          role: {
            label: (name) => t('memberListRoleLabel', { name }),
            onChange: (id, role) => {
              setRows((previous) =>
                previous.map((row) => (row.id === id ? { ...row, role } : row)),
              )
            },
          },
          remove: {
            label: (name) => t('memberListRemoveLabel', { name }),
            onRemove: (id) => {
              setRows((previous) => previous.filter((row) => row.id !== id))
            },
          },
        }}
      />
      <div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            setRows((previous) => previous.slice(1))
          }}
        >
          {t('memberListRemoveFirst')}
        </Button>
      </div>
    </Stack>
  )
}

const meta: Meta<FormArgs> = {
  title: 'UI/MemberList',
  args: formArgs,
}

export default meta
type Story = StoryObj<FormArgs>

export const Editable: Story = {
  render: (args) => (
    <FormExample settings={args} width="details">
      <EditableDemo />
    </FormExample>
  ),
  play: async ({ canvas, userEvent, args }) => {
    const zh = args.locale === 'zh-CN'
    const noahRole = canvas.getByRole('button', {
      name: zh ? /许嘉禾的角色/ : /Role for Noah Kim/,
    })
    await userEvent.click(noahRole)
    const adminOption = await canvas.findByRole('menuitemradio', {
      name: zh ? '管理员' : 'Admin',
    })
    const adminDesc = zh
      ? '可管理成员、设置和全部内容'
      : 'Manage members, settings, and all items'
    await expect(adminOption).toHaveAccessibleDescription(adminDesc)
    await waitFor(async () => {
      await expect(canvas.getByText(adminDesc)).toBeVisible()
    })
    await userEvent.click(adminOption)
    await waitFor(async () => {
      await expect(canvas.queryByRole('menu')).toBeNull()
    })
    await expect(noahRole).toHaveTextContent(zh ? '管理员' : 'Admin')
    await expect(noahRole).toHaveFocus()

    await userEvent.tab()
    const noahRemove = canvas.getByRole('button', {
      name: zh ? '移除许嘉禾' : 'Remove Noah Kim',
    })
    await expect(noahRemove).toHaveFocus()
    await userEvent.keyboard('{Enter}')

    const samRemove = canvas.getByRole('button', {
      name: zh ? '移除宋景行' : 'Remove Samira Wu',
    })
    await expect(samRemove).toHaveFocus()
    await userEvent.keyboard('{Enter}')

    const mayaRemove = canvas.getByRole('button', {
      name: zh ? '移除周明远' : 'Remove Maya Patel',
    })
    await expect(mayaRemove).toHaveFocus()
    await userEvent.keyboard('{Enter}')

    const nobody = canvas.getByRole('region', {
      name: zh ? '空间成员' : 'Space members',
    })
    await expect(nobody).toHaveFocus()
    await expect(nobody).toHaveTextContent(zh ? '没有人' : 'Nobody here')
  },
}

export const ReadOnly: Story = {
  render: (args) => (
    <FormExample settings={args} width="details">
      <ReadOnlyDemo />
    </FormExample>
  ),
  play: async ({ canvas, args }) => {
    const zh = args.locale === 'zh-CN'
    await expect(
      canvas.getByRole('list', { name: zh ? '空间成员' : 'Space members' }),
    ).toBeVisible()
    await expect(canvas.getAllByRole('listitem')).toHaveLength(3)
    await expect(canvas.getByText(zh ? '管理员' : 'Admin')).toBeVisible()
    await expect(canvas.queryAllByRole('button')).toHaveLength(0)
  },
}

export const SavingAndFailed: Story = {
  render: (args) => (
    <FormExample settings={args} width="details">
      <SavingAndFailedDemo />
    </FormExample>
  ),
  play: async ({ canvas, userEvent, args }) => {
    const zh = args.locale === 'zh-CN'
    await expect(canvas.getByRole('status')).toHaveTextContent(
      zh ? '正在保存…' : 'Saving…',
    )
    await expect(canvas.getByRole('alert')).toHaveTextContent(
      zh
        ? '无法更改角色，至少需要保留一名管理员。'
        : 'Could not change role. Keep at least one admin.',
    )
    const mayaRole = canvas.getByRole('button', {
      name: zh ? /周明远的角色/ : /Role for Maya Patel/,
    })
    await expect(mayaRole).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(mayaRole)
    await expect(canvas.queryByRole('menu')).toBeNull()
    await expect(mayaRole).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    await expect(canvas.queryByRole('menu')).toBeNull()
    await expect(mayaRole).toHaveFocus()

    await userEvent.tab()
    const mayaRemove = canvas.getByRole('button', {
      name: zh ? '移除周明远' : 'Remove Maya Patel',
    })
    await expect(mayaRemove).toHaveAttribute('aria-disabled', 'true')
    await expect(mayaRemove).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    await expect(canvas.getAllByRole('listitem')).toHaveLength(3)
    await expect(mayaRemove).toHaveFocus()
  },
}

export const LongNamesNarrow: Story = {
  render: (args) => (
    <FormExample settings={args} width="control">
      <LongNamesNarrowDemo />
    </FormExample>
  ),
  play: async ({ canvas, args }) => {
    const zh = args.locale === 'zh-CN'
    await expect(canvas.getAllByRole('listitem')).toHaveLength(3)
    await expect(
      canvas.getByText(
        zh
          ? '欧阳慕容轩辕长风（基础架构与平台工程研发团队）'
          : 'Alexandria Bartholomew-Montgomery (Platform Infrastructure)',
      ),
    ).toBeVisible()
    await expect(
      canvas.getByText(
        'maximilian.von.schwarzenberg@example-organization.internal',
      ),
    ).toBeVisible()
  },
}

function MenuAndTagsDemo() {
  const t = useMessages()
  const roles = useRoles()
  const [deactivated, setDeactivated] = useState(false)
  const rows: readonly MemberRow<Role>[] = [
    {
      id: 'maya',
      name: t('avatarMaya'),
      detail: t('memberListDetailMaya'),
      role: 'admin',
      note: t('memberListYou'),
      tags: deactivated
        ? [{ label: t('memberListTagPending'), hue: 'yellow' }]
        : undefined,
      menu: {
        label: t('memberListMenuLabel', { name: t('avatarMaya') }),
        items: (
          <MenuItem
            onSelect={() => {
              setDeactivated((prev) => !prev)
            }}
          >
            {t(
              deactivated
                ? 'memberListActionActivate'
                : 'memberListActionDeactivate',
            )}
          </MenuItem>
        ),
      },
    },
    {
      id: 'bot',
      name: t('avatarAgent'),
      agent: true,
      role: 'member',
      tags: [{ label: t('memberListTagAgent'), hue: 'gray', agent: true }],
    },
    {
      id: 'noah',
      name: t('avatarNoah'),
      detail: t('memberListDetailNoah'),
      role: 'viewer',
      roleEditable: false,
      tags: [{ label: t('memberListTagLeft'), hue: 'gray' }],
    },
  ]
  return (
    <MemberList
      label={t('memberListLabel')}
      empty={t('memberListNobody')}
      members={rows}
      roles={roles}
      edit={{
        role: {
          label: (name) => t('memberListRoleLabel', { name }),
          onChange: () => undefined,
        },
      }}
    />
  )
}

export const WithMenuAndTags: Story = {
  render: (args) => (
    <FormExample settings={args} width="details">
      <MenuAndTagsDemo />
    </FormExample>
  ),
  play: async ({ canvas, userEvent, args }) => {
    const zh = args.locale === 'zh-CN'
    await expect(canvas.getByText('maya.patel')).toBeVisible()
    await expect(canvas.getByText(zh ? '智能体' : 'Agent')).toBeVisible()
    await expect(canvas.getByText(zh ? '已离开' : 'Left')).toBeVisible()
    await expect(
      canvas.queryByRole('button', {
        name: zh ? /许嘉禾的角色/ : /Role for Noah Kim/,
      }),
    ).toBeNull()
    const actions = canvas.getByRole('button', {
      name: zh ? '周明远的操作' : 'Actions for Maya Patel',
    })
    await userEvent.click(actions)
    await userEvent.click(
      await canvas.findByRole('menuitem', { name: zh ? '停用' : 'Deactivate' }),
    )
    await expect(
      canvas.getByText(zh ? '未激活' : 'Not activated'),
    ).toBeVisible()
    await popupGone(canvas)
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
    const mayaRole = canvas.getByRole('button', {
      name: zh ? /周明远的角色/ : /Role for Maya Patel/,
    })
    const mayaRemove = canvas.getByRole('button', {
      name: zh ? '移除周明远' : 'Remove Maya Patel',
    })
    await userEvent.tab()
    await expect(mayaRole).toHaveFocus()
    await userEvent.tab()
    await expect(mayaRemove).toHaveFocus()
    const outside = canvas.getByRole('button', {
      name: zh ? '移除第一位成员' : 'Remove first member',
    })
    await userEvent.click(outside)
    await expect(canvas.getAllByRole('listitem')).toHaveLength(2)
    await expect(outside).toHaveFocus()
  },
}
