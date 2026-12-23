import { useMessages } from '@aster/i18n/stories'
import {
  Button,
  DetailDrawer,
  DrawerBody,
  useListFocus,
  Dialog,
  Inline,
  Scope,
  Toaster,
  useToast,
  ItemBody,
  ViewFrame,
} from '@aster/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState, type ReactNode } from 'react'
import { expect, waitFor, within } from 'storybook/test'
import { formArgs, type FormArgs } from './form-examples'
import { StoryLocale } from './story-locale'

function Notifications({ children }: { children: ReactNode }) {
  const t = useMessages()
  return (
    <Toaster labels={{ region: t('toastRegion'), close: t('toastDismiss') }}>
      <Inline className="items-center gap-2">{children}</Inline>
    </Toaster>
  )
}

const meta = {
  title: 'UI/Toast',
  args: formArgs,
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story, { args }) => (
      <StoryLocale key={args.locale} locale={args.locale}>
        <Scope theme={args.theme} density={args.density}>
          <ViewFrame
            toolbar={
              <Notifications>
                <Story />
              </Notifications>
            }
          >
            {null}
          </ViewFrame>
        </Scope>
      </StoryLocale>
    ),
  ],
} satisfies Meta<FormArgs>
export default meta
type Story = StoryObj<FormArgs>

async function dismissAll({
  canvas,
  userEvent,
  args,
}: Parameters<NonNullable<Story['play']>>[0]) {
  const buttons = canvas.getAllByRole('button', {
    name: args.locale === 'zh-CN' ? '关闭通知' : 'Dismiss notification',
  })
  for (const button of buttons) {
    await userEvent.click(button)
    await waitFor(async () => {
      await expect(button).not.toBeInTheDocument()
    })
  }
}

function ToneButtons() {
  const t = useMessages()
  const { show } = useToast()
  return (
    <>
      <Button onClick={() => show({ title: t('toastArchived') })}>
        {t('toastNeutral')}
      </Button>
      <Button
        onClick={() =>
          show({
            title: t('toastExported'),
            detail: t('toastDownload'),
            tone: 'success',
          })
        }
      >
        {t('toastSuccess')}
      </Button>
      <Button
        onClick={() =>
          show({
            title: t('toastSkipped'),
            tone: 'warning',
            action: {
              label: t('toastRetry'),
              onSelect: () =>
                show({ title: t('toastMoved', { id: '3' }), tone: 'success' }),
            },
          })
        }
      >
        {t('toastWarning')}
      </Button>
      <Button
        onClick={() =>
          show({
            title: t('toastBlocked'),
            detail: t('toastReviewer'),
            tone: 'destructive',
          })
        }
      >
        {t('toastDestructive')}
      </Button>
      <Button
        onClick={() =>
          show({
            title: t('toastLongTitle'),
            detail: t('toastLongDetail'),
          })
        }
      >
        {t('toastLong')}
      </Button>
    </>
  )
}

export const Tones: Story = {
  render: () => <ToneButtons />,
  play: async (context) => {
    const { canvas, userEvent, args } = context
    const zh = args.locale === 'zh-CN'
    const press = (name: string) =>
      userEvent.click(canvas.getByRole('button', { name }))
    await press(zh ? '中性' : 'Neutral')
    const region = within(
      await canvas.findByRole('region', {
        name: zh ? '通知' : 'Notifications',
      }),
    )
    const first = await region.findByText(
      zh ? 'WEB-1 已归档' : 'WEB-1 archived',
    )
    await waitFor(async () => {
      await expect(first).toBeVisible()
    })
    await press(zh ? '关闭通知' : 'Dismiss notification')
    await waitFor(async () => {
      await expect(first).not.toBeInTheDocument()
    })
    await press(zh ? '成功' : 'Success')
    await waitFor(async () => {
      await expect(
        canvas.getByText(
          zh ? '请在下载文件夹中查看文件。' : 'Find the file in Downloads.',
        ),
      ).toBeVisible()
    })
    await press(zh ? '警告' : 'Warning')
    await press(zh ? '重试' : 'Retry')
    await waitFor(async () => {
      await expect(
        canvas.getByText(zh ? 'WEB-3 已移动' : 'WEB-3 moved'),
      ).toBeVisible()
    })
    await press(zh ? '严重' : 'Destructive')
    await expect(await canvas.findByRole('alert')).toHaveTextContent(
      zh ? '请先添加审核人。' : 'Add a reviewer first.',
    )
    await press(zh ? '长消息' : 'Long message')
    await waitFor(async () => {
      await expect(canvas.queryByText(/WEB-2/)).toBeNull()
      await expect(canvas.queryByText(/WEB-3 skipped|已跳过 WEB-3/)).toBeNull()
      await expect(
        canvas.getByText(zh ? /请先指定审核人/ : /Assign a reviewer/),
      ).toBeVisible()
    })
    await userEvent.keyboard('{F6}')
    await canvas.findByRole('alertdialog')
    await dismissAll(context)
  },
}

function NextToast() {
  const t = useMessages()
  const { show } = useToast()
  const [next, setNext] = useState(1)
  return (
    <Button
      onClick={() => {
        show({ title: t('toastMoved', { id: String(next) }) })
        setNext(next + 1)
      }}
    >
      {t('toastNext')}
    </Button>
  )
}

export const Stack: Story = {
  render: () => <NextToast />,
  play: async (context) => {
    const { canvas, userEvent, args } = context
    const zh = args.locale === 'zh-CN'
    const next = canvas.getByRole('button', {
      name: zh ? '下一条通知' : 'Next toast',
    })
    await userEvent.click(next)
    const oldest = await canvas.findByText(/WEB-1 /)
    for (let i = 0; i < 3; i++) await userEvent.click(next)
    await waitFor(async () => {
      await expect(oldest).not.toBeInTheDocument()
      const dialogs = canvas.getAllByRole('dialog')
      await expect(dialogs).toHaveLength(3)
      for (const [i, dialog] of dialogs.entries()) {
        await expect(dialog).toHaveAccessibleName(
          `WEB-${String(4 - i)} ${zh ? '已移动' : 'moved'}`,
        )
      }
    })
    await userEvent.keyboard('{F6}')
    await userEvent.tab()
    const newest = canvas.getByRole('dialog', { name: /WEB-4 / })
    await expect(newest).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    await waitFor(async () => {
      await expect(newest).not.toBeInTheDocument()
      await expect(canvas.getByRole('dialog', { name: /WEB-3 / })).toBeVisible()
    })
    await dismissAll(context)
  },
}

function ArchiveItem() {
  const t = useMessages()
  const { show } = useToast()
  const [archived, setArchived] = useState(false)
  const [total, setTotal] = useState(0)
  function archive() {
    setArchived(true)
    show({
      title: t('toastArchived'),
      action: {
        label: t('gridUndo'),
        onSelect: () => {
          setArchived(false)
          setTotal((value) => value + 1)
        },
      },
    })
  }
  return (
    <>
      {!archived && <p>{t('gridPlan')}</p>}
      <Button onClick={archive} disabled={archived}>
        {t('toastArchive')}
      </Button>
      <output>{t('toastRestored', { total })}</output>
    </>
  )
}

export const Undo: Story = {
  render: () => <ArchiveItem />,
  play: async ({ canvas, userEvent, args }) => {
    const zh = args.locale === 'zh-CN'
    const item = zh ? '制定发布计划' : 'Prepare the release plan'
    await expect(canvas.getByText(item)).toBeVisible()
    await userEvent.click(
      canvas.getByRole('button', { name: zh ? '归档' : 'Archive' }),
    )
    await expect(canvas.queryByText(item)).toBeNull()
    const undo = await canvas.findByRole('button', {
      name: zh ? '撤销' : 'Undo',
    })
    await userEvent.click(undo)
    await waitFor(async () => {
      await expect(undo).not.toBeInTheDocument()
      await expect(canvas.getByText(item)).toBeVisible()
      await expect(canvas.getByRole('status')).toHaveTextContent(
        zh ? '已恢复：1' : 'Restored: 1',
      )
    })
  },
}

function ExportItem() {
  const t = useMessages()
  const { show, close } = useToast()
  const id = 'export'
  return (
    <>
      <Button onClick={() => show({ id, title: t('toastStarted') })}>
        {t('toastExport')}
      </Button>
      <NextToast />
      <Button
        onClick={() =>
          show({
            id,
            title: t('toastReady'),
            tone: 'success',
            detail: t('toastDownload'),
          })
        }
      >
        {t('toastFinish')}
      </Button>
      <Button
        onClick={() => {
          close(id)
        }}
      >
        {t('gridCancel')}
      </Button>
    </>
  )
}

export const Replace: Story = {
  render: () => <ExportItem />,
  play: async (context) => {
    const { canvas, userEvent, args } = context
    const zh = args.locale === 'zh-CN'
    const press = (name: string) =>
      userEvent.click(canvas.getByRole('button', { name }))
    await press(zh ? '导出' : 'Export')
    const original = await canvas.findByRole('dialog', {
      name: zh ? '开始导出' : 'Export started',
    })
    await press(zh ? '下一条通知' : 'Next toast')
    await press(zh ? '完成' : 'Finish')
    await waitFor(async () => {
      await expect(original).toHaveAccessibleName(
        zh ? '导出完成' : 'Export ready',
      )
      await expect(original).toHaveAccessibleDescription(
        zh ? '请在下载文件夹中查看文件。' : 'Find the file in Downloads.',
      )
      await expect(canvas.getAllByRole('dialog')).toHaveLength(2)
    })
    await press(zh ? '取消' : 'Cancel')
    await waitFor(async () => {
      await expect(original).not.toBeInTheDocument()
      await expect(canvas.getByRole('dialog', { name: /WEB-1 / })).toBeVisible()
    })
    await dismissAll(context)
  },
}

function ModalExamples() {
  const [open, setOpen] = useState(false)
  const [width, setWidth] = useState<number>()
  const focus = useListFocus()
  const t = useMessages()
  return (
    <>
      <NextToast />
      <Dialog
        trigger={t('toastDialog')}
        title={t('about')}
        description={t('description')}
        close={t('close')}
      />
      <Button
        onClick={(event) => {
          focus.attach(event.currentTarget)
          setOpen(true)
        }}
      >
        {t('toastDrawer')}
      </Button>
      <DetailDrawer
        open={open}
        onOpenChange={setOpen}
        itemKey="item"
        title={t('toastItem')}
        breadcrumb={t('toastItem')}
        width={width}
        onWidthChange={setWidth}
        labels={{
          close: t('close'),
          resize: t('drawerResize'),
        }}
        returnFocus={focus.ref}
      >
        <DrawerBody>
          <ItemBody>{t('gridPlan')}</ItemBody>
        </DrawerBody>
      </DetailDrawer>
    </>
  )
}

export const Overlays: Story = {
  render: () => <ModalExamples />,
  play: async ({ canvas, userEvent, args }) => {
    const zh = args.locale === 'zh-CN'
    for (const [trigger, title, focus] of [
      [
        zh ? '打开对话框' : 'Open dialog',
        zh ? '关于 Aster' : 'About Aster',
        'close',
      ],
      [
        zh ? '打开抽屉' : 'Open drawer',
        zh ? '工作项详情' : 'Item details',
        'popup',
      ],
    ] as const) {
      await userEvent.click(
        canvas.getByRole('button', { name: zh ? '下一条通知' : 'Next toast' }),
      )
      const toast = await canvas.findByRole('dialog', { name: /WEB-/ })
      await userEvent.click(canvas.getByRole('button', { name: trigger }))
      const overlay = await canvas.findByRole('dialog', { name: title })
      const close = within(overlay).getByRole('button', {
        name: zh ? '关闭' : 'Close',
      })
      await waitFor(async () => {
        await expect(focus === 'popup' ? overlay : close).toHaveFocus()
      })
      await userEvent.click(
        within(toast).getByRole('button', {
          name: zh ? '关闭通知' : 'Dismiss notification',
        }),
      )
      await waitFor(async () => {
        await expect(toast).not.toBeInTheDocument()
        await expect(overlay).toBeVisible()
      })
      await userEvent.click(close)
      await waitFor(async () => {
        await expect(overlay).not.toBeInTheDocument()
      })
    }
  },
}
