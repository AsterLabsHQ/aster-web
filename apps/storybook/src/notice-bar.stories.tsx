import { useMessages } from '@aster/i18n/stories'
import { Button, NoticeBar } from '@aster/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'
import { formArgs, FormExample, type FormArgs } from './form-examples'

function Draft() {
  const t = useMessages()
  return (
    <NoticeBar
      label={t('draft')}
      icon="Pencil"
      text={t('draft')}
      detail={t('draftDetail')}
    >
      <Button variant="ghost">{t('draftDiscard')}</Button>
      <Button variant="primary">{t('draftReview')}</Button>
    </NoticeBar>
  )
}

function Example(settings: FormArgs) {
  return (
    <FormExample settings={settings} width="details">
      <Draft />
    </FormExample>
  )
}

const meta = {
  title: 'UI/NoticeBar',
  component: Example,
  args: formArgs,
} satisfies Meta<typeof Example>
export default meta

export const Default: StoryObj<typeof meta> = {
  play: async ({ canvas, args }) => {
    const zh = args.locale === 'zh-CN'
    const region = canvas.getByRole('region', {
      name: zh ? '有未发布的修改' : 'Unpublished changes',
    })
    await expect(region).toHaveTextContent(
      zh ? '发布之前只有管理员能看到' : 'Only administrators see them',
    )
    await expect(canvas.getAllByRole('button')).toHaveLength(2)
  },
}
