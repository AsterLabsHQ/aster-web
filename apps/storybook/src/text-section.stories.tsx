import { TextEditor } from '@aster/editor'
import { useMessages } from '@aster/i18n/stories'
import { ItemBody, Scope, TextSection } from '@aster/ui'
import { useComposerLabels } from '@aster/work-items'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { formArgs, type FormArgs } from './form-examples'
import { MarkdownBody } from './markdown-body'
import { StoryLocale } from './story-locale'

function Description({
  title,
  text: initial,
}: {
  readonly title: string
  readonly text: string
}) {
  const t = useMessages()
  const labels = useComposerLabels(true)
  const [text, setText] = useState(initial)
  const [draft, setDraft] = useState<{ text: string; focusRequest: object }>()
  return (
    <TextSection
      title={title}
      emptyText={t('formEmpty')}
      edit={{
        label: t('formEdit', { field: title }),
        onEdit: () => {
          setDraft({ text, focusRequest: {} })
        },
      }}
      editor={
        draft === undefined ? undefined : (
          <TextEditor
            text={draft.text}
            focusRequest={draft.focusRequest}
            maxBytes={2000}
            required={false}
            people={[]}
            labels={{
              ...labels,
              text: title,
              placeholder: t('textPlaceholder'),
            }}
            onTextChange={(next) => {
              setDraft({ ...draft, text: next })
            }}
            actions={{
              saved: text,
              onSave: (next) => {
                setText(next)
                setDraft(undefined)
              },
              onCancel: () => {
                setDraft(undefined)
              },
            }}
          />
        )
      }
    >
      {text === '' ? undefined : <MarkdownBody text={text} title={3} />}
    </TextSection>
  )
}

function RestDemo() {
  const t = useMessages()
  return (
    <ItemBody>
      <Description title={t('textDescription')} text={t('textExample')} />
      <Description title={t('textNotes')} text="" />
    </ItemBody>
  )
}

function StatesDemo() {
  const t = useMessages()
  const actions = [
    t('recordCommentDiscard'),
    t('activityEdit'),
    t('drawerRetry'),
  ]
  return (
    <ItemBody>
      <TextSection title={t('textNotes')} emptyText={t('formEmpty')} />
      <TextSection
        title={t('textDescription')}
        emptyText={t('formEmpty')}
        delivery={{ state: 'sending', text: t('gridSaving') }}
      >
        <MarkdownBody text={t('composerSelected')} />
      </TextSection>
      <TextSection
        title={t('textDescription')}
        emptyText={t('formEmpty')}
        delivery={{
          state: 'failed',
          text: t('textRefused'),
          actions: actions.map((label) => ({
            label,
            onSelect: () => {
              return
            },
          })),
        }}
      >
        <MarkdownBody text={t('composerSelected')} />
      </TextSection>
    </ItemBody>
  )
}

const meta = {
  title: 'UI/Text section',
  parameters: { layout: 'fullscreen' },
  args: formArgs,
  decorators: [
    (Story, { args }) => (
      <StoryLocale key={args.locale} locale={args.locale}>
        <Scope theme={args.theme} density={args.density}>
          <Story />
        </Scope>
      </StoryLocale>
    ),
  ],
} satisfies Meta<FormArgs>

export default meta
type Story = StoryObj<typeof meta>

export const Rest: Story = { render: () => <RestDemo /> }
export const States: Story = { render: () => <StatesDemo /> }
