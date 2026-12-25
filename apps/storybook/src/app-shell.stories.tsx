import { Scope } from '@aster/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, waitFor } from 'storybook/test'
import { formArgs, popupGone, type FormArgs } from './form-examples'
import { StoryLocale } from './story-locale'
import { WorkspaceFrame, type WorkspaceExample } from './workspace-frame'

type Args = FormArgs & { example: WorkspaceExample }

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
    await popupGone(canvas)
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
