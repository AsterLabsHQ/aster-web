import { useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/work-items'
import { useOnScreen, useSendKey } from '@aster/platform'
import { useToast } from '@aster/ui'
import { useState } from 'react'
import { titleField } from '../create/definition'
import type { CommandDialogProps } from '../record/commands'
import { useFieldForm } from '../use-field-form'
import { textOf, textValue } from '../values'
import type { CopyRefusal } from './api'
import { copyMessage, droppedFields } from './texts'

export function useCopy({
  dialog,
  detail,
  item: { place, api, queue, onChanged },
  project,
}: CommandDialogProps) {
  const t = useMessages()
  const locale = useLocale()
  const toast = useToast()
  const shown = useOnScreen()
  const title = titleField(t('gridTitle'))
  const [source] = useState(detail.record)
  const entry = useFieldForm(
    new Map([[title.id, textValue(source.title)]]),
    () => [title],
  )
  const [includeSubtasks, setInclude] = useState(false)
  const [pending, setPending] = useState(false)
  const [refusal, setRefusal] = useState<CopyRefusal>()
  const { keyFor } = useSendKey(api.newKey)
  const allowed =
    project.canCreate(source.typeId) && source.typeId === detail.record.typeId
  const value = textOf(entry, title.id)
  async function submit() {
    if (pending || !allowed || !entry.accept()) return
    const input = { title: value.trim(), includeSubtasks }
    const key = keyFor(input)
    setPending(true)
    setRefusal(undefined)
    const result = await queue.submit(async (current) => {
      if (current.record.typeId !== source.typeId) return 'stale' as const
      return api.duplicate(place, key, input)
    })
    if (typeof result === 'string') {
      if (!shown()) return
      setPending(false)
      setRefusal(result)
      return
    }
    const { known, unknown } = droppedFields(
      result.droppedFieldIds,
      detail.fields,
    )
    if (unknown > 0) known.push(t('duplicateUnknown', { count: unknown }))
    // The copy exists, also when the person has left the page meanwhile.
    onChanged?.()
    if (shown()) dialog.onClose()
    toast.show({
      title: t('duplicateDone'),
      tone: 'success',
      ...(known.length > 0 && {
        detail: t('duplicateDropped', {
          fields: new Intl.ListFormat(locale).format(known),
        }),
      }),
      action: {
        label: t('duplicateOpen'),
        onSelect: () => {
          project.onOpenItem(result.item.id)
        },
      },
    })
  }
  return {
    title: {
      label: title.name,
      value,
      error: entry.errorOf(title),
      focusRequest: entry.focusOf(title),
      onChange: (text: string) => {
        setRefusal(undefined)
        entry.change(title.id, textValue(text))
      },
    },
    includeSubtasks,
    setIncludeSubtasks: (checked: boolean) => {
      setRefusal(undefined)
      setInclude(checked)
    },
    pending,
    blocked: !allowed,
    error: !allowed
      ? t('recordStale')
      : refusal
        ? t(copyMessage(refusal))
        : undefined,
    submit,
  }
}
