import { useMessages } from '@aster/i18n/stories'
import { useReorderLabels } from '@aster/work-items'
import {
  Checkbox,
  Description,
  FormGroup,
  IconButton,
  ReorderList,
} from '@aster/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect, waitFor, within } from 'storybook/test'
import { formArgs, FormExample, type FormArgs } from './form-examples'

function Columns() {
  const t = useMessages()
  const labels = useReorderLabels()
  const [items, setItems] = useState<readonly { id: string; name: string }[]>(
    () => [
      { id: 'title', name: t('gridTitle') },
      { id: 'status', name: t('gridStatus') },
      { id: 'owner', name: t('gridOwner') },
      { id: 'estimate', name: t('gridEstimate') },
      { id: 'schedule', name: t('gridSchedule') },
      { id: 'reviewers', name: t('gridReviewers') },
    ],
  )
  return (
    <ReorderList
      items={items}
      labels={labels}
      onReorder={setItems}
      renderRow={(item) => item.name}
    />
  )
}

function Example(settings: FormArgs) {
  return (
    <FormExample settings={settings} width="reorder">
      <Columns />
    </FormExample>
  )
}

const meta = {
  title: 'UI/ReorderList',
  component: Example,
  args: formArgs,
} satisfies Meta<typeof Example>
export default meta

export const Default: StoryObj<typeof meta> = {
  play: async ({ canvas, userEvent, args }) => {
    const zh = args.locale === 'zh-CN'
    const title = canvas.getByRole('button', {
      name: zh ? '移动标题' : 'Move Title',
    })
    await userEvent.tab()
    await expect(title).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowUp}')
    await expect(canvas.getAllByRole('button').at(1)).toBe(title)
    await expect(title).toHaveFocus()
    await expect(canvas.getByRole('status')).toHaveTextContent(
      zh ? '标题，第 2 项，共 6 项' : 'Title, position 2 of 6',
    )
    await userEvent.keyboard('{Enter}')
    await userEvent.click(
      await canvas.findByRole('menuitem', { name: zh ? '上移' : 'Move up' }),
    )
    await waitFor(async () => {
      await expect(canvas.getAllByRole('button').at(0)).toBe(title)
      await expect(title).toHaveFocus()
    })
  },
}

function Fields() {
  const t = useMessages()
  const labels = useReorderLabels()
  const [items, setItems] = useState<
    readonly { id: string; name: string; kind: string }[]
  >(() => [
    { id: 'title', name: t('gridTitle'), kind: t('kindText') },
    { id: 'status', name: t('gridStatus'), kind: t('kindSelect') },
    { id: 'owner', name: t('gridOwner'), kind: t('kindMember') },
  ])
  return (
    <ReorderList
      tall
      items={items}
      labels={labels}
      onReorder={setItems}
      renderRow={({ id, name, kind }) => (
        <FormGroup
          label={name}
          action={
            <IconButton
              icon="X"
              label={t('optionRemove', { name })}
              disabled={items.length === 1}
              onClick={() => {
                setItems(items.filter((field) => field.id !== id))
              }}
            />
          }
        >
          <Description>{kind}</Description>
          <Checkbox label={t('needAlways')} />
        </FormGroup>
      )}
    />
  )
}

export const Tall: StoryObj<typeof meta> = {
  render: (settings) => (
    <FormExample settings={settings}>
      <Fields />
    </FormExample>
  ),
  play: async ({ canvas, userEvent, args }) => {
    const zh = args.locale === 'zh-CN'
    const title = canvas.getByRole('group', { name: zh ? '标题' : 'Title' })
    const grip = canvas.getByRole('button', {
      name: zh ? '移动标题' : 'Move Title',
    })
    await userEvent.tab()
    await expect(grip).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}')
    await expect(canvas.getAllByRole('group').at(1)).toBe(title)
    await expect(grip).toHaveFocus()
    const required = within(title).getByRole('checkbox', {
      name: zh ? '必填' : 'Required',
    })
    await userEvent.click(required)
    await userEvent.click(
      canvas.getByRole('button', {
        name: zh ? '移除“状态”' : 'Remove “Status”',
      }),
    )
    await expect(canvas.getAllByRole('group')).toHaveLength(2)
    await expect(canvas.getAllByRole('group').at(0)).toBe(title)
    await expect(required).toBeChecked()
  },
}
