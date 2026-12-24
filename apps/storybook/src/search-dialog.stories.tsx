import { useMessages } from '@aster/i18n/stories'
import { Button, SearchDialog, SearchResults } from '@aster/ui'
import { Bookmark, CircleCheck, FolderKanban } from '@aster/ui/icons'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect, screen, waitFor } from 'storybook/test'
import { FormExample, formArgs, type FormArgs } from './form-examples'

function Search() {
  const t = useMessages()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [followed, setFollowed] = useState('')
  const to = (id: string) => ({
    href: '#' + id,
    onFollow: () => {
      setFollowed(id)
      setOpen(false)
    },
  })
  const title = t('itemsNew')
  const groups = [
    {
      label: t('searchItems'),
      hits: [
        {
          id: 'first',
          to: to('first'),
          mark: <Bookmark />,
          title,
          ranges: [{ start: 0, end: 1 }],
          detail: t('shellProjects'),
        },
        {
          id: 'second',
          to: to('second'),
          mark: <CircleCheck />,
          title: t('inboxAgentDone'),
          excerpt: {
            text: t('inboxNoneDetail'),
            ranges: [{ start: 1, end: 2 }],
          },
        },
      ],
    },
    {
      label: t('shellProjects'),
      hits: [
        {
          id: 'third',
          to: to('third'),
          mark: <FolderKanban />,
          title: t('shellSpaces'),
        },
      ],
    },
  ]
  return (
    <>
      <Button
        onClick={() => {
          setOpen(true)
        }}
      >
        {t('search')}
      </Button>
      <output data-testid="followed">{followed}</output>
      <SearchDialog
        open={open}
        onClose={() => {
          setOpen(false)
        }}
        label={t('search')}
      >
        <SearchResults
          label={t('searchResults')}
          placeholder={t('searchHint')}
          query={query}
          onQueryChange={setQuery}
          note={query === '' ? undefined : t('searchNone')}
          groups={query === '' ? groups : []}
        />
      </SearchDialog>
    </>
  )
}

function Example(settings: FormArgs) {
  return (
    <FormExample settings={settings} width="sheet">
      <Search />
    </FormExample>
  )
}
const meta = {
  title: 'UI/SearchDialog',
  component: Example,
  args: formArgs,
} satisfies Meta<typeof Example>
export default meta

export const Groups: StoryObj<typeof meta> = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Search' }))
    const input = await screen.findByRole('combobox')
    await waitFor(() => expect(input).toHaveFocus())
    const [, second, ...others] = screen.getAllByRole('option')
    await expect(others).toHaveLength(1)
    if (!second) throw new Error('No hit')
    // The arrow keys go through every group while the focus stays in the input.
    await userEvent.keyboard('{ArrowDown}{ArrowDown}')
    await waitFor(() => expect(second).toHaveAttribute('data-highlighted'))
    await expect(input).toHaveFocus()
    await userEvent.keyboard('x')
    await waitFor(() => expect(screen.queryAllByRole('option')).toHaveLength(0))
    await userEvent.keyboard('{Backspace}')
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(3))
    // Without a text nothing is chosen until somebody goes there.
    await userEvent.keyboard('{Enter}')
    await expect(canvas.getByTestId('followed')).toBeEmptyDOMElement()
    await userEvent.keyboard('{ArrowDown}{Enter}')
    await waitFor(() =>
      expect(canvas.getByTestId('followed')).toHaveTextContent('first'),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  },
}
