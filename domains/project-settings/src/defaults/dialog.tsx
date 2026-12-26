import { useMessages } from '@aster/i18n/project-settings'
import { Description, IconButton } from '@aster/ui'
import { useState } from 'react'
import type { Definition, ItemType } from '../api'
import { EditDialog, type EditForm } from '../edit-dialog'
import type { SectionProps } from '../section-props'
import type { TypeDialog } from '../type-list'
import { changeDefault, editDefaults, linesOf, type Changes } from './edit'
import type { DefaultInput } from './editors'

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
}: {
  readonly line: ReturnType<typeof linesOf>[number]
  readonly form: EditForm
  readonly focusRequest: object | undefined
  readonly onChange: (value: DefaultInput | undefined) => void
}) {
  const t = useMessages()
  return (
    <div className="flex min-w-0 items-center gap-2">
      <div className="w-full min-w-0">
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
      </div>
      <IconButton
        icon="X"
        label={t('defaultClear', { name: field.name })}
        disabled={pending || !present}
        keepsFocus
        focusRequest={clearOnly === true ? focusRequest : undefined}
        onClick={() => {
          onChange(undefined)
        }}
      />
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
            />
          ))}
        </>
      )}
    </EditDialog>
  )
}
