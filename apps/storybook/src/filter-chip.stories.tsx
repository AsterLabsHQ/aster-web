import { useMessages } from '@aster/i18n/stories'
import { FilterChip, Inline } from '@aster/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect } from 'storybook/test'
import { formArgs, FormExample, type FormArgs } from './form-examples'

function Chips() {
  const t = useMessages()
  const [removed, setRemoved] = useState<readonly string[]>([])
  const [active, setActive] = useState('')
  const choices = [
    { field: t('gridStatus'), text: t('panelIs') + ' ' + t('gridInProgress') },
    {
      field: t('gridTitle'),
      text: t('panelContains') + ' ' + t('formLongTitle'),
    },
    { field: t('panelUnknownField'), text: t('panelEmpty'), invalid: true },
    { field: undefined, text: t('viewAny', { count: 3 }) },
  ]
  return (
    <>
      <Inline className="flex-wrap gap-2">
        {choices.map((choice) => {
          const name =
            choice.field === undefined
              ? choice.text
              : choice.field + ' ' + choice.text
          if (removed.includes(name)) return null
          return (
            <FilterChip
              key={name}
              field={choice.field}
              text={choice.text}
              invalid={choice.invalid}
              removeLabel={t('tagRemove', { label: name })}
              onClick={() => {
                setActive(name)
              }}
              onRemove={() => {
                setRemoved([...removed, name])
                setActive('')
              }}
            />
          )
        })}
      </Inline>
      <output>{active}</output>
    </>
  )
}

function Example(settings: FormArgs) {
  return (
    <FormExample settings={settings} width="sheet">
      <Chips />
    </FormExample>
  )
}

const meta = {
  title: 'UI/FilterChip',
  component: Example,
  args: formArgs,
} satisfies Meta<typeof Example>
export default meta
export const All: StoryObj<typeof meta> = {
  play: async ({ canvas, userEvent, args }) => {
    const zh = args.locale === 'zh-CN'
    const name = zh ? '状态 是 进行中' : 'Status is In progress'
    const status = canvas.getByRole('button', { name })
    await userEvent.click(status)
    await expect(canvas.getByRole('status')).toHaveTextContent(name)
    await userEvent.keyboard('{Delete}')
    await expect(canvas.queryByRole('button', { name })).toBeNull()
    await userEvent.click(
      canvas.getByRole('button', {
        name: zh ? /^移除 未知字段/ : /^Remove Unknown field/,
      }),
    )
    await expect(
      canvas.queryByRole('button', {
        name: zh ? /^未知字段/ : /^Unknown field/,
      }),
    ).toBeNull()
    await userEvent.hover(
      canvas.getByRole('button', { name: zh ? /^标题/ : /^Title/ }),
    )
    await expect(await canvas.findByRole('tooltip')).toHaveTextContent(
      zh ? '新版项目概览' : 'Release checklist',
    )
  },
}
