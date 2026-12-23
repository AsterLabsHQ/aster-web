import { useMessages } from '@aster/i18n/stories'
import { Block, Field, FieldList, Input, Tag } from '@aster/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, waitFor } from 'storybook/test'
import { useState } from 'react'
import { FormExample, formArgs, type FormArgs } from './form-examples'

function Summary({ columns }: { columns: 1 | 2 }) {
  const t = useMessages()
  const [editing, setEditing] = useState(true)
  const [title, setTitle] = useState(t('gridReports'))
  const empty = t('formEmpty')
  return (
    <Block title={t('formDetails')} type="task">
      <FieldList columns={columns}>
        <Field
          label={t('gridTitle')}
          emptyText={empty}
          edit={{
            label: t('formEdit', { field: t('gridTitle').toLowerCase() }),
            editing,
            onEditingChange: setEditing,
            editor: (
              <Input
                label={t('gridTitle')}
                labelHidden
                size="md"
                value={title}
                onChange={setTitle}
              />
            ),
          }}
        >
          {title}
        </Field>
        <Field
          label={t('gridStatus')}
          emptyText={empty}
          status={{ kind: 'saving', label: t('gridSaving') }}
        >
          <Tag hue="blue">{t('gridInProgress')}</Tag>
        </Field>
        <Field label={t('gridPriority')} emptyText={empty}>
          <Tag hue="orange">{t('gridHigh')}</Tag>
        </Field>
        <Field label={t('gridOwner')} emptyText={empty}>
          {t('gridPersonA')}
        </Field>
        <Field
          label={t('formRouting')}
          emptyText={empty}
          required={t('formRequired')}
        />
        <Field
          label={t('gridMilestone')}
          emptyText={empty}
          status={{ kind: 'error', text: t('gridFailure') }}
        >
          {t('gridBeta')}
        </Field>
      </FieldList>
    </Block>
  )
}

function Example(settings: FormArgs & { columns: 1 | 2 }) {
  return (
    <FormExample
      settings={settings}
      width={settings.columns === 1 ? 'details' : 'sheet'}
    >
      <Summary columns={settings.columns} />
    </FormExample>
  )
}
const meta = {
  title: 'UI/FieldList',
  component: Example,
  args: { ...formArgs, columns: 1 },
} satisfies Meta<typeof Example>
export default meta
type Story = StoryObj<typeof meta>
const check: NonNullable<Story['play']> = async ({
  canvas,
  userEvent,
  args,
}) => {
  const zh = args.locale === 'zh-CN'
  const input = canvas.getByRole('textbox', { name: zh ? '标题' : 'Title' })
  await expect(input).toHaveFocus()
  await expect(canvas.getAllByRole('term')).toHaveLength(6)
  await expect(canvas.getAllByRole('definition')).toHaveLength(6)
  await expect(canvas.getByRole('status')).toHaveAccessibleName(
    zh ? '正在保存' : 'Saving',
  )
  await expect(canvas.getByRole('alert')).toHaveTextContent(
    zh ? '保存失败' : 'Save failed',
  )
  await userEvent.keyboard('{Escape}')
  await waitFor(async () => {
    await expect(
      canvas.getByRole('button', { name: zh ? /^编辑标题/ : /^Edit title/ }),
    ).toHaveFocus()
  })
}
export const One: Story = { play: check }
export const Two: Story = { args: { columns: 2 }, play: check }
