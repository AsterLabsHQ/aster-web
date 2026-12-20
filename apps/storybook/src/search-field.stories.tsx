import { useMessages } from '@aster/i18n'
import { SearchField } from '@aster/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect, waitFor } from 'storybook/test'
import { formArgs, FormExample, type FormArgs } from './form-examples'

function SearchExample() {
  const t = useMessages()
  const [value, setValue] = useState('')
  const [active, setActive] = useState(true)
  return (
    <>
      {active && (
        <SearchField
          label={t('viewSearch')}
          placeholder={t('viewPlaceholder')}
          value={value}
          onValueChange={setValue}
          onExit={() => {
            setActive(false)
          }}
        />
      )}
      <output>{value}</output>
    </>
  )
}

function Example(settings: FormArgs) {
  return (
    <FormExample settings={settings}>
      <SearchExample />
    </FormExample>
  )
}

const meta = {
  title: 'UI/SearchField',
  component: Example,
  args: formArgs,
} satisfies Meta<typeof Example>
export default meta
export const All: StoryObj<typeof meta> = {
  play: async ({ canvas, userEvent, args }) => {
    const search = canvas.getByRole('searchbox', {
      name: args.locale === 'zh-CN' ? '搜索工作项' : 'Search work items',
    })
    const result = canvas.getByRole('status')
    await userEvent.type(search, 'plan')
    await waitFor(async () => {
      await expect(result).toHaveTextContent('plan')
    })
    await userEvent.keyboard('s{Enter}')
    await expect(result).toHaveTextContent('plans')
    await userEvent.keyboard('{Backspace}{Tab}')
    await expect(result).toHaveTextContent(/^plan$/)
    await userEvent.click(search)
    await userEvent.keyboard('{Escape}')
    await expect(result).toBeEmptyDOMElement()
    await expect(search).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    await expect(canvas.queryByRole('searchbox')).toBeNull()
  },
}
