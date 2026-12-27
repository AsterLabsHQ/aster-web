import { useMessages } from '@aster/i18n/project-settings'
import { Description } from '@aster/ui'
import { useState } from 'react'
import type { Definition, ItemType } from '../api'
import { EditDialog } from '../edit-dialog'
import { editOf } from '../edit-of'
import { fittingRoles } from '../roles/fitting'
import type { SectionProps } from '../section-props'
import type { TypeDialog } from '../type-list'
import { GroupStatus, useGroupDirectory } from '../who-choice'
import {
  changedRules,
  emptyRules,
  putActions,
  valuesOf,
  withChoice,
  type ActionChoice,
} from './form'
import { RuleEditor } from './rule-editor'

// Who may do what with the items of a type.
export function ActionsDialog({
  api,
  projectId,
  type,
  dialog,
  definition,
  save,
}: {
  readonly type: ItemType
  readonly dialog: TypeDialog
  readonly definition: Definition
} & Pick<SectionProps, 'api' | 'projectId' | 'save'>) {
  const t = useMessages()
  const directory = useGroupDirectory(api, projectId)
  const [start] = useState(() => valuesOf(type))
  const [values, setValues] = useState(start)
  const roles = fittingRoles(definition, [type], [])
  const empty = emptyRules(values)
  const commit = () =>
    editOf(
      type,
      (now: Definition) => now.types,
      (now) => putActions(now, type.id, changedRules(values, start)),
    )
  function changeChoice(next: ActionChoice) {
    setValues(withChoice(values, next))
  }
  return (
    <EditDialog
      dialog={dialog}
      title={t('actionsEdit', { type: type.name })}
      values={values}
      invalid={empty.length > 0}
      blocked={directory.state !== 'ready'}
      commit={commit}
      save={save}
    >
      {({ tried, pending }) => (
        <>
          <Description>{t('actionsNote')}</Description>
          <GroupStatus directory={directory} />
          {values.rules.map((choice) => (
            <RuleEditor
              key={choice.action}
              choice={choice}
              directory={directory}
              roles={roles}
              error={
                tried && empty.includes(choice.action)
                  ? t('actionNobody')
                  : undefined
              }
              disabled={pending}
              onChange={changeChoice}
            />
          ))}
        </>
      )}
    </EditDialog>
  )
}
