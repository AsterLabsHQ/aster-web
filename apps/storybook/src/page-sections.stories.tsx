import { useMessages } from '@aster/i18n/stories'
import { PageSections } from '@aster/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect, within } from 'storybook/test'
import { FormExample, formArgs, type FormArgs } from './form-examples'

function Sections() {
  const t = useMessages()
  const [shown, setShown] = useState('board')
  const sectionOf = (id: string, text: string) => ({
    id,
    text,
    to: {
      href: '#' + id,
      current: id === shown,
      onFollow: () => {
        setShown(id)
      },
    },
  })
  return (
    <PageSections
      label={t('tabsSectionList')}
      groups={[
        {
          id: 'views',
          title: t('shellProjects'),
          sections: [
            sectionOf('table', t('tabTable')),
            sectionOf('board', t('tabBoard')),
          ],
        },
        {
          id: 'spaces',
          title: t('shellSpaces'),
          sections: [sectionOf('timeline', t('tabTimeline'))],
        },
      ]}
    >
      <output data-testid="shown">
        {t(
          shown === 'table'
            ? 'tabPanelTable'
            : shown === 'board'
              ? 'tabPanelBoard'
              : 'tabPanelTimeline',
        )}
      </output>
    </PageSections>
  )
}
function Example(settings: FormArgs) {
  return (
    <FormExample settings={settings} width="details">
      <Sections />
    </FormExample>
  )
}
const meta = {
  title: 'UI/PageSections',
  component: Example,
  args: formArgs,
} satisfies Meta<typeof Example>
export default meta
export const Links: StoryObj<typeof meta> = {
  play: async ({ canvas, userEvent, args }) => {
    const zh = args.locale === 'zh-CN'
    const links = within(canvas.getByRole('navigation')).getAllByRole('link')
    await expect(links).toHaveLength(3)
    const [first, second] = links
    if (!first || !second) throw new Error('No link')
    await expect(second).toHaveAttribute('aria-current', 'page')
    await userEvent.click(first)
    await expect(first).toHaveAttribute('aria-current', 'page')
    await expect(second).not.toHaveAttribute('aria-current')
    const shown = canvas.getByTestId('shown')
    await expect(shown).toHaveTextContent(
      zh ? '表格视图内容' : 'Table view content',
    )
    await userEvent.tab()
    await expect(second).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    await expect(second).toHaveAttribute('aria-current', 'page')
    await expect(first).not.toHaveAttribute('aria-current')
    await expect(shown).toHaveTextContent(
      zh ? '看板视图内容' : 'Board view content',
    )
  },
}
