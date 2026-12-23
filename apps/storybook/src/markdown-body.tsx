import { useMessages } from '@aster/i18n/stories'
import { MarkdownText } from '@aster/markdown'
import { people } from './people'

export function MarkdownBody({ text, title }: { text: string; title?: 3 }) {
  const t = useMessages()
  return (
    <MarkdownText
      text={text}
      title={title}
      mention={(memberId) => {
        const person = people.find(({ id }) => id === memberId)
        return (
          person && { name: t(person.name), agent: person.kind === 'agent' }
        )
      }}
      labels={{
        done: t('markdownDone'),
        open: t('markdownOpen'),
        code: t('markdownCode'),
        table: t('markdownTable'),
      }}
    />
  )
}
