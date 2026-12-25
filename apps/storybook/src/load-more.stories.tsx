import { useMessages } from '@aster/i18n/stories'
import { ActionList, LoadMore } from '@aster/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect } from 'storybook/test'
import { FormExample, formArgs, type FormArgs } from './form-examples'

function InteractiveDemo() {
  const t = useMessages()
  const [count, setCount] = useState(1)
  const names = [
    t('actionListItemOne'),
    t('actionListItemTwo'),
    t('actionListItemThree'),
  ]
  return (
    <ActionList
      label={t('actionListHeading')}
      rows={names.slice(0, count).map((name) => ({ id: name, name }))}
      footer={
        <LoadMore
          more={
            count < names.length
              ? {
                  busy: false,
                  failed: false,
                  onLoad: () => {
                    setCount((shown) => shown + 1)
                  },
                }
              : undefined
          }
          labels={{
            load: t('inboxMore'),
            failed: t('inboxMoreFailed'),
            all: t('inboxMoreAll'),
          }}
        />
      }
    />
  )
}

const meta: Meta<FormArgs> = {
  title: 'UI/LoadMore',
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
    const more = canvas.getByRole('button', {
      name: zh ? '加载更多' : 'Load more',
    })
    await userEvent.tab()
    await expect(more).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    await expect(canvas.getAllByRole('listitem')).toHaveLength(2)
    await expect(more).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    await expect(canvas.getAllByRole('listitem')).toHaveLength(3)
    // The button is gone, and what stands in its place has the focus.
    await expect(canvas.queryByRole('button')).toBeNull()
    await expect(
      canvas.getByText(zh ? '已全部加载' : 'That’s everything'),
    ).toHaveFocus()
  },
}
