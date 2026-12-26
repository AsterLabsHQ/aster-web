import { useState } from 'react'
import { useMessages } from '@aster/i18n/stories'
import { Button, Inline, NoticeBar } from '@aster/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'
import { formArgs, FormExample, type FormArgs } from './form-examples'

function Draft() {
  const t = useMessages()
  const [failed, setFailed] = useState(false)
  return (
    <NoticeBar
      label={t('draft')}
      icon="Pencil"
      text={t('draft')}
      detail={
        failed ? (
          <Inline className="items-center gap-2">
            <span>{t('definitionFailed')}</span>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setFailed(false)
              }}
            >
              {t('drawerRetry')}
            </Button>
          </Inline>
        ) : (
          t('draftDetail')
        )
      }
    >
      <Button variant="ghost">{t('draftDiscard')}</Button>
      <Button
        variant="primary"
        onClick={() => {
          setFailed(true)
        }}
      >
        {t('draftReview')}
      </Button>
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
  play: async ({ canvas, args, userEvent }) => {
    const zh = args.locale === 'zh-CN'
    const region = canvas.getByRole('region', {
      name: zh ? '有未发布的修改' : 'Unpublished changes',
    })
    await expect(region).toHaveTextContent(
      zh ? '发布之前只有管理员能看到' : 'Only administrators see them',
    )
    await expect(canvas.getAllByRole('button')).toHaveLength(2)
    await userEvent.click(
      canvas.getByRole('button', {
        name: zh ? '查看并发布' : 'Review and publish',
      }),
    )
    await expect(region).toHaveTextContent(
      zh ? '无法连接服务器，请重试。' : 'Couldn’t reach the server. Try again.',
    )
    await userEvent.click(
      canvas.getByRole('button', { name: zh ? '重试' : 'Try again' }),
    )
    await expect(region).toHaveTextContent(
      zh ? '发布之前只有管理员能看到' : 'Only administrators see them',
    )
  },
}
