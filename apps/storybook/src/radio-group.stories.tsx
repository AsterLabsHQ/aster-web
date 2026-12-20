import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'
import { RadioExamples } from './choice-examples'
import { FormExample, formArgs, type FormArgs } from './form-examples'

function Examples(settings: FormArgs) {
  return (
    <FormExample settings={settings} width="choices">
      <RadioExamples />
    </FormExample>
  )
}
const meta = {
  title: 'UI/Radio group',
  component: Examples,
  args: formArgs,
} satisfies Meta<typeof Examples>
export default meta

export const All: StoryObj<typeof meta> = {
  play: async ({ canvas, userEvent, args }) => {
    const zh = args.locale === 'zh-CN'
    const group = (name: string) => canvas.getByRole('radiogroup', { name })
    const option = (name: string) => canvas.getByRole('radio', { name })
    const delivery = group(zh ? '通知方式' : 'Delivery')
    const email = option(zh ? '邮件' : 'Email')
    await expect(delivery).toContainElement(email)
    await expect(email).toBeChecked()
    const sms = option(zh ? '短信' : 'Text message')
    await expect(sms).toHaveAccessibleDescription(
      zh ? '请先绑定手机号。' : 'Add a phone number first.',
    )
    await expect(sms).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(email)
    await userEvent.keyboard('{ArrowDown}')
    const inbox = option(zh ? '站内信' : 'Inbox')
    await expect(inbox).toHaveFocus()
    await expect(inbox).toBeChecked()
    await userEvent.keyboard('{ArrowUp}')
    await expect(email).toBeChecked()
    const visibility = group(zh ? '项目可见范围' : 'Project visibility')
    const space = option(zh ? '空间内公开' : 'Space')
    await expect(visibility).toContainElement(space)
    await expect(space).toBeChecked()
    const org = option(zh ? '组织内公开' : 'Organization')
    await expect(org).toHaveAccessibleDescription(
      zh
        ? '组织仅允许在当前空间内分享项目。'
        : 'Your organization limits sharing to this space.',
    )
    await expect(org).toHaveAttribute('aria-disabled', 'true')
    const detail = zh
      ? '仅项目成员可见。'
      : 'Only project members can see this project.'
    const restricted = option(zh ? '私密' : 'Private')
    await expect(restricted).toHaveAccessibleDescription(detail)
    await userEvent.click(canvas.getByText(detail))
    await expect(restricted).toBeChecked()
    await userEvent.click(space)
    await expect(space).toBeChecked()
    const frequency = group(zh ? '摘要推送频率' : 'Summary frequency')
    await expect(frequency).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(option(zh ? '每周' : 'Weekly'))
    await expect(option(zh ? '每天' : 'Daily')).toBeChecked()
    const replies = group(zh ? '回复提醒' : 'Replies')
    await expect(replies).toHaveAccessibleDescription(
      zh ? '请选择要接收哪些回复提醒。' : 'Choose which replies to follow.',
    )
    await expect(replies).toBeInvalid()
    const all = option(zh ? '所有回复' : 'All replies')
    await expect(all).not.toBeChecked()
    await userEvent.click(all)
    await expect(all).toBeChecked()
    await expect(replies).toBeValid()
    await expect(replies).not.toHaveAccessibleDescription()
  },
}
