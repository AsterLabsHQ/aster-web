import { useMessages } from '@aster/i18n/project-settings'
import {
  FormDialog,
  Input,
  SearchSelect,
  Textarea,
  type Choice,
  type FormDialogProps,
} from '@aster/ui'
import { useState } from 'react'
import type { Definition, Field, FieldKindName, Refusal } from '../api'
import { refusalText } from '../refusal-text'
import type { SettingsActions } from '../use-settings'
import { putField } from './edit'
import {
  fieldOf,
  longestHelp,
  longestName,
  problemsOf,
  valuesOf,
  type FieldValues,
} from './form'
import { kindOf, newKinds } from './kinds'
import { OptionsEditor } from './options'

// Makes a new field, or changes the one that it gets.
export function FieldDialog({
  definition,
  field,
  published,
  newId,
  save,
  open,
  returnFocus,
  onClose,
  onClosed,
}: {
  readonly definition: Definition
  readonly field?: Field | undefined
  // Items may hold values already, so its kind stays.
  readonly published: boolean
  readonly newId: () => string
  readonly save: SettingsActions['save']
  readonly onClose: () => void
} & Pick<FormDialogProps, 'open' | 'onClosed' | 'returnFocus'>) {
  const t = useMessages()
  const [values, setValues] = useState(() => valuesOf(definition, field, newId))
  const [tried, setTried] = useState(false)
  const [focus, setFocus] = useState<object>()
  const [pending, setPending] = useState(false)
  const [refusal, setRefusal] = useState<Refusal>()
  const problems = tried ? problemsOf(values) : new Set()
  const busy = pending
  const fixed =
    published ||
    (field !== undefined && !newKinds.some((kind) => kind === field.kind))
  function change(patch: Partial<FieldValues>) {
    setValues({ ...values, ...patch })
    setRefusal(undefined)
  }
  const kindChoice = (kind: FieldKindName): Choice => ({
    kind: 'option',
    id: kind,
    label: t(kindOf(kind).name),
    icon: kindOf(kind).icon,
  })
  const typeChoices = definition.types
    // Nobody can make items of the others any more.
    .filter(
      ({ id, disabled }) => disabled !== true || values.typeIds.includes(id),
    )
    .map(({ id, name }): Choice => ({ kind: 'option', id, label: name }))
  const labels = {
    search: t('gridFilterOptions'),
    empty: t('gridNoMatches'),
    searching: t('gridSearching'),
    failed: t('gridSearchFailed'),
    clear: t('gridClearSelection'),
    overflowText: (count: number) => t('gridMore', { count }),
    overflowLabel: (count: number) => t('gridMoreLabel', { count }),
  }
  async function send() {
    setPending(true)
    setRefusal(undefined)
    const next = fieldOf(values, field, newId)
    const result = await save((now) =>
      putField(now, next, new Set(values.typeIds)),
    )
    setPending(false)
    if (typeof result === 'string') setRefusal(result)
    else onClose()
  }
  return (
    <FormDialog
      open={open}
      onOpenChange={onClose}
      onClosed={onClosed}
      returnFocus={returnFocus}
      title={field ? t('fieldEdit', { name: field.name }) : t('fieldNew')}
      description={t('fieldDraftHint')}
      submitLabel={t('composerSave')}
      cancelLabel={t('stepCancel')}
      pending={pending ? t('memberSaving') : undefined}
      error={refusal && refusalText(t, refusal)}
      onSubmit={() => {
        setTried(true)
        const found = problemsOf(values)
        if (found.has('name')) setFocus({})
        if (found.size === 0) void send()
      }}
    >
      <Input
        label={t('fieldName')}
        value={values.name}
        onChange={(name) => {
          change({ name })
        }}
        error={
          problems.has('name')
            ? values.name.trim() === ''
              ? t('fieldNameMissing')
              : t('textMost', { most: longestName })
            : undefined
        }
        focusRequest={focus}
      />
      <SearchSelect
        label={t('fieldKind')}
        placeholder={t('fieldKind')}
        items={(fixed ? [values.kind] : newKinds).map(kindChoice)}
        value={kindChoice(values.kind)}
        disabled={busy || fixed}
        labels={labels}
        onValueChange={(choice) => {
          const kind = newKinds.find((one) => one === choice?.id)
          if (kind) change({ kind })
        }}
      />
      {kindOf(values.kind).options === true && (
        <OptionsEditor
          options={values.options}
          disabled={busy}
          newId={newId}
          error={
            problems.has('options')
              ? t('optionsMissing')
              : problems.has('optionLong')
                ? t('textMost', { most: longestName })
                : undefined
          }
          onChange={(options) => {
            change({ options })
          }}
        />
      )}
      <SearchSelect
        multiple
        allowClear
        label={t('fieldTypes')}
        placeholder={t('fieldTypesNone')}
        items={typeChoices}
        value={typeChoices.filter(({ id }) => values.typeIds.includes(id))}
        disabled={busy}
        labels={labels}
        onValueChange={(choices) => {
          change({ typeIds: choices.map(({ id }) => id) })
        }}
      />
      <Textarea
        label={t('fieldHelp')}
        value={values.helpText}
        disabled={busy}
        onValueChange={(helpText) => {
          change({ helpText })
        }}
        error={
          problems.has('help')
            ? t('textMost', { most: longestHelp })
            : undefined
        }
      />
    </FormDialog>
  )
}
