import { useMessages } from '@aster/i18n/stories'
import { NodeFlow, type FlowNode } from '@aster/node-flow'
import {
  NodeCard,
  NodeOwners,
  Field,
  FieldList,
  Menu,
  MenuItem,
  Scope,
  Stack,
  Toaster,
  useToast,
  boardHold,
  type NodeCardProps,
} from '@aster/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState, useEffect } from 'react'
import { expect, waitFor } from 'storybook/test'
import { formArgs, type FormArgs } from './form-examples'
import { StoryLocale } from './story-locale'

type Args = FormArgs & {
  example: 'flow' | 'branches' | 'cards' | 'large' | 'dense'
}

function Owners({
  empty = false,
  single = false,
}: {
  empty?: boolean
  single?: boolean
}) {
  const t = useMessages()
  const first = {
    id: 'maya',
    person: { memberId: 'maya', name: t('gridPersonA') },
  }
  const others = [
    { id: 'leo', person: { memberId: 'leo', name: t('gridPersonB') } },
    { id: 'amelia', person: { memberId: 'amelia', name: t('gridPersonC') } },
  ]
  return (
    <FieldList>
      <Field label={t('gridReviewers')} emptyText={t('formEmpty')}>
        {empty ? (
          <NodeOwners owners={[]} emptyText={t('flowNone')} />
        ) : single ? (
          <NodeOwners owners={[first]} emptyText={t('flowNone')} />
        ) : (
          <NodeOwners
            owners={[{ ...first, confirmed: t('flowConfirmed') }, ...others]}
            emptyText={t('flowNone')}
            progress={t('flowProgress', { count: 1, total: 3 })}
          />
        )}
      </Field>
      <Field label={t('flowDue')} emptyText={t('formEmpty')}>
        {t('flowDate')}
      </Field>
    </FieldList>
  )
}

function Examples({ example, locale }: Pick<Args, 'example' | 'locale'>) {
  const t = useMessages()
  const toast = useToast()
  const large = example === 'large' || example === 'dense'
  const [value, select] = useState(large ? '25' : 'visual')
  const [pending, submit] = useState<string>()
  const [done, complete] = useState(false)
  const [requests, count] = useState(0)
  const refusal = t('flowRefused')
  const reason = t('flowReason')
  const show = toast.show
  useEffect(() => {
    if (pending === undefined) return
    return boardHold(() => {
      submit(undefined)
      if (pending === 'product') {
        show({ tone: 'destructive', title: refusal, detail: reason })
      } else {
        complete(true)
        select((current) => (current === pending ? 'product' : current))
      }
    })
  }, [pending, show, refusal, reason])
  const labels = {
    completed: t('flowCompleted'),
    active: t('gridInProgress'),
    waiting: t('flowWaiting'),
    skipped: t('flowSkipped'),
    pending: t('flowPending'),
  }
  function node(id: string, name: string, state: FlowNode['state']): FlowNode {
    return { id, name, state, stateText: labels[state], hue: 'blue' }
  }
  const branches = example === 'branches'
  const visual = node('visual', t('flowVisual'), done ? 'completed' : 'active')
  const product = node('product', t('flowProduct'), 'active')
  const security = node(
    'security',
    branches ? t('flowAudit') : t('flowSecurity'),
    branches ? 'skipped' : 'active',
  )
  const development = node(
    'development',
    t('flowDevelopment'),
    branches ? 'waiting' : 'pending',
  )
  const release = {
    ...node('release', t('flowRelease'), 'pending'),
    milestone: true,
  }
  const design = node('design', t('flowDesign'), 'completed')
  const nodes: FlowNode[] = large
    ? Array.from({ length: 50 }, (_, i) =>
        node(
          String(i + 1),
          t('flowStage', { number: i + 1 }),
          i === 24 ? 'active' : i < 24 ? 'completed' : 'pending',
        ),
      )
    : [
        ...(branches ? [] : [node('draft', t('flowDraft'), 'completed')]),
        branches
          ? { ...design, late: true, stateText: t('flowLate', { count: 2 }) }
          : design,
        product,
        visual,
        security,
        development,
        ...(branches ? [] : [node('testing', t('flowTesting'), 'pending')]),
        release,
      ]
  const reviews = [product, visual, security]
  const edges = large
    ? nodes.slice(1).map(({ id }) => ({ from: String(Number(id) - 1), to: id }))
    : [
        ...(branches ? [] : [{ from: 'draft', to: 'design' }]),
        ...reviews.map(({ id }) => ({ from: 'design', to: id })),
        ...reviews.map(({ id }) => ({ from: id, to: 'development' })),
        ...(branches
          ? [
              { from: 'development', to: 'release' },
              { from: 'design', to: 'release' },
            ]
          : [
              { from: 'development', to: 'testing' },
              { from: 'testing', to: 'release' },
            ]),
      ]
  if (example === 'dense')
    for (const from of nodes.slice(0, 10))
      for (const to of nodes.slice(30)) edges.push({ from: from.id, to: to.id })
  function card(item: FlowNode, busy = false) {
    const { id, name, state, stateText } = item
    const action: NonNullable<NodeCardProps['action']> = {
      label: t('flowComplete'),
      onSelect: () => {
        count((n) => n + 1)
        submit(id)
      },
      ...(busy || pending === id ? { pending: t('flowBusy') } : {}),
      ...(id === 'security'
        ? { unavailable: t('toastReviewer') }
        : pending !== undefined && pending !== id
          ? { unavailable: t('flowInFlight') }
          : {}),
    }
    const info: NodeCardProps = {
      name,
      state: {
        text: stateText,
        hue:
          state === 'active'
            ? 'blue'
            : state === 'completed'
              ? 'green'
              : 'gray',
      },
      ...(state === 'active' ? { action } : {}),
      ...(id === 'development' && !branches
        ? { blocked: t('flowBlocked') }
        : {}),
      ...(state === 'completed'
        ? { note: t('flowNote') }
        : requests > 0 && example === 'flow'
          ? { note: t('flowRequests', { count: requests }) }
          : {}),
      ...(id === 'visual' && example === 'flow'
        ? {
            menu: (
              <Menu
                label={t('flowMenu')}
                trigger={{
                  iconOnly: true,
                  icon: 'Ellipsis',
                  label: t('flowMenu'),
                }}
              >
                <MenuItem
                  onSelect={() => {
                    select('release')
                  }}
                >
                  {t('flowShow')}
                </MenuItem>
              </Menu>
            ),
          }
        : {}),
    }
    if (large)
      return (
        <NodeCard
          level={3}
          name={info.name}
          state={info.state}
          note={info.note}
        >
          <FieldList>
            {nodes.map((stage) => (
              <Field
                key={stage.id}
                label={stage.name}
                emptyText={t('formEmpty')}
              >
                {stage.stateText}
              </Field>
            ))}
          </FieldList>
        </NodeCard>
      )
    return (
      <NodeCard
        name={info.name}
        state={info.state}
        action={info.action}
        note={info.note}
        blocked={info.blocked}
        menu={info.menu}
      >
        {state === 'active' && (
          <Owners empty={id === 'security'} single={id === 'product'} />
        )}
      </NodeCard>
    )
  }
  if (example === 'cards')
    return (
      <Stack className="gap-3">
        {card(visual)}
        {card(product, true)}
        {card(security)}
        {card(node('development', development.name, 'waiting'))}
        {card(design)}
        {card(node('audit', t('flowAudit'), 'skipped'))}
        {card(release)}
      </Stack>
    )
  const current = nodes.find((item) => item.id === value)
  if (!current) throw Error('FLOW_SELECTION')
  function follows(names: readonly string[]) {
    return t('flowAfter', { names: names.join(locale === 'en' ? ', ' : '、') })
  }
  return (
    <NodeFlow
      label={t('flowWorkflow')}
      nodes={nodes}
      edges={edges}
      value={value}
      onValueChange={select}
      follows={follows}
    >
      {card(current)}
    </NodeFlow>
  )
}

function Demo({ example, locale }: Pick<Args, 'example' | 'locale'>) {
  const t = useMessages()
  return (
    <Toaster labels={{ region: t('toastRegion'), close: t('toastDismiss') }}>
      <Examples example={example} locale={locale} />
    </Toaster>
  )
}
function Workflow({ example, theme, density, locale }: Args) {
  return (
    <StoryLocale key={locale} locale={locale}>
      <Scope theme={theme} density={density}>
        <Demo example={example} locale={locale} />
      </Scope>
    </StoryLocale>
  )
}
const meta = {
  title: 'UI/Workflow',
  parameters: { layout: 'fullscreen' },
  component: Workflow,
  args: formArgs,
} satisfies Meta<typeof Workflow>
export default meta
type Story = StoryObj<typeof meta>
export const Flow: Story = {
  args: { example: 'flow' },
  play: async ({ canvas, userEvent }) => {
    const button = await canvas.findByRole('button', {
      name: /Complete node|完成节点/,
    })
    await userEvent.click(button)
    await waitFor(async () => {
      await expect(canvas.getByRole('tab', { selected: true })).toHaveFocus()
    })
    await expect(canvas.getByRole('heading', { level: 2 })).toHaveTextContent(
      /Product review|产品评审/,
    )
  },
}
export const Branches: Story = {
  args: { example: 'branches' },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      await canvas.findByRole('tab', { name: /Skipped|已跳过/ }),
    )
    await expect(canvas.getByRole('tabpanel')).toHaveTextContent(
      /Skipped|已跳过/,
    )
  },
}
export const Large: Story = {
  args: { example: 'large' },
  play: async ({ canvas, userEvent }) => {
    await canvas.findByRole('tablist')
    await userEvent.tab()
    await userEvent.keyboard('{End}{Enter}')
    await expect(canvas.getByRole('heading', { level: 3 })).toHaveTextContent(
      '50',
    )
  },
}
export const Dense: Story = {
  args: { example: 'dense' },
}
export const Cards: Story = {
  args: { example: 'cards' },
  play: async ({ canvas, userEvent }) => {
    const busy = await canvas.findByRole('button', {
      name: /Completing|提交中/,
    })
    await userEvent.click(busy)
    await expect(busy).toHaveAttribute('aria-disabled', 'true')
    await expect(canvas.getAllByRole('listitem')).toHaveLength(4)
  },
}
