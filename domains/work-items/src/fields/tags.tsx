import { useMessages } from '@aster/i18n/work-items'
import { SearchSelect, type Choice } from '@aster/ui'
import { useState } from 'react'
import { usePickerLabels } from '../picker-labels'
import { idsIn, idsValue } from '../values'
import { toChoice, useDraft } from './choices'
import {
  common,
  type FieldControlProps,
  type FieldEditorProps,
  type FieldKind,
} from './kind'
import { typedTag } from './words'

export function toTag(word: string) {
  return { id: word, label: word, hue: 'gray' as const }
}
function toTags(words: readonly string[]) {
  return words.map((word) => toChoice(toTag(word)))
}

const notes = { full: 'tagsFull', tooLong: 'tagsTooLong' } as const

// The words of a field, and the one that a person types.
function useTags(
  value: readonly Choice[],
  onChange: (next: readonly Choice[]) => void,
) {
  const t = useMessages()
  const { labels } = usePickerLabels()
  const [query, setQuery] = useState('')
  const typed = typedTag(
    query,
    value.map(({ id }) => id),
  )
  const part = query.trim().toLocaleLowerCase()
  return {
    value,
    items: value.filter(({ label }) =>
      label.toLocaleLowerCase().includes(part),
    ),
    labels: { ...labels, search: t('tagsSearch'), empty: t('tagsHint') },
    search: {
      local:
        typed && 'word' in typed
          ? toChoice({ ...toTag(typed.word), label: t('tagsAdd', typed) })
          : undefined,
      query,
      onQueryChange: setQuery,
      phase: 'ready' as const,
      note: typed && 'problem' in typed ? t(notes[typed.problem]) : undefined,
    },
    onValueChange: (next: readonly Choice[]) => {
      if (next.length > value.length) setQuery('')
      onChange(toTags(next.map(({ id }) => id)))
    },
  }
}

function TagsEditor({ props }: { props: FieldEditorProps }) {
  const t = useMessages()
  const draft = useDraft(toTags(idsIn(props.value)), props)
  const tags = useTags(draft.value, draft.onValueChange)
  return (
    <SearchSelect
      value={tags.value}
      items={tags.items}
      labels={tags.labels}
      search={tags.search}
      onValueChange={tags.onValueChange}
      defaultOpen
      restoreFocus={false}
      multiple
      label={props.field.name}
      labelHidden
      placeholder={t('formEmpty')}
      error={draft.error}
      onOpenChange={draft.onOpenChange}
      allowClear={props.field.required !== true}
    />
  )
}

function TagsControl({
  props: { field, label, error, focusRequest, value, onChange },
}: {
  props: FieldControlProps
}) {
  const t = useMessages()
  function change(next: readonly Choice[]) {
    onChange(idsValue(next.map(({ id }) => id)))
  }
  const tags = useTags(toTags(idsIn(value)), change)
  return (
    <SearchSelect
      value={tags.value}
      items={tags.items}
      labels={tags.labels}
      search={tags.search}
      onValueChange={tags.onValueChange}
      multiple
      label={label}
      placeholder={t('formEmpty')}
      error={error}
      focusRequest={focusRequest}
      allowClear={field.required !== true}
    />
  )
}

// Free words. The ids of the value are the words.
export function tagsKind(): FieldKind {
  return {
    ...common,
    icon: 'Bookmark',
    place: 'row',
    display: (value) => {
      const words = idsIn(value)
      return words.length === 0 ? undefined : { kind: 'words', words }
    },
    // The server compares whole words, and the bar knows none of them.
    queries: () => [],
    column: { width: 220 },
    editor: (props) => <TagsEditor props={props} />,
    control: (props) => <TagsControl props={props} />,
  }
}
