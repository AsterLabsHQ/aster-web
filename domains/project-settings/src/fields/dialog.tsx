import { useMessages } from '@aster/i18n/project-settings'
import { SearchSelect, Textarea } from '@aster/ui'
import { useState } from 'react'
import type { Definition, Field, FieldKindName } from '../api'
import { usersOf } from '../bindings'
import { choiceOf, useSelectLabels } from '../choices'
import { CurrentColors } from '../color-picker'
import { editOf } from '../edit-of'
import { savedGroups as savedIds } from '../groups'
import { longestName } from '../limits'
import { PartDialog } from '../part-dialog'
import type { PartDialogProps } from '../part-list'
import type { SectionProps } from '../section-props'
import { TypeChoice } from '../type-choice'
import { ChildLooks } from './child-looks'
import { putField } from './edit'
import { fieldOf, longestHelp, problemsOf, sameFields, valuesOf } from './form'
import { FormatEditor } from './format-editor'
import { hasNumberFormat, kindOf, newKinds } from './kinds'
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
  const [initial, setInitial] = useState(field ? values.typeIds : [])
  const latest = (now: Definition) =>
    field ? usersOf(now, field.id).map(({ id }) => id) : []
  const bindings = (now: Definition) =>
    savedIds({ initial, ids: values.typeIds }, latest(now))
  const problems = problemsOf(values)
  // Items may hold values already, so the kind stays.
  const fixed =
    published ||
    (field !== undefined && !newKinds.some((kind) => kind === field.kind))
  const kindChoice = (kind: FieldKindName) =>
    choiceOf(kind, t(kindOf(kind).name), kindOf(kind).icon)
  function optionsError() {
    if (problems.has('options')) return t('optionsMissing')
    if (problems.has('optionName')) return t('optionNeedsName')
    return problems.has('optionLong')
      ? t('textMost', { most: longestName })
      : undefined
  }
  const commit = () =>
    editOf(
      field,
      (now: Definition) => now.fields,
      (now, before) =>
        sameFields(values.opened, before)
          ? putField(now, fieldOf(values, before, newId), bindings(now))
          : undefined,
    )
  return (
    <PartDialog
      dialog={dialog}
      addTitle={t('fieldNew')}
      values={values}
      onChange={setValues}
      invalid={problems.size > 0}
      problem={
        sameFields(values.opened, field) ? undefined : t('colorListChanged')
      }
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
          <CurrentColors
            opened={values.opened?.options}
            current={field?.options}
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
          {hasNumberFormat(values.kind, values.opened?.formula) && (
            <FormatEditor
              opened={values.opened?.numberFormat}
              current={field?.numberFormat}
              value={values.numberFormat}
              disabled={pending}
              tried={tried}
              onChange={(numberFormat) => {
                setValues({ ...values, numberFormat })
              }}
            />
          )}
          {values.children.map((child) => (
            <ChildLooks
              key={child.id}
              child={child}
              opened={values.opened?.children?.find(
                ({ id }) => id === child.id,
              )}
              current={field?.children?.find(({ id }) => id === child.id)}
              disabled={pending}
              tried={tried}
              onChange={(changed) => {
                setValues({
                  ...values,
                  children: values.children.map((one) =>
                    one.id === changed.id ? changed : one,
                  ),
                })
              }}
            />
          ))}
          <TypeChoice
            types={definition.types}
            value={bindings(definition)}
            disabled={pending}
            onChange={(typeIds) => {
              setInitial(latest(definition))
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
