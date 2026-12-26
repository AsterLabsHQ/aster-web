import { useMessages } from '@aster/i18n/work-items'
import { FileField } from '@aster/ui'
import { useEffect, useEffectEvent } from 'react'
import type { FieldControlProps } from '../fields/kind'
import { mostFiles } from '../files/limits'
import { useFilesScope } from '../files/scope'
import { useSavedFiles } from '../files/use-saved'
import { formPlace, readyFiles, useCollected } from '../files/use-desk'
import { filesValue, idsIn, sameValue } from '../values'

// The files of one field in a form. They go out at once, and the form waits for them.
export default function FilesControl({
  context: { field, label, error, focusRequest, value, onChange },
}: {
  context: FieldControlProps
}) {
  const t = useMessages()
  const { desk } = useFilesScope()
  const place = formPlace(field.id)
  // What the item had before.
  const ids = idsIn(value)
  const saved = useSavedFiles(ids)
  const collected = useCollected(desk, place, {
    most: mostFiles.field,
    taken: ids.length,
  })
  function report(kept: readonly string[]) {
    const all = desk.of(place)
    const added = readyFiles(all).map(({ id }) => id)
    const next =
      all.length === 0
        ? filesValue(kept)
        : {
            kind: 'files' as const,
            ids: kept,
            added,
            ...(added.length < all.length && { unsent: true as const }),
          }
    if (!sameValue(next, value)) onChange(next)
  }
  function leaveOut(id: string) {
    report(ids.filter((one) => one !== id))
  }
  const follow = useEffectEvent(() => {
    report(ids)
  })
  useEffect(() => {
    // Files go on while the dialog is closed.
    follow()
    return desk.subscribe(() => {
      follow()
    })
  }, [desk])
  return (
    <FileField
      label={label}
      error={error}
      focusRequest={focusRequest}
      emptyText={t('formEmpty')}
      files={[
        ...ids.map((id) => saved.toItem(id, leaveOut)),
        ...collected.items,
      ]}
      adding={{
        label: t('fileAttach'),
        drop: t('fileDrop'),
        onAdd: collected.add,
      }}
    />
  )
}
