import { useMessages } from '@aster/i18n/automation'
import { Button, Description } from '@aster/ui'
import { useId, useState } from 'react'
import { Application } from './application'
import { contextOf, formOf, type Options } from './model'
import { Parts } from './parts'
import type { Rule } from './port'
import { useRule, type Project } from './data'
import { failureText, Reading } from './feedback'
import { ruleLine } from './registry'

function Saved({
  rule,
  options,
  project,
}: {
  readonly rule: Rule
  readonly options: Options
  readonly project: Project
}) {
  const [open, setOpen] = useState(false)
  const t = useMessages()
  const form = formOf(options, rule)
  if (!form) return null
  return (
    <>
      <Button
        size="sm"
        onClick={() => {
          setOpen(!open)
        }}
      >
        {t(open ? 'autoHideVersion' : 'autoShowVersion')}
      </Button>
      {open && (
        <>
          <Application
            value={rule.installationId}
            executors={options.executors}
            disabled
            showErrors={false}
            onChange={() => undefined}
          />
          <Parts
            context={contextOf(options, form)}
            form={form}
            newId={project.newId}
            disabled
            showErrors={false}
            onChange={() => undefined}
          />
        </>
      )}
    </>
  )
}

export function Conflict({
  project,
  id,
  options,
}: {
  project: Project
  id: string
  options?: Options
}) {
  const opening = useId()
  const current = useRule(project, id, opening)
  const t = useMessages()
  return (
    <Reading answer={current}>
      {(latest) =>
        typeof latest === 'string' ? (
          t(failureText(latest))
        ) : (
          <>
            <Description>
              {t('autoCurrent', {
                name: latest.name,
                summary: ruleLine(t, project.definition, latest),
              })}
            </Description>
            <Description>
              {t(latest.enabled ? 'autoOn' : 'autoOff')}
            </Description>
            {options && (
              <Saved rule={latest} project={project} options={options} />
            )}
          </>
        )
      }
    </Reading>
  )
}
