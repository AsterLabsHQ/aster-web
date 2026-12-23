import { useMessages } from '@aster/i18n/stories'
import {
  Block,
  Button,
  Checkbox,
  Inline,
  Separator,
  Stack,
  Tag,
} from '@aster/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, within } from 'storybook/test'
import { Fragment, useState } from 'react'
import { FormExample, formArgs, type FormArgs } from './form-examples'
import { useCountFormat } from './story-locale'

function Checklist() {
  const t = useMessages()
  const format = useCountFormat()
  const [showDone, setShowDone] = useState(true)
  const [done, setDone] = useState(new Set(['gridLocales']))
  const items = (
    ['gridDashboard', 'gridLocales', 'gridReports', 'gridExport'] as const
  ).filter((id) => showDone || !done.has(id))
  return (
    <Block
      title={t('formChecklist')}
      type="task"
      count={{
        value: items.length,
        label: t('gridItems', { count: items.length }),
        format,
      }}
      actions={
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setShowDone(!showDone)
          }}
        >
          {t(showDone ? 'formHideDone' : 'menuShowCompleted')}
        </Button>
      }
    >
      <Stack className="gap-2">
        {items.map((id, index) => (
          <Fragment key={id}>
            {index > 0 && <Separator />}
            <Inline className="items-center justify-between gap-2">
              <Checkbox
                label={t(id)}
                checked={done.has(id)}
                onCheckedChange={(checked) => {
                  const next = new Set(done)
                  if (checked) next.add(id)
                  else next.delete(id)
                  setDone(next)
                }}
              />
              {done.has(id) ? (
                <Tag hue="green" variant="solid">
                  {t('gridDone')}
                </Tag>
              ) : (
                <Tag hue="blue">{t('gridInProgress')}</Tag>
              )}
            </Inline>
          </Fragment>
        ))}
      </Stack>
    </Block>
  )
}

function Example(settings: FormArgs) {
  return (
    <FormExample settings={settings} width="details">
      <Checklist />
    </FormExample>
  )
}
const meta = {
  title: 'UI/Block',
  component: Example,
  args: formArgs,
} satisfies Meta<typeof Example>
export default meta
export const List: StoryObj<typeof meta> = {
  play: async ({ canvas, userEvent, args }) => {
    const zh = args.locale === 'zh-CN'
    const region = canvas.getByRole('region', {
      name: zh ? /发布清单/ : /Release checklist/,
    })
    const list = within(region)
    await expect(list.getByRole('heading', { level: 2 })).toHaveTextContent(
      zh ? '发布清单' : 'Release checklist',
    )
    await expect(list.getAllByRole('checkbox')).toHaveLength(4)
    await userEvent.click(list.getByRole('button'))
    await expect(list.getAllByRole('checkbox')).toHaveLength(3)
    await userEvent.click(
      list.getByRole('checkbox', {
        name: zh ? '更新项目概览' : 'Refresh the project dashboard',
      }),
    )
    await expect(list.getAllByRole('checkbox')).toHaveLength(2)
  },
}
function FlushContent() {
  const t = useMessages()
  const [show, setShow] = useState(true)
  return (
    <Block
      title={t('formLongTitle')}
      level={3}
      padding="none"
      actions={
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setShow(!show)
          }}
        >
          {t(show ? 'formHideDone' : 'menuShowCompleted')}
        </Button>
      }
    >
      {show && (
        <Button
          variant="ghost"
          onClick={() => {
            setShow(false)
          }}
        >
          {t('gridDashboard')}
        </Button>
      )}
    </Block>
  )
}
export const Flush: StoryObj<typeof meta> = {
  render: (settings) => (
    <FormExample settings={settings}>
      <FlushContent />
    </FormExample>
  ),
  play: async ({ canvas, userEvent, args }) => {
    const name =
      args.locale === 'zh-CN'
        ? '新版项目概览与每周邮件报告的发布检查清单'
        : 'Release checklist for the new dashboard and weekly email reports'
    await expect(
      canvas.getByRole('heading', { level: 3 }),
    ).toHaveAccessibleName(name)
    await expect(canvas.getByRole('region')).toHaveAccessibleName(name)
    await userEvent.tab()
    await userEvent.tab()
    await expect(canvas.getAllByRole('button')[1]).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    await expect(canvas.getAllByRole('button')).toHaveLength(1)
  },
}
