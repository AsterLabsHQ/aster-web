import { useMessages } from '@aster/i18n/project-settings'
import { Button, Description } from '@aster/ui'
import { useState } from 'react'
import type { Definition, ItemType } from '../api'
import { EditDialog, type EditForm } from '../edit-dialog'
import type { SectionProps } from '../section-props'
import type { TypeDialog } from '../type-list'
import { changeDefault, editDefaults, linesOf, type Changes } from './edit'
import type { DefaultInput } from './values'

type Line = ReturnType<typeof linesOf>[number]

function DefaultLine({
  line: {
    field,
    editor: { Editor, clearOnly },
    input,
    present,
    edited,
    problem,
  },
  form: { pending, tried },
  focusRequest,
  onChange,
  onClear,
}: {
  readonly line: Line
  readonly form: EditForm
  readonly focusRequest: object | undefined
  readonly onChange: (value: DefaultInput | undefined) => void
  readonly onClear: () => void
}) {
  const t = useMessages()
  const showClear =
    present && (clearOnly === true || (!edited && problem !== undefined))
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <Editor
        field={field}
        input={input}
        disabled={pending}
        error={
          problem !== undefined && (!edited || tried) ? t(problem) : undefined
        }
        focusRequest={focusRequest}
        onChange={onChange}
      />
      {showClear && (
        <div className="flex">
          <Button
            size="sm"
            variant="ghost"
            disabled={pending}
            focusRequest={clearOnly === true ? focusRequest : undefined}
            onClick={onClear}
          >
            {t('defaultClear')}
          </Button>
        </div>
      )}
    </div>
  )
}

export function DefaultsDialog({
  definition,
  type,
  dialog,
  save,
}: {
  readonly definition: Definition
  readonly type: ItemType
  readonly dialog: TypeDialog
} & Pick<SectionProps, 'save'>) {
  const t = useMessages()
  const [changes, setChanges] = useState<Changes>([])
  const [focus, setFocus] = useState<{ readonly id: string }>()
  const lines = linesOf(definition, type, changes)
  const first = lines.find((line) => line.problem !== undefined)
  function clear(line: Line) {
    setChanges(changeDefault(changes, line, undefined))
    // A compound has no editor. With no controls left, the dialog takes focus.
    const target =
      line.editor.clearOnly === true
        ? lines.find(
            (other) =>
              other !== line &&
              (other.editor.clearOnly !== true || other.present),
          )
        : line
    if (target) setFocus({ id: target.field.id })
  }
  return (
    <EditDialog
      dialog={dialog}
      title={t('defaultEdit', { type: type.name })}
      values={first ?? changes}
      problem={
        first?.problem === undefined
          ? undefined
          : t('defaultError', {
              name: first.field.name,
              problem: t(first.problem),
            })
      }
      onTry={() => {
        if (first) setFocus({ id: first.field.id })
      }}
      commit={() => editDefaults(type, changes)}
      save={save}
    >
      {(form) => (
        <>
          {lines.length === 0 && (
            <Description>{t('defaultsEmpty')}</Description>
          )}
          {lines.map((line) => (
            <DefaultLine
              key={line.field.id}
              line={line}
              form={form}
              focusRequest={focus?.id === line.field.id ? focus : undefined}
              onChange={(input) => {
                setChanges(changeDefault(changes, line, input))
              }}
              onClear={() => {
                clear(line)
              }}
            />
          ))}
        </>
      )}
    </EditDialog>
  )
}
