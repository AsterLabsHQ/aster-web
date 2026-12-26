import type { IconName } from '@aster/ui/icons'
import { SectionTitle } from './block'
import { Button, type ButtonProps } from './controls'
import { Glyph } from './glyph'
import type { NavTarget } from './nav-target'
import { PlaceLink } from './place-list'

export type EmptyStateProps = {
  icon: IconName
  title: string
  level?: 2 | 3
  description?: string | undefined
  // It replaced what a person waited for, so it is announced.
  alert?: boolean
  link?: { readonly to: NavTarget; readonly label: string }
  action?:
    | {
        readonly label: string
        readonly icon?: IconName
        readonly onClick: NonNullable<ButtonProps['onClick']>
        readonly pending?: string | undefined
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
  action,
  link,
}: EmptyStateProps) {
  return (
    <div className="flex min-h-full grow flex-col items-center justify-center gap-2 px-4 py-6 text-center wrap-anywhere">
      <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Glyph name={icon} size="lg" />
      </span>
      <div
        role={alert ? 'alert' : undefined}
        className="flex flex-col items-center gap-2"
      >
        <SectionTitle level={level}>{title}</SectionTitle>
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
            disabled={action.pending !== undefined}
            keepsFocus
            onClick={action.onClick}
          >
            {action.pending ?? action.label}
          </Button>
        </div>
      )}
      {link && <PlaceLink to={link.to}>{link.label}</PlaceLink>}
    </div>
  )
}
