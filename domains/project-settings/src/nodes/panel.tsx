import { useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/project-settings'
import { NodeFlow } from '@aster/node-flow'
import {
  EmptyState,
  Field,
  FieldList,
  Menu,
  MenuItem,
  NodeCard,
  useOpening,
  type MenuProps,
} from '@aster/ui'
import { useRef, useState } from 'react'
import type { Definition, Workflow } from '../api'
import type { SectionProps } from '../section-props'
import { useRemoval } from '../use-removal'
import { NodeDialog } from './dialog'
import { nodeOwners, withFlow, type NodeTarget } from './form'
import {
  canDrop,
  dropNode,
  isOwned,
  isWhole,
  mostNodes,
  wayFrom,
} from './graph'
import { cardStateOf, listIn, markOf, wayText } from './texts'
import { decidersOf } from './ways'

type Text = { readonly id: string; readonly text: string }

function Line({ text }: Pick<Text, 'text'>) {
  return <div className="min-w-0">{text}</div>
}

// A rule can be long, so each way has a line of its own.
function Lines({ lines }: { readonly lines: readonly Text[] }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      {lines.map(({ id, text }) => (
        <Line key={id} text={text} />
      ))}
    </div>
  )
}

// The nodes of a workflow, drawn as people see them in an item. The card of the selected
// one says what it is, and changes it.
export function NodesPanel({
  workflow: { id: workflowId, name, nodeFlow: flow },
  definition,
  newId,
  save,
}: {
  readonly workflow: Workflow
  readonly definition: Definition
  readonly newId: () => string
} & Pick<SectionProps, 'save'>) {
  const t = useMessages()
  const list = listIn(useLocale())
  const menu = useRef<NonNullable<MenuProps['triggerRef']>['current']>(null)
  // A new node is the selected one as soon as it is there.
  const [chosen, setChosen] = useState<readonly string[]>([])
  const { start, now: dialog } = useOpening<NodeTarget>()
  const { ask, dialog: asking } = useRemoval(
    {
      drop: (now, id) => withFlow(now, workflowId, (one) => dropNode(one, id)),
      detail: t('flowRemoveDetail'),
      refused: t('nodeStillUsed'),
    },
    save,
  )
  const nodeOf = (id: string | undefined) =>
    flow?.nodes.find((one) => one.id === id)
  // The dialog shows a node as it is now. The last look of one that is gone stays.
  function latest(target: NodeTarget): NodeTarget {
    return 'of' in target
      ? { ...target, of: nodeOf(target.of.id) ?? target.of }
      : { node: nodeOf(target.node.id) ?? target.node }
  }
  const node =
    nodeOf(chosen.findLast((id) => nodeOf(id))) ?? nodeOf(flow?.startNodeId)
  if (!flow || !node || !isWhole(flow))
    return (
      <EmptyState
        icon="CircleAlert"
        title={t('flowBroken')}
        description={t('flowBrokenDetail')}
      />
    )
  const namesOf = (ids: readonly string[] | undefined) =>
    ids && ids.length > 0
      ? list.format(ids.map((id) => nodeOf(id)?.name ?? id))
      : undefined
  const owners =
    nodeOwners(node) === 'people'
      ? []
      : (node.roleIds ?? []).map(
          (id) =>
            definition.roles.find((role) => role.id === id)?.name ??
            t('accessRoleGone'),
        )
  const deciders = decidersOf(definition, workflowId)
  const next = wayFrom(flow.edges, node.id).map((edge) => ({
    id: edge.to,
    text: wayText(
      t,
      edge,
      nodeOf(edge.to)?.name ?? edge.to,
      deciders,
      node.conclusion,
      list,
    ),
  }))
  const full = flow.nodes.length >= mostNodes
  function add(side: 'after' | 'beside') {
    if (node) start({ side, of: node }, menu)
  }
  return (
    <>
      <NodeFlow
        nodes={flow.nodes.map((one) => markOf(t, one))}
        edges={flow.edges}
        label={t('flowNodesOf', { name })}
        value={node.id}
        onValueChange={(id) => {
          setChosen([id])
        }}
        follows={(names) => t('flowFollows', { names: list.format(names) })}
      >
        <NodeCard
          level={3}
          name={node.name}
          state={cardStateOf(t, node)}
          note={node.id === flow.startNodeId ? t('flowStart') : undefined}
          action={{
            label: t('fieldChange'),
            onSelect: ({ currentTarget }) => {
              start({ node }, { current: currentTarget })
            },
          }}
          menu={
            <Menu
              align="end"
              label={t('fieldMore', { name: node.name })}
              triggerRef={menu}
              trigger={{
                iconOnly: true,
                icon: 'Ellipsis',
                label: t('fieldMore', { name: node.name }),
              }}
            >
              <MenuItem
                disabled={full}
                onSelect={() => {
                  add('after')
                }}
              >
                {t('flowAddAfter')}
              </MenuItem>
              <MenuItem
                disabled={full || node.id === flow.startNodeId}
                onSelect={() => {
                  add('beside')
                }}
              >
                {t('flowAddBeside')}
              </MenuItem>
              <MenuItem
                tone="destructive"
                disabled={!canDrop(flow, node.id)}
                onSelect={() => {
                  ask(node, menu)
                }}
              >
                {t('panelRemoveItem')}
              </MenuItem>
            </Menu>
          }
        >
          <FieldList>
            {isOwned(node) && (
              <Field label={t('flowOwners')} emptyText={t('flowOwnersPeople')}>
                {owners.length > 0 ? list.format(owners) : undefined}
              </Field>
            )}
            <Field label={t('flowNext')} emptyText={t('flowNextNone')}>
              {next.length > 0 ? <Lines lines={next} /> : undefined}
            </Field>
            <Field label={t('flowBack')} emptyText={t('flowBackNone')}>
              {namesOf(node.returnToNodeIds)}
            </Field>
          </FieldList>
        </NodeCard>
      </NodeFlow>
      {dialog && (
        <NodeDialog
          key={dialog.number}
          dialog={{
            // The form itself says when the node is gone.
            gone: false,
            published: false,
            open: dialog.open,
            returnFocus: dialog.returnFocus,
            onClose: dialog.onClose,
            onClosed: dialog.onClosed,
          }}
          target={latest(dialog.value)}
          workflowId={workflowId}
          flow={flow}
          definition={definition}
          newId={newId}
          save={save}
          onAdd={(id) => {
            setChosen([node.id, id])
          }}
        />
      )}
      {asking}
    </>
  )
}
