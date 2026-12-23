import { TextEditor } from '@aster/editor'
import { useMessages } from '@aster/i18n'
import { MarkdownText } from '@aster/markdown'
import { TextSection } from '@aster/ui'
import type { useCorrections } from './comments'
import { useComposerLabels } from './composer-labels'
import { isFormatted, maxTextBytes } from './field-kinds'
import type { WorkItemDetail, WorkItemField, WorkItemSchema } from './types'
import { textOf } from './values'

type TextsProps = {
  readonly item: Pick<WorkItemDetail['item'], 'values'>
  readonly schema: WorkItemSchema
  readonly mentions: WorkItemDetail['mentions']
  // What this person writes, by the id of the field.
  readonly corrections: ReturnType<typeof useCorrections>
}

function FormattedText({
  field: { id, name, readOnly, required },
  item,
  mentions,
  corrections,
}: Omit<TextsProps, 'schema'> & { readonly field: WorkItemField }) {
  const t = useMessages()
  const labels = useComposerLabels(true)
  const saved = textOf(item, id)
  const text = corrections.sentOf(id) ?? saved
  const draft = corrections.draftOf(id)
  function mention(memberId: string) {
    const person = mentions.find((one) => one.id === memberId)
    return person && { name: person.name, agent: person.kind === 'agent' }
  }
  return (
    <TextSection
      title={name}
      emptyText={t('formEmpty')}
      edit={
        readOnly === true
          ? undefined
          : {
              label: t('formEdit', { field: name }),
              onEdit: () => {
                corrections.open(id, text)
              },
            }
      }
      delivery={corrections.deliveryOf(id)}
      editor={
        draft === undefined ? undefined : (
          <TextEditor
            text={draft}
            maxBytes={maxTextBytes}
            required={required === true}
            people={mentions}
            labels={{
              ...labels,
              text: name,
              placeholder: t('textPlaceholder'),
            }}
            onTextChange={(next) => {
              corrections.write(id, next)
            }}
            actions={{
              saved,
              onSave: (next) => {
                void corrections.send(id, { text: next, mentions: [] })
              },
              onCancel: () => {
                corrections.end(id)
              },
            }}
          />
        )
      }
    >
      {text === '' ? undefined : (
        <MarkdownText
          text={text}
          mention={mention}
          labels={labels.markdown}
          title={3}
        />
      )}
    </TextSection>
  )
}

// Each longer text of an item has a section of its own.
export function WorkItemTexts({
  item,
  schema,
  mentions,
  corrections,
}: TextsProps) {
  return schema.fields
    .filter(({ type }) => isFormatted(type))
    .map((field) => (
      <FormattedText
        key={field.id}
        field={field}
        item={item}
        mentions={mentions}
        corrections={corrections}
      />
    ))
}
