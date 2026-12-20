import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, waitFor } from 'storybook/test'
import grid from './grid.stories'
import board from './board.stories'
import { formArgs, type FormArgs } from './form-examples'

type Args = FormArgs & {
  example: 'detail' | 'detail-loading' | 'detail-failed' | 'board'
}

const BoardExample = board.component
const GridExample = grid.component
function Example({ example, theme, density, locale }: Args) {
  return example === 'board' ? (
    <BoardExample
      theme={theme}
      density={density}
      locale={locale}
      example="detail"
    />
  ) : (
    <GridExample
      theme={theme}
      density={density}
      locale={locale}
      example={example}
      onRangeChange={grid.args.onRangeChange}
      onColumnResize={grid.args.onColumnResize}
      onOpenRow={grid.args.onOpenRow}
    />
  )
}

const meta = {
  title: 'UI/Detail drawer',
  component: Example,
  parameters: { layout: 'fullscreen' },
  args: formArgs,
} satisfies Meta<typeof Example>
export default meta
type Story = StoryObj<typeof meta>
export const Item: Story = {
  args: { example: 'detail' },
  play: async ({ canvas }) => {
    const dialog = await canvas.findByRole('dialog', { name: /WEB-1003/ })
    await waitFor(async () => {
      await expect(dialog).toHaveFocus()
    })
  },
}
export const Board: Story = { args: { example: 'board' } }
export const Loading: Story = { args: { example: 'detail-loading' } }
export const Failed: Story = { args: { example: 'detail-failed' } }
