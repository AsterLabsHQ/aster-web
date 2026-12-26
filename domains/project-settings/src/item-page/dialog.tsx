import { useMessages } from '@aster/i18n/project-settings'
import { Switch } from '@aster/ui'
import { useState } from 'react'
import type { Definition, ItemType } from '../api'
import { editOf } from '../edit-of'
import { EditDialog } from '../edit-dialog'
import { fieldsOf } from '../bindings'
import { itemPageSlot, putForm } from '../forms/edit'
import { askedProblemText } from '../forms/words'
import { longestName } from '../limits'
import type { SectionProps } from '../section-props'
import type { TypeDialog } from '../type-list'
import {
  formOf,
  mostGroups,
  mostTabs,
  problemOf,
  valuesOf,
  type PageProblem,
} from './form'
import { PageLines } from './lines'

// What the page of an item of a type shows, and where.
export function ItemPageDialog({
  type,
  dialog,
  definition,
  newId,
  save,
}: {
  readonly type: ItemType
  readonly dialog: TypeDialog
  readonly definition: Definition
  readonly newId: () => string
} & Pick<SectionProps, 'save'>) {
  const t = useMessages()
  const [values, setValues] = useState(() => valuesOf(definition, type))
  const { own, lines } = values
  const fields = fieldsOf(definition, type)
  const problem = problemOf(definition, type, values)
  function nameOf(line: PageProblem['line']) {
    return line.kind === 'field'
      ? (fields.find(({ id }) => id === line.asked.id)?.name ?? line.id)
      : line.name.trim()
  }
  function errorOf({ kind, line }: PageProblem) {
    switch (kind) {
      case 'unnamed':
        return t('fieldNameMissing')
      case 'long':
        return t('textMost', { most: longestName })
      case 'loose':
        return t('pageLoose', { name: nameOf(line) })
      case 'empty':
        return line.kind === 'tab'
          ? t('pageEmptyTab', { name: nameOf(line) })
          : t('pageEmpty', { name: nameOf(line) })
      case 'excess':
        return line.kind === 'tab'
          ? t('pageMostTabs', { most: mostTabs })
          : t('pageMostGroups', { most: mostGroups })
      case 'need':
      case 'rule':
      case 'circle':
        return askedProblemText(t, kind, nameOf(line))
    }
  }
  const commit = () =>
    editOf(
      type,
      (now: Definition) => now.types,
      (now, before) =>
        before &&
        putForm(
          now,
          before.id,
          itemPageSlot,
          formOf(values, now, before, t('pageFirstTab'), newId),
        ),
    )
  return (
    <EditDialog
      dialog={dialog}
      title={t('itemPageEdit', { type: type.name })}
      values={values}
      problem={problem && errorOf(problem)}
      commit={commit}
      save={save}
    >
      {({ pending }) => (
        <>
          <Switch
            label={t('itemPageOwn')}
            description={own ? t('itemPageHint') : t('itemPageOwnDetail')}
            checked={own}
            disabled={pending}
            onCheckedChange={(next) => {
              setValues({ ...values, own: next })
            }}
          />
          {own && (
            <PageLines
              type={type}
              fields={fields}
              lines={lines}
              disabled={pending}
              newId={newId}
              onChange={(next) => {
                setValues({ ...values, lines: next })
              }}
            />
          )}
        </>
      )}
    </EditDialog>
  )
}
