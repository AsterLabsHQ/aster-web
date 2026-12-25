import { useMessages } from '@aster/i18n/stories'
import { Scope, Toaster } from '@aster/ui'
import {
  WorkItemsPage,
  type WorkItemType,
  type WorkItemView,
} from '@aster/work-items'
import type { Meta, StoryObj } from '@storybook/react-vite'
import type { ReactNode } from 'react'
import { formArgs, type FormArgs } from './form-examples'
import { StoryLocale } from './story-locale'
import { useWorkItemSource } from './work-item-source'
import { WorkspaceFrame } from './workspace-frame'

type Args = FormArgs & {
  view: WorkItemView
  group?: readonly string[] | undefined
}

function Page({
  locale,
  view,
  group = [],
  title,
  type,
  space,
  sidebarButton,
}: Pick<Args, 'locale' | 'view' | 'group'> & {
  title: string
  type: WorkItemType
  space: string
  sidebarButton: ReactNode
}) {
  const source = useWorkItemSource(locale, type, { view, group })
  return (
    <WorkItemsPage
      source={source}
      title={title}
      type={type}
      space={space}
      sidebarButton={sidebarButton}
    />
  )
}

function Workspace({
  locale,
  view,
  group,
}: Pick<Args, 'locale' | 'view' | 'group'>) {
  const t = useMessages()
  return (
    <Toaster labels={{ region: t('toastRegion'), close: t('toastDismiss') }}>
      <WorkspaceFrame
        locale={locale}
        example="workspace"
        content={(page) => (
          <Page
            key={page.type}
            locale={locale}
            view={view}
            group={group}
            title={page.title}
            type={page.type}
            space={page.space}
            sidebarButton={page.sidebarButton}
          />
        )}
      />
    </Toaster>
  )
}

function Example(args: Args) {
  return (
    <StoryLocale key={args.locale} locale={args.locale}>
      <div className="min-w-0">
        <Scope theme={args.theme} density={args.density}>
          <Workspace locale={args.locale} view={args.view} group={args.group} />
        </Scope>
      </div>
    </StoryLocale>
  )
}

const meta = {
  title: 'Pages/Work items',
  component: Example,
  parameters: { layout: 'fullscreen' },
  args: formArgs,
} satisfies Meta<typeof Example>
export default meta
type Story = StoryObj<typeof meta>

export const Table: Story = { args: { view: 'table' } }
export const Grouped: Story = { args: { view: 'table', group: ['status'] } }
export const Gantt: Story = { args: { view: 'gantt' } }
export const Board: Story = { args: { view: 'board' } }
export const Calendar: Story = { args: { view: 'calendar' } }
