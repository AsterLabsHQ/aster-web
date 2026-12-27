import { useMessages } from '@aster/i18n/project-settings'
import { Description, Input, Select, Switch } from '@aster/ui'
import { useState } from 'react'
import type { Definition, FlowNode, NodeFlow } from '../api'
import { PartChoice } from '../part-choice'
import { PartDialog } from '../part-dialog'
import type { PartDialogProps } from '../part-list'
import { fittingRoles } from '../roles/fitting'
import type { SectionProps } from '../section-props'
import { typesWith } from '../workflows/edit'
import {
  allIn,
  canBeMilestone,
  placesOf,
  problemOf,
  putValues,
  valuesOf,
  waysOn,
  type NodeTarget,
} from './form'
import { isOwned, mostEdges } from './graph'
import { reviewIn } from './review'
import { TipEditor } from './tip-editor'
import { ReviewEditor } from './review-editor'
import {
  finishes,
  finishOf,
  ownersOf,
  ownersTexts,
  ruleProblemText,
} from './texts'
import { decidersOf } from './ways'
import { WaysEditor } from './ways-editor'

// Makes a node after or beside another, or changes the one that it gets.
export function NodeDialog({
  dialog,
  target,
  workflowId,
  flow,
  definition,
  newId,
  save,
  onAdd,
}: {
  readonly dialog: Omit<PartDialogProps<FlowNode>, 'item'>
  readonly target: NodeTarget
  readonly workflowId: string
  readonly flow: NodeFlow
  readonly definition: Definition
  readonly newId: () => string
  readonly onAdd: (id: string) => void
} & Pick<SectionProps, 'save'>) {
  const t = useMessages()
  const node = 'of' in target ? undefined : target.node
  const [values, setValues] = useState(() =>
    valuesOf(flow, node, definition.roles),
  )
  const fields = decidersOf(definition, workflowId)
  const problem = problemOf(flow, target, values, {
    fields,
    roles: definition.roles,
  })
  const { owners, roleIds, beforeIds } = values
  const all = allIn(values.all, node)
  const review = reviewIn(values.review, node)
  const roles = fittingRoles(
    definition,
    typesWith(definition, workflowId),
    roleIds,
  )
  const places =
    node && node.id !== flow.startNodeId
      ? placesOf(flow, node.id, beforeIds)
      : undefined
  const ways = node ? waysOn(flow, node.id, values) : []
  const nameOf = (id: string) =>
    flow.nodes.find((one) => one.id === id)?.name ?? id
  function wayProblem() {
    switch (problem?.kind) {
      case 'gone':
        return t('partGone')
      case 'placeGone':
        return t('flowPlaceGone', { name: problem.name })
      case 'beforeGone':
        return t('flowBeforeGone')
      case 'broken':
        return t('flowNotWhole')
      case 'edges':
        return t('edgesMost', { most: mostEdges })
      case 'stuck':
        return t('flowStuck', { name: problem.name })
      case 'lost':
        return t('flowLost', { name: nameOf(problem.nodeId) })
      case 'milestone':
        return t('flowMilestoneWork')
      case 'review':
        return typeof problem.reason === 'object'
          ? ruleProblemText(t, problem.reason)
          : undefined
      case 'tipClosed':
        return t('flowTipClosed')
      case 'tip':
      case 'duration':
      case 'roles':
      case 'before':
      case undefined:
        return undefined
    }
  }
  function commit() {
    const id = newId()
    if (!node) onAdd(id)
    return (now: Definition) =>
      putValues(now, workflowId, target, values, () => id)
  }
  return (
    <PartDialog
      dialog={{ ...dialog, item: node }}
      addTitle={
        'of' in target
          ? t(target.side === 'after' ? 'flowNewAfter' : 'flowNewBeside', {
              name: target.of.name,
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
          {(isOwned(node) || values.tip !== values.originalTip) && (
            <TipEditor
              values={values}
              current={node?.completionTips ?? ''}
              disabled={pending}
              invalid={tried && problem?.kind === 'tip'}
              onChange={(tip) => {
                setValues({ ...values, tip })
              }}
            />
          )}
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
                disabled={pending}
                options={finishes(t)}
                value={finishOf(all)}
                onValueChange={(next) => {
                  setValues({ ...values, all: next === finishOf(true) })
                }}
              />
              {(canBeMilestone(node) || values.milestone) && (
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
              {!values.milestone && (
                <Input
                  label={t('flowDuration')}
                  value={values.duration}
                  disabled={pending}
                  error={
                    tried && problem?.kind === 'duration'
                      ? t('flowDurationLimit')
                      : undefined
                  }
                  onChange={(duration) => {
                    setValues({ ...values, duration })
                  }}
                />
              )}
              <ReviewEditor
                node={node}
                review={review}
                all={all}
                disabled={pending}
                newId={newId}
                problem={
                  tried && problem?.kind === 'review'
                    ? problem.reason
                    : undefined
                }
                onChange={(next) => {
                  setValues({ ...values, all, review: next })
                }}
              />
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
              review={review}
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
