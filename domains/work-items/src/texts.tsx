import { TextEditor } from '@aster/editor'
import { useMessages } from '@aster/i18n/work-items'
import { MarkdownText } from '@aster/markdown'
import { TextSection } from '@aster/ui'
import { useState } from 'react'
import { useCorrections } from './comments'
import { useComposerLabels } from './composer-labels'
import { kindOf } from './fields'
import { FilesField } from './files/field'
import type { WorkItemDetail, WorkItemField, WorkItemSchema } from './types'
import type { Saves } from './use-saves'
import { maxTextBytes, textOf, textValue } from './values'

type Item = Pick<WorkItemDetail['item'], 'id' | 'values'>

type TextsProps = {
  readonly item: Item
  readonly fields: readonly WorkItemField[]
  readonly mentions: WorkItemDetail['mentions']
  // What this person writes, by the id of the field.
  readonly corrections: ReturnType<typeof useItemTexts>
}

// What this person writes in the longer texts of an item. It takes a while, so somebody
// else can change the same text meanwhile. Nobody replaces that without knowing.
export function useItemTexts(
  item: Item,
  { fields }: WorkItemSchema,
  saves: Saves,
) {
  const t = useMessages()
  // The text that this person has seen, by the id of the field.
  const [seen, setSeen] = useState<ReadonlyMap<string, string>>(new Map())
  function see(field: string) {
    setSeen((current) => new Map(current).set(field, textOf(item, field)))
  }
  const corrections = useCorrections((id, { text }) => {
    const now = textOf(item, id)
    if (now !== seen.get(id) && now !== text) {
      see(id)
      const name = fields.find((field) => field.id === id)?.name ?? ''
      return Promise.resolve(t('textOvertaken', { field: name }))
    }
    return saves.ask(
      [{ id: item.id, field: id }],
      [{ id: item.id, patch: { values: new Map([[id, textValue(text)]]) } }],
    )
  }, t('gridSaving'))
  return {
    ...corrections,
    // A refused text is what the editor opens again.
    edit: (id: string) => {
      const refused = corrections.sentOf(id)
      if (refused === undefined) see(id)
      corrections.open(id, refused ?? textOf(item, id))
    },
  }
}

function FormattedText({
  field: { id, name, readOnly, required },
  item,
  mentions,
  corrections,
}: Omit<TextsProps, 'fields'> & { readonly field: WorkItemField }) {
  const t = useMessages()
  const labels = useComposerLabels(true)
  const saved = textOf(item, id)
  const text = readOnly === true ? saved : (corrections.sentOf(id) ?? saved)
  const draft = readOnly === true ? undefined : corrections.draftOf(id)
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
                corrections.edit(id)
              },
            }
      }
      delivery={readOnly === true ? undefined : corrections.deliveryOf(id)}
      editor={
        draft === undefined ? undefined : (
          <TextEditor
            text={draft.text}
            focusRequest={draft.focusRequest}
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

// Each longer text of an item has a section of its own, and so have files.
export function WorkItemSections({
  item,
  fields,
  mentions,
  corrections,
  saves,
}: TextsProps & { readonly saves: Saves }) {
  return fields.flatMap((field) => {
    switch (kindOf(field.type).place) {
      case 'section':
        return (
          <FormattedText
            key={field.id}
            field={field}
            item={item}
            mentions={mentions}
            corrections={corrections}
          />
        )
      case 'files':
        return (
          <FilesField key={field.id} field={field} item={item} saves={saves} />
        )
      case 'short':
      case 'row':
      case 'lines':
        return []
    }
  })
}
