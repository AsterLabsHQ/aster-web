import { useMessages } from '@aster/i18n/automation'
import {
  ActionList,
  Button,
  ConfirmDialog,
  Description,
  EmptyState,
  ErrorMessage,
  FormDialog,
  Switch,
  useOpening,
  type ActionRow,
} from '@aster/ui'
import { Later } from '../later'
import type { SectionProps } from '../section-props'
import { useCatalog, useWrite, type Actions, type Project } from './data'
import { RuleDialog, type EditorTarget } from './editor'
import { Reading, failureText } from './feedback'
import type { Catalog, Rule } from './port'
import { ruleLine } from './registry'
import { LastRun, Runs } from './runs'
import { Templates } from './templates'

function State({ actions, rule }: { actions: Actions; rule: Rule }) {
  const t = useMessages()
  const { submit, pending, error } = useWrite()
  const status = t(rule.enabled ? 'autoOn' : 'autoOff')
  const problem = error && t(failureText(error))
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <Switch
        label={t('autoEnable', { name: rule.name })}
        labelHidden
        description={problem ?? status}
        checked={rule.enabled}
        pending={pending ? t('memberSaving') : undefined}
        onCheckedChange={() => {
          void submit(
            () => actions.toggle(rule),
            () => undefined,
          )
        }}
      />
      <Description>{status}</Description>
      {problem !== undefined && <ErrorMessage>{problem}</ErrorMessage>}
    </div>
  )
}

function NoApplications({
  applications,
}: Pick<SectionProps['automation'], 'applications'>) {
  const t = useMessages()
  const title = t('autoNoApps')
  if (!applications)
    return (
      <EmptyState
        level={2}
        icon="Settings"
        title={title}
        description={t('autoGrants')}
      />
    )
  return (
    <EmptyState
      level={2}
      icon="Settings"
      title={title}
      description={t('autoGrantHere')}
      link={{ to: applications, label: t('autoManageApplications') }}
    />
  )
}

function Rules({
  project,
  catalog,
  actions,
}: {
  readonly project: Project
  readonly catalog: Catalog
  readonly actions: Actions
}) {
  const { rules, executors, templates } = catalog
  const t = useMessages()
  const { now: editor, start: edit } = useOpening<EditorTarget>()
  const { now: removal, start: remove } = useOpening<Rule>()
  const { now: runs, start: showRuns } = useOpening<Rule>()
  const { now: presets, start: showTemplates } = useOpening<Catalog>()
  const { error, submit, pending, clear } = useWrite()
  function row(rule: Rule): ActionRow {
    const { name, id } = rule
    return {
      id,
      name,
      detail: ruleLine(t, project.definition, rule),
      tag: (
        <>
          <State actions={actions} rule={rule} />
          <LastRun project={project} rule={rule} />
        </>
      ),
      actionLabel: t('autoOpen'),
      actionAriaLabel: t('autoOpenNamed', { name }),
      onAction: ({ currentTarget }) => {
        edit({ name, id }, { current: currentTarget })
      },
      menu: {
        label: t('autoMore', { name }),
        items: [
          {
            label: t('autoRuns'),
            onSelect: (button) => {
              showRuns(rule, button)
            },
          },
          {
            label: t('panelRemoveItem'),
            tone: 'destructive',
            onSelect: (button) => {
              clear()
              remove(rule, button)
            },
          },
        ],
      },
    }
  }
  return (
    <>
      <Description>{t('autoImmediate')}</Description>
      {executors.length === 0 ? (
        <NoApplications applications={project.links.applications} />
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button
            icon="Plus"
            variant="primary"
            onClick={({ currentTarget }) => {
              edit({ id: project.newId() }, { current: currentTarget })
            }}
          >
            {t('autoNew')}
          </Button>
          {templates.length > 0 && (
            <Button
              onClick={({ currentTarget }) => {
                showTemplates(catalog, { current: currentTarget })
              }}
            >
              {t('autoTemplates')}
            </Button>
          )}
        </div>
      )}
      <ActionList
        label={t('autoRules')}
        rows={rules.map(row)}
        empty={t('autoEmpty')}
      />
      {editor && (
        <RuleDialog
          key={editor.number}
          project={project}
          executors={executors}
          actions={actions}
          dialog={editor}
        />
      )}
      {presets && (
        <Templates
          key={presets.number}
          project={project}
          dialog={presets}
          actions={actions}
        />
      )}
      {removal && (
        <ConfirmDialog
          key={removal.number}
          open={removal.open}
          onOpenChange={removal.onClose}
          onClosed={removal.onClosed}
          returnFocus={removal.returnFocus}
          title={t('autoRemove', { name: removal.value.name })}
          description={t('autoRemoveDetail')}
          confirmLabel={t('panelRemoveItem')}
          cancelLabel={t('stepCancel')}
          error={error && t(failureText(error))}
          blocked={error === 'stale' || error === 'gone'}
          pending={pending ? t('memberSaving') : undefined}
          onConfirm={() => {
            void submit(() => actions.remove(removal.value), removal.onClose)
          }}
        />
      )}
      {runs && (
        <FormDialog
          key={runs.number}
          open={runs.open}
          onOpenChange={runs.onClose}
          onClosed={runs.onClosed}
          returnFocus={runs.returnFocus}
          title={t('autoRunsOf', { name: runs.value.name })}
          description={t('autoHistory')}
          submitLabel={t('close')}
          onSubmit={runs.onClose}
        >
          <Runs project={project} rule={runs.value} />
        </FormDialog>
      )}
    </>
  )
}

function CatalogSection({ project }: { project: Project }) {
  const { answer, actions } = useCatalog(project)
  const t = useMessages()
  return (
    <Reading answer={answer}>
      {(catalog) =>
        catalog ? (
          <Rules
            project={{
              ...project,
              definition: { ...project.definition, channels: catalog.channels },
            }}
            catalog={catalog}
            actions={actions}
          />
        ) : (
          <ErrorMessage>{t('autoForbidden')}</ErrorMessage>
        )
      }
    </Reading>
  )
}

export function AutomationSection({
  projectId,
  api,
  automation,
  settings,
}: SectionProps) {
  return (
    <Later deferred={automation.calls}>
      {(calls) => (
        <CatalogSection
          project={{
            projectId,
            api: calls,
            newId: api.newId,
            links: automation,
            definition: {
              ...settings.published.definition,
              defaults: automation.defaults,
              channels: [],
            },
          }}
        />
      )}
    </Later>
  )
}
