import { useMessages } from '@aster/i18n/stories'
import { useReorderLabels } from '@aster/work-items'
import { ReorderList } from '@aster/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect, waitFor } from 'storybook/test'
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
