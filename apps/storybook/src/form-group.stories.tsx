import { useMessages } from '@aster/i18n/stories'
import { FormGroup, Input } from '@aster/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect } from 'storybook/test'
import { formArgs, FormExample, type FormArgs } from './form-examples'

function Names() {
  const t = useMessages()
  const [first, setFirst] = useState('')
  const [second, setSecond] = useState('')
  const [focus, setFocus] = useState<object>()
  return (
    <FormGroup
      label={t('fieldOptions')}
      error={first || second ? undefined : t('optionsMissing')}
    >
      <Input
        label={t('optionNumber', { number: 1 })}
        labelHidden
        value={first}
        onChange={setFirst}
        onEnter={() => {
          setFocus({})
        }}
      />
      <Input
        label={t('optionNumber', { number: 2 })}
        labelHidden
        value={second}
        onChange={setSecond}
        focusRequest={focus}
      />
    </FormGroup>
  )
}

function Example(settings: FormArgs) {
  return (
    <FormExample settings={settings}>
      <Names />
    </FormExample>
  )
}

const meta = {
  title: 'UI/FormGroup',
  component: Example,
  args: formArgs,
} satisfies Meta<typeof Example>
export default meta

export const Default: StoryObj<typeof meta> = {
  play: async ({ canvas, userEvent, args }) => {
    const zh = args.locale === 'zh-CN'
    const group = canvas.getByRole('group', { name: zh ? '选项' : 'Options' })
    await expect(group).toHaveAccessibleDescription(
      zh ? '请至少填写一个选项' : 'Enter at least one option',
    )
    const second = canvas.getByRole('textbox', {
      name: zh ? '选项 2' : 'Option 2',
    })
    await userEvent.tab()
    await userEvent.keyboard('{Enter}')
    await expect(second).toHaveFocus()
    await userEvent.type(second, 'B')
    await expect(canvas.queryByRole('alert')).toBeNull()
  },
}
