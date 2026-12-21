import { Menu as BaseMenu } from '@base-ui/react/menu'
import { ScrollArea } from '@base-ui/react/scroll-area'
import { MenuParts } from './menu'
import type { ComponentProps, ReactNode } from 'react'
import { cva } from 'class-variance-authority'
import {
  avatarTints,
  optionHues,
  textStyles,
  workItemTypes,
  type WorkItemType,
  type AvatarTint,
  type Color,
  type OptionHue,
  type TextStyle,
  type Theme,
} from '@aster/tokens'
import { colorReference } from '@aster/tokens/reference'
import * as Glyphs from '@aster/ui/icons'
import { cn } from './cn'
import { InputControl } from './controls'
import { SectionTitle } from './block'
import { Box } from './layout'
import { Skeleton } from './skeleton'

export { optionHues }

export function AccountExample({
  name,
  avatar,
  children,
}: {
  name: string
  avatar: ReactNode
  children: ReactNode
}) {
  return (
    <MenuParts
      label={name}
      trigger={name}
      toolbarTrigger={
        <BaseMenu.Trigger
          aria-label={name}
          className="flex shrink-0 cursor-pointer items-center justify-center rounded-sm"
        >
          {avatar}
        </BaseMenu.Trigger>
      }
    >
      {children}
    </MenuParts>
  )
}

export function CodeSample({ children }: { children: string }) {
  return (
    <ScrollArea.Root className="min-w-0 rounded-sm bg-sunken">
      <ScrollArea.Viewport className="rounded-sm px-3 py-2 font-mono text-caption focus-visible:-outline-offset-2">
        <ScrollArea.Content className="w-max whitespace-nowrap">
          {children}
        </ScrollArea.Content>
      </ScrollArea.Viewport>
      <ScrollArea.Scrollbar
        orientation="horizontal"
        className="flex h-2 items-center px-3"
      >
        <ScrollArea.Thumb className="h-1 rounded-xs bg-scrollbar-thumb hover:bg-scrollbar-thumb-hover" />
      </ScrollArea.Scrollbar>
    </ScrollArea.Root>
  )
}

export function DrawerFooterBar({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2 px-5 py-3">
      {children}
    </div>
  )
}

export function ItemBody({ children }: { children: ReactNode }) {
  return <div className="grid min-w-0 gap-4 px-5 py-2">{children}</div>
}
export function ItemPanel({ children }: { children: ReactNode }) {
  return <div className="grid gap-5 py-4 wrap-anywhere">{children}</div>
}
export function ItemHeading({ children }: { children: string }) {
  return <h2 className="text-title-lg wrap-anywhere">{children}</h2>
}

function FieldSkeletons({ rows }: { rows: 1 | 3 }) {
  const fields = rows === 1 ? [1, 2] : [1, 2, 3, 4, 5, 6]
  return (
    <div data-drawer-fields="" className="grid gap-2">
      {fields.map((field) => (
        <Box key={field} className="flex h-control-md items-center">
          <div className="w-field-label shrink-0">
            <div className="w-2/3">
              <Skeleton shape="text" size="xs" />
            </div>
          </div>
          <div className="grow px-3">
            <Skeleton shape="text" size="xs" />
          </div>
        </Box>
      ))}
    </div>
  )
}

function ParagraphSkeleton({ short = false }: { short?: boolean }) {
  return (
    <div className="grid gap-2">
      <div className="w-24">
        <Skeleton shape="text" size="sm" />
      </div>
      <Skeleton shape="text" size="xs" />
      <div className={short ? 'w-2/3' : 'w-11/12'}>
        <Skeleton shape="text" size="xs" />
      </div>
    </div>
  )
}

export function ItemSkeleton({ label }: { label: string }) {
  return (
    <>
      <output className="sr-only">{label}</output>
      <div aria-hidden="true" className="grid gap-3">
        <div className="grid grid-cols-5 gap-5 rounded-md border border-border-subtle bg-sunken p-3">
          {[1, 2, 3, 4, 5].map((node) => (
            <Skeleton key={node} shape="block" size="sm" />
          ))}
        </div>
        <div className="rounded-md border border-border bg-card px-3 pb-3">
          <div className="flex h-control-xl items-center justify-between">
            <div className="w-24">
              <Skeleton shape="text" size="sm" />
            </div>
            <div className="w-24">
              <Skeleton shape="block" size="sm" />
            </div>
          </div>
          <FieldSkeletons rows={1} />
        </div>
      </div>
      <div aria-hidden="true">
        <div className="flex h-control-lg items-center gap-6 border-b border-border">
          {[1, 2, 3].map((tab) => (
            <Box key={tab} className="w-14">
              <Skeleton shape="text" size="xs" />
            </Box>
          ))}
        </div>
        <ItemPanel>
          <div className="grid gap-2">
            <div className="w-20">
              <Skeleton shape="text" size="sm" />
            </div>
            <FieldSkeletons rows={3} />
          </div>
          <ParagraphSkeleton short />
          <ParagraphSkeleton />
        </ItemPanel>
      </div>
    </>
  )
}
export function ItemSection({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <section className="grid gap-2">
      <SectionTitle level={3}>{title}</SectionTitle>
      {children}
    </section>
  )
}
export function CommentBox({
  avatar,
  input,
  send,
}: {
  avatar: ReactNode
  input: ComponentProps<typeof InputControl>['input']
  send: ReactNode
}) {
  return (
    <div className="flex items-center gap-3 px-5 py-4">
      {avatar}
      <div className="min-w-0 grow">
        <InputControl input={input} />
      </div>
      {send}
    </div>
  )
}

function roleReference(
  theme: Theme,
): Record<Color, { value: string; alias: string }> {
  return theme === 'light' ? colorReference.light : colorReference.dark
}

export function swatchValues(theme: Theme) {
  const reference = roleReference(theme)
  return Object.entries(reference).map(([role, { value }]) => ({ role, value }))
}

export function ThemePair({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-4">{children}</div>
}

export function ViewFrame({
  fill,
  narrow,
  edgeToEdge,
  toolbar,
  footer,
  children,
}: {
  fill?: boolean
  narrow?: boolean
  edgeToEdge?: boolean
  toolbar?: ReactNode
  footer?: ReactNode
  children: ReactNode
}) {
  return (
    <div
      className={cn(
        'flex flex-col gap-3 bg-background',
        fill === true ? 'h-full' : 'h-dvh',
        toolbar !== undefined && edgeToEdge !== true && 'p-4',
        narrow === true && 'max-w-120',
      )}
    >
      {toolbar !== undefined && edgeToEdge === true ? (
        <div className="px-4 pt-4">{toolbar}</div>
      ) : (
        toolbar
      )}
      <div className="min-h-0 flex-1">{children}</div>
      {footer}
    </div>
  )
}

const frame = cva('grid w-full gap-3 p-4', {
  variants: {
    width: {
      control: 'max-w-sm',
      reorder: 'h-40 max-w-sm',
      details: 'max-w-145',
      sheet: 'max-w-224',
      narrow: 'min-h-dvh max-w-128',
      toolbar: 'min-h-dvh',
    },
  },
})

export function PathSheet({
  children,
}: {
  children: readonly [ReactNode, ReactNode, ReactNode, ReactNode]
}) {
  return (
    <div className="grid min-w-0 gap-3">
      {children[0]}
      <div className="max-w-68">{children[1]}</div>
      <div className="max-w-44">{children[2]}</div>
      <div className="max-w-24">{children[3]}</div>
    </div>
  )
}

export function FormFrame({
  width,
  children,
}: {
  width:
    | 'choices'
    | 'control'
    | 'details'
    | 'sheet'
    | 'narrow'
    | 'toolbar'
    | 'reorder'
  children: ReactNode
}) {
  if (width === 'choices')
    return (
      <div className="min-h-dvh">
        <div className={frame({ width: 'sheet' })}>{children}</div>
      </div>
    )
  return <div className={frame({ width })}>{children}</div>
}

export function FormRow({
  children,
  multiline,
}: {
  children: ReactNode
  multiline?: boolean
}) {
  return (
    <div
      className={
        multiline === true
          ? 'grid grid-cols-3 items-start gap-3'
          : 'grid grid-cols-4 items-end gap-3'
      }
    >
      {children}
    </div>
  )
}

export function Panel({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <section className="grid gap-4 p-4">
      <h1 className="text-title">{title}</h1>
      {children}
    </section>
  )
}

// Keep utilities visible to Tailwind and make every new role require a swatch.
const swatches: Record<Color, string> = {
  background: 'bg-background',
  foreground: 'bg-foreground',
  shell: 'bg-shell',
  'shell-hover': 'bg-shell-hover',
  sidebar: 'bg-sidebar',
  card: 'bg-card',
  'card-foreground': 'bg-card-foreground',
  popover: 'bg-popover',
  'popover-foreground': 'bg-popover-foreground',
  tooltip: 'bg-tooltip',
  'tooltip-foreground': 'bg-tooltip-foreground',
  sunken: 'bg-sunken',
  muted: 'bg-muted',
  'muted-hover': 'bg-muted-hover',
  'muted-foreground': 'bg-muted-foreground',
  placeholder: 'bg-placeholder',
  'faint-foreground': 'bg-faint-foreground',
  accent: 'bg-accent',
  'accent-foreground': 'bg-accent-foreground',
  secondary: 'bg-secondary',
  'secondary-hover': 'bg-secondary-hover',
  'secondary-foreground': 'bg-secondary-foreground',
  border: 'bg-border',
  'border-subtle': 'bg-border-subtle',
  'border-strong': 'bg-border-strong',
  input: 'bg-input',
  ring: 'bg-ring',
  invalid: 'bg-invalid',
  'scrollbar-thumb': 'bg-scrollbar-thumb',
  'scrollbar-thumb-hover': 'bg-scrollbar-thumb-hover',
  scrim: 'bg-scrim',
  primary: 'bg-primary',
  'primary-hover': 'bg-primary-hover',
  'primary-foreground': 'bg-primary-foreground',
  link: 'bg-link',
  selected: 'bg-selected',
  'selected-hover': 'bg-selected-hover',
  'selected-foreground': 'bg-selected-foreground',
  destructive: 'bg-destructive',
  'destructive-hover': 'bg-destructive-hover',
  'destructive-foreground': 'bg-destructive-foreground',
  'destructive-subtle': 'bg-destructive-subtle',
  'destructive-text': 'bg-destructive-text',
  warning: 'bg-warning',
  'warning-foreground': 'bg-warning-foreground',
  'warning-subtle': 'bg-warning-subtle',
  'warning-text': 'bg-warning-text',
  success: 'bg-success',
  'success-foreground': 'bg-success-foreground',
  'success-subtle': 'bg-success-subtle',
  'success-text': 'bg-success-text',
  info: 'bg-info',
  'info-foreground': 'bg-info-foreground',
  'info-subtle': 'bg-info-subtle',
  'info-text': 'bg-info-text',
  'option-foreground': 'bg-option-foreground',
  'type-foreground': 'bg-type-foreground',
  'type-requirement': 'bg-type-requirement',
  'type-defect': 'bg-type-defect',
  'type-task': 'bg-type-task',
  'type-iteration': 'bg-type-iteration',
  'type-version': 'bg-type-version',
  'type-topic': 'bg-type-topic',
  'type-chart': 'bg-type-chart',
  'type-home': 'bg-type-home',
  'table-row-hover': 'bg-table-row-hover',
  'table-row-selected': 'bg-table-row-selected',
  'timeline-nonworking': 'bg-timeline-nonworking',
  'timeline-today': 'bg-timeline-today',
  'timeline-link': 'bg-timeline-link',
  'timeline-critical': 'bg-timeline-critical',
  'timeline-bar': 'bg-timeline-bar',
  'option-gray': 'bg-option-gray',
  'option-gray-subtle': 'bg-option-gray-subtle',
  'option-gray-text': 'bg-option-gray-text',
  'option-blue': 'bg-option-blue',
  'option-blue-subtle': 'bg-option-blue-subtle',
  'option-blue-text': 'bg-option-blue-text',
  'option-green': 'bg-option-green',
  'option-green-subtle': 'bg-option-green-subtle',
  'option-green-text': 'bg-option-green-text',
  'option-orange': 'bg-option-orange',
  'option-orange-subtle': 'bg-option-orange-subtle',
  'option-orange-text': 'bg-option-orange-text',
  'option-purple': 'bg-option-purple',
  'option-purple-subtle': 'bg-option-purple-subtle',
  'option-purple-text': 'bg-option-purple-text',
  'option-teal': 'bg-option-teal',
  'option-teal-subtle': 'bg-option-teal-subtle',
  'option-teal-text': 'bg-option-teal-text',
  'option-red': 'bg-option-red',
  'option-red-subtle': 'bg-option-red-subtle',
  'option-red-text': 'bg-option-red-text',
  'option-yellow': 'bg-option-yellow',
  'option-yellow-subtle': 'bg-option-yellow-subtle',
  'option-yellow-text': 'bg-option-yellow-text',
  'avatar-1': 'bg-avatar-1',
  'avatar-1-foreground': 'bg-avatar-1-foreground',
  'avatar-2': 'bg-avatar-2',
  'avatar-2-foreground': 'bg-avatar-2-foreground',
  'avatar-3': 'bg-avatar-3',
  'avatar-3-foreground': 'bg-avatar-3-foreground',
  'avatar-4': 'bg-avatar-4',
  'avatar-4-foreground': 'bg-avatar-4-foreground',
  'avatar-5': 'bg-avatar-5',
  'avatar-5-foreground': 'bg-avatar-5-foreground',
  'avatar-6': 'bg-avatar-6',
  'avatar-6-foreground': 'bg-avatar-6-foreground',
}

type RoleLabel = (role: string) => string
type UtilityLabel = (utility: string) => string

export function ColorSamples({
  theme,
  roleLabel,
  valueLabel,
}: {
  theme: Theme
  roleLabel: RoleLabel
  valueLabel: (value: string, source: string) => string
}) {
  const reference = roleReference(theme)
  return (
    <div className="grid gap-1">
      {Object.entries(reference).map(([role, { value, alias }]) => (
        <Box
          key={role}
          className="flex flex-wrap items-center gap-2 rounded-sm bg-card p-2"
        >
          <span
            data-testid="swatch"
            className={cn(
              'size-6 shrink-0 rounded-xs border border-border',
              swatches[role as Color],
            )}
          />
          <span className="font-medium">{roleLabel(role)}</span>
          <span className="text-caption text-muted-foreground tabular-nums">
            {valueLabel(value, alias)}
          </span>
        </Box>
      ))}
    </div>
  )
}

const subtle: Record<OptionHue, string> = {
  gray: 'bg-option-gray-subtle text-option-gray-text',
  blue: 'bg-option-blue-subtle text-option-blue-text',
  green: 'bg-option-green-subtle text-option-green-text',
  orange: 'bg-option-orange-subtle text-option-orange-text',
  purple: 'bg-option-purple-subtle text-option-purple-text',
  teal: 'bg-option-teal-subtle text-option-teal-text',
  red: 'bg-option-red-subtle text-option-red-text',
  yellow: 'bg-option-yellow-subtle text-option-yellow-text',
}
const solid: Record<OptionHue, string> = {
  gray: 'bg-option-gray',
  blue: 'bg-option-blue',
  green: 'bg-option-green',
  orange: 'bg-option-orange',
  purple: 'bg-option-purple',
  teal: 'bg-option-teal',
  red: 'bg-option-red',
  yellow: 'bg-option-yellow',
}
const tag =
  'inline-flex h-control-xs items-center rounded-xs px-1.5 text-caption'
export function OptionSamples({
  label,
}: {
  label: (hue: OptionHue, subtle: boolean) => string
}) {
  return (
    <div className="grid gap-3">
      {optionHues.map((hue) => (
        <Box key={hue} className="flex flex-wrap gap-2">
          <span className={cn(tag, subtle[hue])}>{label(hue, true)}</span>
          <span className={cn(tag, 'text-option-foreground', solid[hue])}>
            {label(hue, false)}
          </span>
        </Box>
      ))}
    </div>
  )
}

const tints: Record<AvatarTint, string> = {
  1: 'bg-avatar-1 text-avatar-1-foreground',
  2: 'bg-avatar-2 text-avatar-2-foreground',
  3: 'bg-avatar-3 text-avatar-3-foreground',
  4: 'bg-avatar-4 text-avatar-4-foreground',
  5: 'bg-avatar-5 text-avatar-5-foreground',
  6: 'bg-avatar-6 text-avatar-6-foreground',
}
const avatar =
  'inline-flex size-7 items-center justify-center rounded-full font-medium'
export function AvatarSamples({
  tintLabel,
  initial,
  agent,
}: {
  tintLabel: (tint: AvatarTint) => string
  initial: string
  agent: string
}) {
  return (
    <div className="grid gap-3">
      {avatarTints.map((tint) => (
        <Box key={tint} className="flex items-center gap-2">
          <span className={cn(avatar, tints[tint])}>{initial}</span>
          {tintLabel(tint)}
        </Box>
      ))}
      <div className="flex items-center gap-2">
        <span className={cn(avatar, 'bg-foreground text-card')}>
          <Glyphs.Bot />
        </span>
        {agent}
      </div>
    </div>
  )
}

const steps: Record<TextStyle, string> = {
  micro: 'text-micro',
  caption: 'text-caption',
  body: 'text-body',
  'body-lg': 'text-body-lg',
  'title-sm': 'text-title-sm',
  title: 'text-title',
  'title-lg': 'text-title-lg',
  display: 'text-display',
}
export function TextSamples({
  stepLabel,
  sample,
  digits,
}: {
  stepLabel: (step: TextStyle) => string
  sample: string
  digits: string
}) {
  return (
    <div className="grid gap-3">
      {textStyles.map((step) => (
        <Box
          key={step}
          className="flex flex-wrap items-center justify-between gap-2"
        >
          <span className="text-caption text-muted-foreground">
            {stepLabel(step)}
          </span>
          <span className={cn('tabular-nums', steps[step])}>
            {step === 'micro' ? digits : sample}
          </span>
        </Box>
      ))}
    </div>
  )
}

export function TypeSamples({
  children,
}: {
  children: (kind: WorkItemType) => ReactNode
}) {
  return (
    <div className="grid gap-3">
      {workItemTypes.map((type) => (
        <Box key={type} className="flex items-center gap-3">
          {children(type)}
        </Box>
      ))}
    </div>
  )
}

type SurfaceUtility =
  | `rounded-${'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'full'}`
  | `shadow-${'raised' | 'overlay' | 'floating'}`
  | `z-${'sticky' | 'drawer' | 'popover' | 'dialog' | 'toast'}`
const surfaces: Record<SurfaceUtility, string> = {
  'rounded-xs': 'size-7 bg-primary rounded-xs',
  'rounded-sm': 'size-7 bg-primary rounded-sm',
  'rounded-md': 'size-7 bg-primary rounded-md',
  'rounded-lg': 'size-7 bg-primary rounded-lg',
  'rounded-xl': 'size-7 bg-primary rounded-xl',
  'rounded-full': 'size-7 bg-primary rounded-full',
  'shadow-raised': 'rounded-md bg-popover p-4 shadow-raised',
  'shadow-overlay': 'rounded-md bg-popover p-4 shadow-overlay',
  'shadow-floating': 'rounded-md bg-popover p-4 shadow-floating',
  'z-sticky': 'rounded-xs bg-card p-2 z-sticky',
  'z-drawer': 'rounded-xs bg-card p-2 z-drawer',
  'z-popover': 'rounded-xs bg-card p-2 z-popover',
  'z-dialog': 'rounded-xs bg-card p-2 z-dialog',
  'z-toast': 'rounded-xs bg-card p-2 z-toast',
}
function Surface({
  variant,
  label,
}: {
  variant: SurfaceUtility
  label: UtilityLabel
}) {
  if (variant.startsWith('rounded-'))
    return (
      <div className="grid gap-2">
        <span className={surfaces[variant]} />
        {label(variant)}
      </div>
    )
  return <div className={surfaces[variant]}>{label(variant)}</div>
}

export function SurfaceSamples({
  utilityLabel,
}: {
  utilityLabel: UtilityLabel
}) {
  return (
    <>
      <div className="grid grid-cols-3 gap-3">
        <Surface variant="rounded-xs" label={utilityLabel} />
        <Surface variant="rounded-sm" label={utilityLabel} />
        <Surface variant="rounded-md" label={utilityLabel} />
        <Surface variant="rounded-lg" label={utilityLabel} />
        <Surface variant="rounded-xl" label={utilityLabel} />
        <Surface variant="rounded-full" label={utilityLabel} />
      </div>
      <div className="grid gap-4">
        <Surface variant="shadow-raised" label={utilityLabel} />
        <Surface variant="shadow-overlay" label={utilityLabel} />
        <Surface variant="shadow-floating" label={utilityLabel} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Surface variant="z-sticky" label={utilityLabel} />
        <Surface variant="z-drawer" label={utilityLabel} />
        <Surface variant="z-popover" label={utilityLabel} />
        <Surface variant="z-dialog" label={utilityLabel} />
        <Surface variant="z-toast" label={utilityLabel} />
      </div>
    </>
  )
}

export function IconSamples({
  glyphLabel,
  reference,
  children,
}: {
  reference: ReactNode
  glyphLabel: (glyph: string) => string
  children: ReactNode
}) {
  return (
    <>
      <div className="hidden" data-testid="glyph-reference">
        {reference}
      </div>
      <div className="flex items-center gap-3">{children}</div>
      <div className="grid grid-cols-3 gap-3">
        {Object.entries(Glyphs).map(([name, Glyph]) => (
          <Box
            key={name}
            className="flex items-center gap-2 rounded-sm bg-card p-2"
          >
            <Glyph />
            <span className="text-caption">{glyphLabel(name)}</span>
          </Box>
        ))}
      </div>
    </>
  )
}

export function FormDateAnchor({
  attach,
  children,
}: {
  attach: (node: HTMLDivElement | null) => void
  children: ReactNode
}) {
  return (
    <div
      ref={attach}
      className="flex h-control-md items-center rounded-sm border border-input bg-card px-3"
    >
      {children}
    </div>
  )
}
