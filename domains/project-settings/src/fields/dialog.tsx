import { useMessages } from '@aster/i18n/project-settings'
import { SearchSelect, Textarea } from '@aster/ui'
import { useState } from 'react'
import type { Definition, Field, FieldKindName } from '../api'
import { choiceOf, useSelectLabels } from '../choices'
import { editOf } from '../edit-of'
import { longestName } from '../limits'
import { PartDialog } from '../part-dialog'
import type { PartDialogProps } from '../part-list'
import type { SectionProps } from '../section-props'
import { TypeChoice } from '../type-choice'
import { putField } from './edit'
import { fieldOf, longestHelp, problemsOf, valuesOf } from './form'
import { kindOf, newKinds } from './kinds'
import { OptionsEditor } from './options'

// Makes a new field, or changes the one that it gets.
export function FieldDialog({
  dialog,
  definition,
  newId,
  save,
}: {
  readonly dialog: PartDialogProps<Field>
  readonly definition: Definition
  readonly newId: () => string
} & Pick<SectionProps, 'save'>) {
  const t = useMessages()
  const labels = useSelectLabels()
  const { item: field, published } = dialog
  const [values, setValues] = useState(() => valuesOf(definition, field, newId))
  const problems = problemsOf(values)
  // Items may hold values already, so the kind stays.
  const fixed =
    published ||
    (field !== undefined && !newKinds.some((kind) => kind === field.kind))
  const kindChoice = (kind: FieldKindName) =>
    choiceOf(kind, t(kindOf(kind).name), kindOf(kind).icon)
  function optionsError() {
    if (problems.has('options')) return t('optionsMissing')
    return problems.has('optionLong')
      ? t('textMost', { most: longestName })
      : undefined
  }
  const commit = () =>
    editOf(
      field,
      (now: Definition) => now.fields,
      (now, before) =>
        putField(now, fieldOf(values, before, newId), values.typeIds),
    )
  return (
    <PartDialog
      dialog={dialog}
      addTitle={t('fieldNew')}
      values={values}
      onChange={setValues}
      invalid={problems.size > 0}
      commit={commit}
      save={save}
    >
      {({ tried, pending }) => (
        <>
          <SearchSelect
            label={t('fieldKind')}
            placeholder={t('fieldKind')}
            items={(fixed ? [values.kind] : newKinds).map(kindChoice)}
            value={kindChoice(values.kind)}
            disabled={pending || fixed}
            labels={labels}
            onValueChange={(choice) => {
              const kind = newKinds.find((one) => one === choice?.id)
              if (kind) setValues({ ...values, kind })
            }}
          />
          {kindOf(values.kind).options === true && (
            <OptionsEditor
              options={values.options}
              disabled={pending}
              newId={newId}
              error={tried ? optionsError() : undefined}
              onChange={(options) => {
                setValues({ ...values, options })
              }}
            />
          )}
          <TypeChoice
            types={definition.types}
            value={values.typeIds}
            disabled={pending}
            onChange={(typeIds) => {
              setValues({ ...values, typeIds })
            }}
          />
          <Textarea
            label={t('fieldHelp')}
            value={values.helpText}
            disabled={pending}
            onValueChange={(helpText) => {
              setValues({ ...values, helpText })
            }}
            error={
              tried && problems.has('help')
                ? t('textMost', { most: longestHelp })
                : undefined
            }
          />
        </>
      )}
    </PartDialog>
  )
}
