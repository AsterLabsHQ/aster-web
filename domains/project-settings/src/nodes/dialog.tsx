import { useMessages } from '@aster/i18n/project-settings'
import { Description, Select, Switch } from '@aster/ui'
import { useState } from 'react'
import type { Definition, Edit, FlowNode, NodeFlow } from '../api'
import { PartChoice } from '../part-choice'
import { PartDialog } from '../part-dialog'
import type { PartDialogProps } from '../part-list'
import { fittingRoles } from '../roles/fitting'
import type { SectionProps } from '../section-props'
import { typesWith } from '../workflows/edit'
import {
  canBeMilestone,
  hasConclusion,
  isOwned,
  nodeOf,
  placesOf,
  problemOf,
  valuesOf,
  withFlow,
} from './form'
import { insertAfter, insertBeside, putNode } from './graph'
import { finishes, finishOf, ownersOf, ownersTexts } from './texts'
import { decidersOf } from './ways'
import { WaysEditor } from './ways-editor'

export type Place = {
  readonly side: 'after' | 'beside'
  readonly node: FlowNode
}

// Makes a node after or beside another, or changes the one that it gets.
export function NodeDialog({
  dialog,
  place,
  workflowId,
  flow,
  definition,
  newId,
  save,
  onAdd,
}: {
  readonly dialog: PartDialogProps<FlowNode>
  // Of a new node.
  readonly place: Place | undefined
  readonly workflowId: string
  readonly flow: NodeFlow
  readonly definition: Definition
  readonly newId: () => string
  readonly onAdd: (id: string) => void
} & Pick<SectionProps, 'save'>) {
  const t = useMessages()
  const { item: node } = dialog
  const [values, setValues] = useState(() => valuesOf(flow, node))
  const fields = decidersOf(definition, workflowId)
  const problem = problemOf(flow, node, values, fields)
  const { owners, roleIds, beforeIds, ways } = values
  const roles = fittingRoles(
    definition,
    typesWith(definition, workflowId),
    roleIds,
  )
  const places =
    node && node.id !== flow.startNodeId
      ? placesOf(flow, node.id, beforeIds)
      : undefined
  const nameOf = (id: string) =>
    flow.nodes.find((one) => one.id === id)?.name ?? id
  function wayProblem() {
    if (problem?.kind === 'stuck') return t('flowStuck', { name: problem.name })
    return problem?.kind === 'lost'
      ? t('flowLost', { name: nameOf(problem.nodeId) })
      : undefined
  }
  function commit(): Edit {
    const next = nodeOf(values, node, newId)
    if (!node) onAdd(next.id)
    return (now) =>
      withFlow(now, workflowId, (flow) => {
        if (!place) return putNode(flow, next, beforeIds, ways)
        const insert = place.side === 'after' ? insertAfter : insertBeside
        return insert(flow, place.node.id, next)
      })
  }
  return (
    <PartDialog
      dialog={dialog}
      addTitle={
        place
          ? t(place.side === 'after' ? 'flowNewAfter' : 'flowNewBeside', {
              name: place.node.name,
            })
          : ''
      }
      values={values}
      onChange={setValues}
      invalid={problem !== undefined}
      problem={wayProblem()}
      commit={commit}
      save={save}
    >
      {({ tried, pending }) => (
        <>
          {isOwned(node) ? (
            <>
              <Select
                label={t('flowOwners')}
                disabled={pending}
                options={ownersTexts(t)}
                value={owners}
                onValueChange={(next) => {
                  setValues({ ...values, owners: ownersOf(next) ?? owners })
                }}
              />
              {owners !== 'people' && (
                <PartChoice
                  label={t('roles')}
                  placeholder={
                    roles.length === 0 ? t('flowRolesNone') : t('flowRolesPick')
                  }
                  parts={roles}
                  value={roleIds}
                  disabled={pending}
                  error={
                    tried && problem?.kind === 'roles'
                      ? t('flowRolesMissing')
                      : undefined
                  }
                  onChange={(next) => {
                    setValues({ ...values, roleIds: next })
                  }}
                />
              )}
              <Select
                label={t('flowFinish')}
                // The review of the node counts on it.
                disabled={pending || hasConclusion(node)}
                options={finishes(t)}
                value={finishOf(values.all)}
                onValueChange={(next) => {
                  setValues({ ...values, all: next === finishOf(true) })
                }}
              />
              {canBeMilestone(node) && (
                <Switch
                  label={t('flowMilestone')}
                  description={t('flowMilestoneDetail')}
                  checked={values.milestone}
                  disabled={pending}
                  onCheckedChange={(milestone) => {
                    setValues({ ...values, milestone })
                  }}
                />
              )}
            </>
          ) : (
            <Description>
              {t(
                node?.resourceId === undefined ? 'flowAutomatic' : 'flowShared',
              )}
            </Description>
          )}
          {node && places && (
            <>
              <PartChoice
                label={t('flowBefore')}
                placeholder={t('flowPick')}
                parts={places.before}
                value={beforeIds}
                disabled={pending}
                error={
                  !tried
                    ? undefined
                    : problem?.kind === 'before'
                      ? t('flowBeforeMissing')
                      : undefined
                }
                onChange={(next) => {
                  const { back } = placesOf(flow, node.id, next)
                  setValues({
                    ...values,
                    beforeIds: next,
                    backIds: values.backIds.filter((id) =>
                      back.some((one) => one.id === id),
                    ),
                  })
                }}
              />
              <PartChoice
                label={t('flowBack')}
                placeholder={t('flowBackNone')}
                parts={places.back}
                value={values.backIds}
                disabled={pending}
                onChange={(backIds) => {
                  setValues({ ...values, backIds })
                }}
              />
            </>
          )}
          {ways.length > 1 && (
            <WaysEditor
              ways={ways}
              nameOf={nameOf}
              fields={fields}
              disabled={pending}
              onChange={(next) => {
                setValues({ ...values, ways: next })
              }}
            />
          )}
        </>
      )}
    </PartDialog>
  )
}
