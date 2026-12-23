import { useMessages } from '@aster/i18n/stories'
import { PathSheet } from '@aster/ui/foundations'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, within } from 'storybook/test'
import { FormExample, formArgs, type FormArgs } from './form-examples'
import { ProjectPath } from './project-path'

function Paths() {
  const t = useMessages()
  return (
    <PathSheet>
      <ProjectPath />
      <ProjectPath label={t('pathMiddle')} />
      <ProjectPath label={t('pathShort')} />
      <ProjectPath staticRoot label={t('pathClipped')} />
    </PathSheet>
  )
}

function Examples(settings: FormArgs) {
  return (
    <FormExample settings={settings} width="choices">
      <Paths />
    </FormExample>
  )
}
const meta = {
  title: 'UI/Breadcrumb',
  component: Examples,
  args: formArgs,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof Examples>
export default meta
export const All: StoryObj<typeof meta> = {
  play: async ({ canvas, userEvent, args }) => {
    const zh = args.locale === 'zh-CN'
    const paths = canvas.getAllByRole('navigation')
    const [wide, , , narrow] = paths
    if (!wide || !narrow) throw Error('Missing path')
    await expect(paths).toHaveLength(4)
    const current = zh ? '项目通知与权限设置' : 'Project settings'
    for (const path of paths) {
      const list = within(path).getByRole('list')
      await expect(
        within(list).getByRole('listitem', { current: 'page' }),
      ).toHaveTextContent(current)
      await expect(
        within(list).queryByRole('button', { name: current }),
      ).toBeNull()
    }
    const last = within(narrow)
    await userEvent.click(
      last.getByRole('button', {
        name: zh ? '更多上级页面' : 'More locations',
      }),
    )
    const root = zh ? '产品设计团队' : 'Product design'
    const unavailable = await canvas.findByRole('menuitem', { name: root })
    await expect(unavailable).toHaveAttribute('aria-disabled', 'true')
    const projects = zh ? '全部项目' : 'All projects'
    await userEvent.click(
      await canvas.findByRole('menuitem', { name: projects }),
    )
    await expect(
      last.getByRole('listitem', { current: 'page' }),
    ).toHaveTextContent(projects)
    const first = within(wide)

    await userEvent.click(first.getByRole('button', { name: root }))
    await expect(
      first.getByRole('listitem', { current: 'page' }),
    ).toHaveTextContent(root)
  },
}
export const Fluid: StoryObj<typeof meta> = {
  render: (settings) => (
    <FormExample settings={settings} width="choices">
      <ProjectPath />
    </FormExample>
  ),
}
