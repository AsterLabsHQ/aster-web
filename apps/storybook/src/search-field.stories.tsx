import { useMessages } from '@aster/i18n/stories'
import { SearchField } from '@aster/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect, waitFor } from 'storybook/test'
import {
  formArgs,
  FormExample,
  type FormArgs,
  useLateAnswer,
} from './form-examples'

function SearchExample({ late = false }: { late?: boolean }) {
  const t = useMessages()
  const [value, setValue] = useState('')
  const [active, setActive] = useState(true)
  const answer = useLateAnswer('')
  return (
    <>
      {active && (
        <SearchField
          label={t('viewSearch')}
          clearLabel={t('viewClearSearch')}
          placeholder={t('viewPlaceholder')}
          value={late ? answer.received : value}
          onValueChange={late ? answer.submit : setValue}
          onExit={() => {
            setActive(false)
          }}
        />
      )}
      <output>{late ? answer.sent : value}</output>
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
    const clear = canvas.getByRole('button', {
      name: args.locale === 'zh-CN' ? '清空搜索' : 'Clear search',
    })
    await userEvent.click(clear)
    await expect(search).toHaveValue('')
    await expect(search).toHaveFocus()
    await expect(result).toBeEmptyDOMElement()
    await userEvent.keyboard('next{Enter}')
    await userEvent.click(search)
    await userEvent.keyboard('{Escape}')
    await expect(result).toBeEmptyDOMElement()
    await expect(search).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    await expect(canvas.queryByRole('searchbox')).toBeNull()
  },
}

export const LateAnswer: StoryObj<typeof meta> = {
  render: (settings) => (
    <FormExample settings={settings}>
      <SearchExample late />
    </FormExample>
  ),
  play: async ({ canvas, userEvent }) => {
    const input = canvas.getByRole('searchbox')
    const sent = canvas.getByRole('status')
    await userEvent.type(input, 'a')
    await waitFor(async () => {
      await expect(sent).toHaveTextContent(/^a$/)
    })
    await userEvent.keyboard('b')
    await waitFor(async () => {
      await expect(sent).toHaveTextContent(/^ab$/)
    })
    await expect(input).toHaveValue('ab')
    await expect(input).toHaveFocus()
  },
}
