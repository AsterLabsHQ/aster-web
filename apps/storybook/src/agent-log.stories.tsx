import { useMessages } from '@aster/i18n/stories'
import { AgentLog, Button, Stack, type AgentLogProps } from '@aster/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect } from 'storybook/test'
import { formArgs, FormExample, type FormArgs } from './form-examples'

function createEntry(
  id: number,
  time: string,
  text: string,
  kindText: string,
  record?: (id: number) => void,
): AgentLogProps['entries'][number] {
  return {
    id: String(id),
    time,
    kind: 'progress',
    text,
    // Only the row reads the label when the entry object stays the same.
    get kindText() {
      record?.(id)
      return kindText
    },
  }
}

function Stream({ record }: { record?: (id: number) => void }) {
  const t = useMessages()
  const [open, setOpen] = useState(true)
  function entry(id: number): AgentLogProps['entries'][number] {
    return createEntry(
      id,
      t('runTime', {
        minutes: String(Math.floor(id / 60)).padStart(2, '0'),
        seconds: String(id % 60).padStart(2, '0'),
      }),
      t('runFound', { id }),
      t('runProgress'),
      record,
    )
  }
  const [entries, setEntries] = useState(() =>
    Array.from({ length: 2000 }, (_, i) => entry(i + 1)),
  )
  return (
    <Stack className="gap-3">
      <AgentLog
        label={t('runLog')}
        open={open}
        onOpenChange={setOpen}
        entries={entries}
        latestLabel={t('runLatest')}
        expandLabel={t('runExpand')}
        collapseLabel={t('runCollapse')}
        emptyText={t('runEmpty')}
      />
      <Button
        onClick={() => {
          setEntries([...entries, entry(entries.length + 1)])
        }}
      >
        {t('runNext')}
      </Button>
    </Stack>
  )
}

const meta = {
  title: 'UI/Agent log',
  args: formArgs,
} satisfies Meta<FormArgs>
export default meta

export const Append: StoryObj<FormArgs> = {
  render: (args) => (
    <FormExample settings={args} width="sheet">
      <Stream />
    </FormExample>
  ),
  play: async ({ args, mount, userEvent }) => {
    const renders: number[] = []
    function record(id: number) {
      renders.push(id)
    }
    const canvas = await mount(
      <FormExample settings={args} width="sheet">
        <Stream record={record} />
      </FormExample>,
    )
    await expect(renders).toHaveLength(2000)
    const initial = renders.length
    await userEvent.click(
      canvas.getByRole('button', { name: /Next event|下一事件/ }),
    )
    await expect(renders.slice(initial)).toEqual([2001])
    await expect(canvas.getByText(/WEB-2001/)).toBeVisible()
  },
}
