import type { IconName } from '@aster/ui/icons'
import { SectionTitle } from './block'
import { Button, type ButtonProps } from './controls'
import { useRequestedFocus } from './form-control'
import { Glyph } from './glyph'

export type EmptyStateProps = {
  icon: IconName
  title: string
  level?: 2 | 3
  description?: string
  // It replaced what a person waited for, so it is announced.
  alert?: boolean
  // Each new object brings focus to the heading when no action button exists.
  focusRequest?: object | undefined
  action?:
    | {
        readonly label: string
        readonly icon?: IconName
        readonly onClick: NonNullable<ButtonProps['onClick']>
        // Each new object brings the focus here.
        readonly focusRequest?: object | undefined
      }
    | undefined
}

export function EmptyState({
  icon,
  title,
  level = 3,
  description,
  alert = false,
  focusRequest,
  action,
}: EmptyStateProps) {
  const heading = useRequestedFocus<HTMLHeadingElement>(focusRequest)
  return (
    <div className="flex min-h-full grow flex-col items-center justify-center gap-2 px-4 py-6 text-center wrap-anywhere">
      <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Glyph name={icon} size="lg" />
      </span>
      <div
        role={alert ? 'alert' : undefined}
        className="flex flex-col items-center gap-2"
      >
        <SectionTitle
          level={level}
          target={focusRequest === undefined ? undefined : heading}
        >
          {title}
        </SectionTitle>
        {description !== undefined && (
          <p className="max-w-80 text-body text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {action && (
        <div className="mt-2">
          <Button
            icon={action.icon}
            focusRequest={action.focusRequest}
            onClick={action.onClick}
          >
            {action.label}
          </Button>
        </div>
      )}
    </div>
  )
}
