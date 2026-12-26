import { useMessages } from '@aster/i18n/stories'
import { AmountChart } from '@aster/ui'
import { ThemePair } from '@aster/ui/foundations'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, waitFor } from 'storybook/test'
import { amountExample } from './amount-example'
import { FormExample } from './form-examples'

function Amounts() {
  const t = useMessages()
  const { points, names, format } = amountExample(t)
  return (
    <AmountChart
      label={t('myTimeDays')}
      points={points}
      names={names}
      format={format}
    />
  )
}

function Example() {
  return (
    <ThemePair>
      <FormExample
        settings={{ theme: 'light', locale: 'en', density: 'comfortable' }}
        width="sheet"
      >
        <Amounts />
      </FormExample>
      <FormExample
        settings={{ theme: 'dark', locale: 'zh-CN', density: 'compact' }}
        width="control"
      >
        <Amounts />
      </FormExample>
    </ThemePair>
  )
}

const meta = {
  title: 'UI/AmountChart',
  component: Example,
  parameters: { a11y: { test: 'error' } },
} satisfies Meta<typeof Example>
export default meta

export const Week: StoryObj<typeof meta> = {
  play: async ({ canvas }) => {
    const chart = canvas.getByRole('img', { name: 'Work time by day' })
    // It is drawn once its size is known.
    await waitFor(async () => {
      await expect(chart).not.toBeEmptyDOMElement()
    })
    await expect(canvas.getByText('Above available time')).toBeVisible()
  },
}
