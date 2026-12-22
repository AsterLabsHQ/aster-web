import { useMessages } from '@aster/i18n'
import { MarkdownText } from '@aster/markdown'

const mayaId = '00000000-0000-4000-8000-000000000001'
const agentId = '00000000-0000-4000-8000-000000000002'

export function MarkdownBody({ text }: { text: string }) {
  const t = useMessages()
  const members = new Map([
    [mayaId, { name: t('gridPersonA'), agent: false }],
    [agentId, { name: t('gridAgent'), agent: true }],
  ])
  return (
    <MarkdownText
      text={text}
      mention={(memberId) => members.get(memberId)}
      labels={{
        done: t('markdownDone'),
        open: t('markdownOpen'),
        code: t('markdownCode'),
        table: t('markdownTable'),
      }}
    />
  )
}
