import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, waitFor } from 'storybook/test'
import { SwitchExamples, RadioExamples, AccessCards } from './choice-examples'
import { useMessages } from '@aster/i18n/stories'
import { Block, Stack, Switch, Toaster, useToast } from '@aster/ui'
import { useState, useEffect } from 'react'
import { requestSetting } from './view-query-server'
import { ProjectPath } from './project-path'
import { FormExample, formArgs, type FormArgs } from './form-examples'

function Examples(settings: FormArgs) {
  return (
    <FormExample settings={settings}>
      <SwitchExamples />
    </FormExample>
  )
}
const meta = {
  title: 'UI/Switch',
  parameters: { layout: 'fullscreen' },
  component: Examples,
  args: formArgs,
} satisfies Meta<typeof Examples>
export default meta

function Setting({ digest = false }: { digest?: boolean }) {
  const t = useMessages()
  const { show } = useToast()
  const [checked, setChecked] = useState(digest)
  const [pending, send] = useState<boolean>()
  useEffect(() => {
    if (pending === undefined) return
    return requestSetting(digest, (accepted) => {
      if (!accepted) show({ tone: 'destructive', title: t('refusedDigest') })
      else setChecked(pending)
      send(undefined)
    })
  }, [digest, pending, show, t])
  return (
    <Switch
      label={digest ? t('notifyDigest') : t('notifyOwners')}
      description={digest ? undefined : t('notifyOwnersHint')}
      checked={pending ?? checked}
      pending={pending === undefined ? undefined : t('gridSaving')}
      onCheckedChange={send}
    />
  )
}
function ProjectSettings() {
  const t = useMessages()
  return (
    <Toaster labels={{ region: t('settingsResult'), close: t('toastDismiss') }}>
      <ProjectPath />
      <Block title={t('accessTitle')}>
        <AccessCards />
      </Block>
      <Block title={t('toastRegion')}>
        <Stack className="gap-3">
          <Setting />
          <Setting digest />
          <Switch
            label={t('notifyComments')}
            checked
            pending={t('gridSaving')}
            onCheckedChange={() => undefined}
          />
          <Switch
            label={t('notifyApprovals')}
            checked
            unavailable={t('notifyRequired')}
            onCheckedChange={() => undefined}
          />
        </Stack>
      </Block>
    </Toaster>
  )
}
export const Settings: StoryObj<typeof meta> = {
  render: (settings) => (
    <FormExample settings={settings} width="choices">
      <ProjectSettings />
    </FormExample>
  ),
  play: async ({ canvas, args, userEvent }) => {
    const zh = args.locale === 'zh-CN'
    const digest = canvas.getByRole('switch', {
      name: zh ? '项目周报' : 'Weekly summary',
    })
    await userEvent.click(digest)
    await canvas.findByRole('alert')
    await userEvent.keyboard('{F6}')
    const refusal = await canvas.findByRole('alertdialog', {
      name: zh
        ? '此项目要求开启周报，无法关闭。'
        : 'Weekly summaries are required for this project.',
    })
    await waitFor(async () => {
      await expect(refusal).toBeVisible()
    })
    await expect(digest).toBeChecked()
    await userEvent.click(
      canvas.getByRole('button', {
        name: zh ? '关闭通知' : 'Dismiss notification',
      }),
    )
    await waitFor(async () => {
      await expect(refusal).not.toBeInTheDocument()
    })
  },
}
export const Sheet: StoryObj<typeof meta> = {
  render: (settings) => (
    <FormExample settings={settings} width="choices">
      <SwitchExamples />
      <RadioExamples />
    </FormExample>
  ),
}

export const All: StoryObj<typeof meta> = {
  play: async ({ canvas, userEvent, args }) => {
    const zh = args.locale === 'zh-CN'
    const owners = zh ? '通知负责人' : 'Notify owners'
    const control = (name: string) => canvas.getByRole('switch', { name })
    const owner = control(owners)
    await expect(owner).not.toBeChecked()
    await expect(owner).toHaveAccessibleDescription(
      zh
        ? '任务转交时，向新负责人发送邮件。'
        : 'Send an email when a task changes hands.',
    )
    await userEvent.click(canvas.getByText(owners))
    await expect(owner).toBeChecked()
    const digest = control(zh ? '项目周报' : 'Weekly summary')
    await expect(digest).toBeChecked()
    const pending = control(
      zh ? '有新评论时通知我' : 'Notify me of new comments',
    )
    await expect(pending).toHaveAttribute('aria-busy', 'true')
    await expect(pending).toHaveAccessibleDescription(
      zh ? '正在保存' : 'Saving',
    )
    await expect(pending).toBeChecked()
    await userEvent.click(pending)
    await expect(owner).toBeChecked()
    const unavailable = control(zh ? '审批提醒' : 'Approval reminders')
    await expect(unavailable).toHaveAttribute('aria-disabled', 'true')
    await expect(unavailable).toHaveAccessibleDescription(
      zh
        ? '组织要求开启审批提醒。'
        : 'Your organization requires approval reminders.',
    )
    await userEvent.click(unavailable)
    await expect(digest).toBeChecked()
    const hidden = control(zh ? '邮件提醒' : 'Email alerts')
    await userEvent.click(hidden)
    await expect(hidden).toBeChecked()
    await userEvent.keyboard(' ')
    await expect(hidden).not.toBeChecked()
    await userEvent.click(owner)
    await expect(owner).not.toBeChecked()
  },
}
