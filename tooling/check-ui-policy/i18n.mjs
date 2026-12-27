import {
  component as inComponent,
  brandAttributes,
  formHandler,
  skipHref,
  textLink,
  timelineHandler,
  uiHandlers,
} from '../deps/capabilities.mjs'
import { scan as architecture } from '../deps/policy.mjs'
import { checkPairs } from '../pairs.mjs'
import {
  areas,
  languages,
  misplaced,
  textArea,
  textFolders,
  wrongJoins,
  valuesOf,
} from '../texts.mjs'
import { scope, unwrap, fields } from '../conflicts/scope.mjs'
import assert from 'node:assert/strict'
import {
  entryTags,
  json,
  parse,
  read,
  sources,
  verify,
  visit,
} from '../deps/source.mjs'

function keys(en, zh) {
  const names = Object.keys(en)
  if (!names.length || names.length !== Object.keys(zh).length)
    throw Error('I18N-KEYS #')
  for (const name of names) {
    if (
      !name.trim() ||
      ![en[name], zh[name]].every((v) => typeof v === 'string' && v.trim())
    )
      throw Error('I18N-KEYS #/' + name)
    for (const [locale, value] of [
      ['en', en[name]],
      ['zh-CN', zh[name]],
    ]) {
      for (const letter of value.match(/\p{Letter}/gu) ?? []) {
        if (/\p{Script=Latin}/u.test(letter)) continue
        if (locale === 'zh-CN' && /\p{Script=Han}/u.test(letter)) continue
        throw Error('I18N-SCRIPT ' + locale + '#/' + name)
      }
    }
  }
  return names.length
}
const metadata = new Set(
  'className role aria-hidden aria-orientation aria-sort aria-activedescendant aria-describedby aria-labelledby id htmlFor autoComplete testId ref'.split(
    ' ',
  ),
)
const components = {
  Avatar: 'size memberId src',
  AgentAvatar: 'size',
  AvatarGroup: 'size',
  Button: 'variant size type icon trailingIcon onClick',
  IconButton: 'variant size icon onClick',
  Scope: 'theme density',
  Tabs: 'value defaultValue variant onValueChange',
  Tab: 'value',
  TabPanel: 'value focusable',
  Checkbox: 'checked onCheckedChange',
  Tag: 'hue variant',
  StatusDot: 'hue',
  TypeIcon: 'type size',
  CountBadge: 'tone',
  MetricCard: 'tone onSelect',
  Menu: 'side align onOpenChange',
  MenuItem: 'icon tone onSelect',
  MenuCheckboxItem: 'onCheckedChange',
  Popover: 'side align onOpenChange',
  Tooltip: 'side icon',
  Skeleton: 'shape size',
  Spinner: 'size',
  Separator: 'orientation',
  EmptyState: 'icon',
  Input: 'type onChange',
}
const trigger = [
  'icon',
  'trailingIcon',
  'variant',
  'size',
  'disabled',
  'iconOnly',
]
const slots = new Map([
  ['Menu.trigger', trigger],
  ['Popover.trigger', trigger],
  ['Tag.remove', ['onRemove']],
  ['AvatarGroup.people', ['memberId', 'src', 'agent']],
  ...'MetricCard.format CountBadge.format Tab.formatCount AvatarGroup.overflowLabel AvatarGroup.overflowText'
    .split(' ')
    .map((key) => [key, 'formatter']),
])
const icons = [
  ...read('packages/ui/src/icons.tsx').matchAll(/export const (\w+) = icon\(/g),
].map((m) => m[1])
const publicReceivers = new Map([
  ['@aster/ui', Object.keys(components)],
  ['@aster/ui/icons', icons],
])
const avatar = new Map([['@base-ui/react/avatar', ['Avatar']]])
const privateProps = new Map([
  ['packages/ui/src/foundations.tsx', ['Surface', 'variant']],
  ['packages/ui/src/type-icon.tsx', ['Glyph', 'size']],
  ['apps/web/src/router.tsx', ['Failure', 'messageKey']],
])
// Props that take one of a few values, which nobody reads.
const closedProps = new Map([
  [
    'domains/spaces/src/channels/editor.tsx',
    { 'CredentialField.kind': ['newPassword'] },
  ],
  [
    'domains/spaces/src/channels/question.tsx',
    { 'ConfirmDialog.tone': ['destructive'] },
  ],
  [
    'domains/identity/src/security/page.tsx',
    { 'ConfirmDialog.tone': ['destructive'] },
  ],
  [
    'domains/organization/src/applications/security.tsx',
    {
      'ConfirmDialog.tone': ['destructive'],
      'FormDialog.tone': ['destructive'],
    },
  ],
  [
    'domains/work-items/src/bulk/jobs/dialog.tsx',
    { 'ConfirmDialog.tone': ['destructive'] },
  ],
  [
    'domains/work-items/src/bulk/review.tsx',
    { 'ConfirmDialog.tone': ['destructive'] },
  ],
  [
    'domains/organization/src/applications/grant-dialog.tsx',
    { 'ConfirmDialog.tone': ['destructive'] },
  ],
  ['packages/ui/src/plain-table.tsx', { 'th.scope': ['col', 'row'] }],
  ['packages/ui/src/ordered-list.tsx', { 'IconButton.icon': ['X'] }],
  ['packages/ui/src/file-list.tsx', { 'ProgressBar.size': ['xs'] }],
  [
    'packages/ui/src/file-viewer.tsx',
    {
      'img.referrerPolicy': ['no-referrer'],
      'iframe.referrerPolicy': ['no-referrer'],
      'EmptyState.icon': ['FileText'],
      'IconButton.icon': ['ChevronLeft', 'ChevronRight', 'Download', 'X'],
    },
  ],
  [
    'packages/ui/src/file-input.tsx',
    {
      'IconButton.icon': ['Paperclip'],
      'Button.variant': ['ghost'],
      'Button.size': ['sm'],
      'Button.icon': ['Paperclip'],
    },
  ],
  ['packages/ui/src/calendar-bar.tsx', { 'TypeIcon.size': ['sm'] }],
  [
    'packages/ui/src/calendar-day.tsx',
    { 'IconFace.icon': ['Plus'], 'IconFace.size': ['xs'] },
  ],
  [
    'packages/ui/src/calendar-frame.tsx',
    {
      'IconButton.icon': ['ChevronLeft', 'ChevronRight'],
      'Button.variant': ['outline'],
      'Button.size': ['sm'],
    },
  ],
  [
    'packages/ui/src/calendar-list.tsx',
    {
      'PopoverContent.size': ['popover'],
      'PopoverContent.side': ['bottom'],
      'PopoverContent.align': ['start'],
      'TypeIcon.size': ['sm'],
      'Button.variant': ['ghost'],
      'Button.size': ['sm'],
      'Button.icon': ['Plus'],
    },
  ],
  [
    'packages/ui/src/range-control.tsx',
    {
      'IconButton.icon': ['ChevronLeft', 'ChevronRight', 'X'],
      'Glyph.name': ['Calendar'],
      'DateRangeButton.look': ['toolbar'],
    },
  ],
  ['packages/ui/src/step-slider.tsx', { 'IconButton.icon': ['Minus', 'Plus'] }],
  [
    'packages/ui/src/date-range-field.tsx',
    { 'DateRangeButton.look': ['plain', 'field'] },
  ],
  ['domains/work-items/src/fields/number.tsx', { 'Input.size': ['md'] }],
  ['domains/work-items/src/fields/text.tsx', { 'Input.size': ['md'] }],
  ['domains/work-items/src/create/dialog.tsx', { 'Input.size': ['md'] }],
  ['domains/project-settings/src/fields/options.tsx', { 'Input.size': ['md'] }],
  [
    'domains/project-settings/src/defaults/editors.tsx',
    { 'Input.size': ['md'] },
  ],
  [
    'domains/project-settings/src/nodes/review-editor.tsx',
    { 'Input.size': ['md'] },
  ],
  [
    'domains/project-settings/src/nodes/review-rules-editor.tsx',
    { 'Input.size': ['md'] },
  ],
  [
    'domains/project-settings/src/workflows/statuses.tsx',
    { 'Input.size': ['md'], 'Select.size': ['md'] },
  ],
  [
    'domains/project-settings/src/item-page/lines.tsx',
    { 'Input.size': ['md'], 'Tag.hue': ['gray'] },
  ],
  [
    'domains/project-settings/src/forms/asked-row.tsx',
    { 'Select.size': ['md'] },
  ],
  [
    'domains/project-settings/src/forms/condition.tsx',
    { 'Select.size': ['md'] },
  ],
  [
    'domains/work-items/src/import/dialog.tsx',
    { 'ConfirmDialog.tone': ['destructive'] },
  ],
  [
    'domains/work-items/src/import/progress.tsx',
    { 'ConfirmDialog.tone': ['destructive'] },
  ],
  [
    'domains/project-settings/src/versions/section.tsx',
    { 'ConfirmDialog.tone': ['destructive', 'primary'] },
  ],
  [
    'domains/project-settings/src/use-removal.tsx',
    { 'ConfirmDialog.tone': ['destructive'] },
  ],
  [
    'domains/project-settings/src/navigation/section.tsx',
    { 'ConfirmDialog.tone': ['destructive'] },
  ],
  [
    'domains/project-settings/src/publish/draft-bar.tsx',
    {
      'NoticeBar.icon': ['Pencil'],
      'ConfirmDialog.tone': ['destructive'],
    },
  ],
  [
    'domains/spaces/src/create/project-dialog.tsx',
    { 'RadioGroup.layout': ['cards'] },
  ],
  [
    'domains/spaces/src/members/add-dialog.tsx',
    { 'RadioGroup.layout': ['cards'] },
  ],
  [
    'domains/spaces/src/members/page.tsx',
    { 'ConfirmDialog.tone': ['destructive'] },
  ],
  [
    'domains/identity/src/directory/page.tsx',
    { 'ConfirmDialog.tone': ['destructive'], 'Tag.hue': ['gray'] },
  ],
  [
    'packages/ui/src/copy-field.tsx',
    {
      'BaseInput.type': ['text'],
      'Button.variant': ['secondary'],
      'Button.size': ['lg'],
      'Button.icon': ['Check', 'Clipboard'],
    },
  ],
  [
    'domains/spaces/src/recycle-bin/space-dialog.tsx',
    { 'FormDialog.tone': ['destructive'] },
  ],
  [
    'domains/spaces/src/recycle-bin/project-dialog.tsx',
    { 'ConfirmDialog.tone': ['destructive'] },
  ],
  ['packages/ui/src/page-form.tsx', { 'DialogAction.variant': ['primary'] }],
  [
    'packages/ui/src/form-dialog.tsx',
    {
      'DialogLayer.size': ['form'],
      'Skeleton.shape': ['block', 'text'],
      'Skeleton.size': ['md', 'xs'],
    },
  ],
  [
    'packages/ui/src/bulk-bar.tsx',
    { 'MenuParts.side': ['top'], 'MenuParts.align': ['end'] },
  ],
  [
    'packages/editor/src/composer.tsx',
    { 'ComposerNote.tone': ['problem'], 'IconButton.icon': ['ArrowUp'] },
  ],
  [
    'packages/editor/src/composer-editor.tsx',
    { 'ComposerNote.tone': ['quiet', 'problem'] },
  ],
  [
    'packages/ui/src/composer-parts.tsx',
    {
      'Floating.kind': ['bar', 'mentions'],
      'Positioner.side': ['top', 'bottom'],
      'Positioner.align': ['start', 'center'],
      'IconButton.icon': ['Check'],
      'SpinnerArc.size': ['sm'],
      'Input.placeholder': ['https://'],
    },
  ],
  [
    'packages/ui/src/text-edit.tsx',
    {
      'Textarea.fit': ['content'],
      'Input.size': ['md'],
      'IconButton.icon': ['Pencil'],
    },
  ],
  [
    'packages/ui/src/controls.tsx',
    { 'SpinnerArc.size': ['sm'], 'BaseButton.type': ['submit', 'button'] },
  ],
  [
    'packages/ui/src/dialog.tsx',
    {
      'BaseButton.type': ['submit', 'button'],
      'SpinnerArc.size': ['sm'],
    },
  ],
  [
    'packages/ui/src/entry-parts.tsx',
    {
      'Glyph.name': ['CircleAlert'],
      'BaseInput.type': ['text', 'password'],
      'BaseInput.autoCapitalize': ['none'],
      'IconButton.icon': ['Eye', 'EyeOff'],
    },
  ],
  [
    'domains/identity/src/sign-in-page.tsx',
    { 'CredentialField.kind': ['login', 'password'] },
  ],
  [
    'domains/identity/src/invitation-page.tsx',
    { 'CredentialField.kind': ['login', 'newPassword'] },
  ],
  [
    'domains/identity/src/change-password-dialog.tsx',
    { 'CredentialField.kind': ['password', 'newPassword'] },
  ],
  ['domains/work-items/src/fields/dates.tsx', { 'GridValue.tone': ['date'] }],
  ['domains/work-items/src/content.tsx', { 'Feed.part': ['all', 'comments'] }],
  [
    'domains/work-items/src/record/entries.tsx',
    { 'ConfirmDialog.tone': ['destructive'] },
  ],
  [
    'packages/ui/src/comment-thread.tsx',
    {
      'PopoverContent.size': ['bar'],
      'PopoverContent.align': ['end'],
      'CommentMark.size': ['sm'],
      'CardAction.variant': ['ghost'],
    },
  ],
  [
    'packages/ui/src/account-menu.tsx',
    {
      'MenuParts.side': ['right'],
      'MenuParts.align': ['end'],
      'Avatar.size': ['lg'],
    },
  ],
  ['packages/ui/src/sidebar.tsx', { 'ActionButton.size': ['sm'] }],
  [
    'packages/ui/src/search-dialog.tsx',
    {
      'Button.variant': ['secondary'],
      'Button.size': ['sm'],
      'Root.mode': ['none'],
      'Root.autoHighlight': ['always'],
    },
  ],
  [
    'packages/ui/src/notice-list.tsx',
    { 'IconButton.icon': ['Check'], 'IconButton.size': ['xs'] },
  ],
  [
    'packages/ui/src/place-list.tsx',
    { 'Skeleton.shape': ['circle', 'text'], 'Skeleton.size': ['md', 'xs'] },
  ],
  [
    'packages/ui/src/action-list.tsx',
    {
      'BaseButton.type': ['button'],
      'IconFace.icon': ['Ellipsis'],
      'MenuParts.align': ['end'],
      'SpinnerArc.size': ['sm'],
    },
  ],
  [
    'domains/work-items/src/work-time/panel.tsx',
    {
      'ConfirmDialog.tone': ['destructive'],
    },
  ],
  [
    'packages/ui/src/member-list.tsx',
    {
      'Avatar.size': ['md'],
      'AgentAvatar.size': ['md'],
      'IconFace.icon': ['Ellipsis'],
      'Tag.hue': ['gray'],
      'SpinnerArc.size': ['sm'],
      'MenuParts.align': ['end'],
    },
  ],
  [
    'domains/work-items/src/people/toolbar.tsx',
    { 'SearchSelect.size': ['sm'] },
  ],
  [
    'domains/work-items/src/views/people-chart.tsx',
    {
      'Timeline.rowKind': ['lane'],
      'Timeline.mode': ['split'],
    },
  ],
  [
    'domains/work-items/src/views/gantt-view.tsx',
    {
      'Timeline.rowKind': ['item'],
      'Timeline.mode': ['split'],
      'Select.size': ['sm'],
    },
  ],
])
const shownKeys = new Set('label text detail description'.split(' '))
// Names of fields, colors, choices and routes that code compares and nobody reads.
const codeNames = new Map([
  ['domains/spaces/src/sidebar.tsx', ['ancestor']],
  ['apps/web/src/work.tsx', ['ready']],
  ['apps/web/src/personal.tsx', ['personal']],
  ['domains/identity/src/security/page.tsx', ['Link', 'CircleCheck']],
  ['domains/identity/src/directory/page.tsx', ['gray', 'red', 'yellow']],
  ['domains/spaces/src/pages.tsx', ['ready']],
  ['domains/work-items/src/item-views.tsx', ['table']],
  [
    'domains/work-items/src/records/page.tsx',
    ['metadata', 'members', 'status', 'CircleAlert'],
  ],
  ['domains/work-items/src/records/move-dialog.tsx', ['detail', 'step']],
  ['domains/work-items/src/records/view-tools.tsx', ['CircleAlert']],
  ['packages/view-query/src/view-toolbar.tsx', ['Rows3']],
  ['packages/ui/src/comment-thread.tsx', ['SmilePlus']],
  ['domains/work-items/src/people/page.tsx', ['metadata', 'space-members']],
  ['domains/work-items/src/people/toolbar.tsx', ['person']],
  [
    'domains/work-items/src/record/drawer.tsx',
    ['space', 'project', 'item', 'notice'],
  ],
  ['domains/work-items/src/drawer-fields.tsx', ['status', 'button', 'value']],
  ['domains/work-items/src/content.tsx', 'green blue gray title'.split(' ')],
  ['domains/work-items/src/drawer.tsx', ['space', 'type', 'item']],
  ['domains/work-items/src/views/board-view.tsx', ['sorted', 'manual']],
  ['domains/work-items/src/views/gantt-view.tsx', ['all']],
  ['domains/work-items/src/views/people-chart.tsx', ['around']],
])
function closed(file, tag, name, value) {
  const props = closedProps.get(file) ?? {}
  const key = (tag.property?.name ?? tag.name) + '.' + name
  if (!Object.hasOwn(props, key)) return false
  const values =
    value?.type === 'ConditionalExpression'
      ? [value.consequent, value.alternate]
      : [value]
  return values.every((n) => props[key].includes(n?.value))
}
function literals(file, text) {
  const story = file.startsWith('apps/storybook/')
  const ui = file.startsWith('packages/ui/src/')
  const receivers = new Map(publicReceivers)
  if (ui) {
    receivers.set('./glyph', ['Glyph'])
    receivers.set('./icon-button', ['IconFace'])
    receivers.set('./spinner', ['Spinner'])
  }
  const source = parse(file, text)
  const { program, report, diagnostics } = source
  const bindings = scope(source)
  const {
    direct,
    spread,
    constant,
    imported,
    binding,
    parent: owner,
    declaration,
    local,
  } = bindings
  const translations = new Map([
    ['@aster/i18n/' + (story ? 'stories' : textArea(file)), ['useMessages']],
  ])
  if (file.startsWith('apps/web/src/'))
    translations.set('./title', ['usePageTitle'])
  const brand = brandAttributes(source)
  const seen = new Set()
  const reject = (n) =>
    report(n, 'I18N-LITERAL', 'Use a translated message or static metadata')
  const children = {
    ConditionalExpression: (n) => [n.consequent, n.alternate],
    // A word that code compares is not shown.
    BinaryExpression: (n) =>
      [n.left, n.right].filter(
        ({ type }) => !/^[!=]==$/.test(n.operator) || type !== 'Literal',
      ),
    LogicalExpression: (n) =>
      n.operator === '&&' ? [n.right] : [n.left, n.right],
    SpreadElement: (n) => [n.argument],
    ArrayExpression: (n) => n.elements,
    SequenceExpression: (n) => [n.expressions.at(-1)],
    Identifier: (n) => [constant(n)],
    MemberExpression: (n) => [n.object],
    ArrowFunctionExpression: (n) => [n.body],
    ObjectExpression: (n) =>
      n.properties.flatMap((p) =>
        p.type === 'SpreadElement' ? p.argument : (results(p.value) ?? p.value),
      ),
    CallExpression(n) {
      if (imported(n.callee, translations) === 'usePageTitle') return []
      const init = n.callee.type === 'Identifier' && constant(n.callee)
      if (
        init?.type === 'CallExpression' &&
        imported(init.callee, translations) === 'useMessages'
      )
        return []
      return [n.callee, ...n.arguments]
    },
  }
  function results({ type, body }) {
    if (!['ArrowFunctionExpression', 'FunctionExpression'].includes(type))
      return
    if (body.type !== 'BlockStatement') return [body]
    const returned = []
    visit(body, (n) => {
      if (n.type === 'ReturnStatement') returned.push(n.argument)
      // A message can also be handed on, as in show({ title }).
      if (n.type === 'Property' && shownKeys.has(n.key.name))
        returned.push(n.value)
    })
    return returned
  }
  function inspect(node) {
    if (story) return
    const n = unwrap(node)
    if (!n || seen.has(n)) return
    seen.add(n)
    if (children[n.type]) return children[n.type](n).forEach(inspect)
    if (n.type === 'Literal' || n.type === 'JSXText') {
      if (
        typeof n.value === 'string' &&
        n.value.trim() &&
        (n.type === 'JSXText' || !codeNames.get(file)?.includes(n.value))
      )
        reject(n)
    } else if (n.type === 'TemplateLiteral') {
      if (n.quasis.some((q) => q.value.cooked.trim())) reject(n)
      n.expressions.forEach(inspect)
    } else if (
      !/^(?:JSXElement|JSXFragment|JSXEmptyExpression|ThisExpression|UnaryExpression)$/.test(
        n.type,
      )
    )
      reject(n)
  }
  function inspectSlot(node, slot, visited = new Set()) {
    const n = unwrap(node)
    if (!slot || !n) return inspect(n)
    if (visited.has(n)) return
    visited.add(n)
    const next = (child) => inspectSlot(child, slot, visited)
    if (n.type === 'Identifier' && constant(n)) return next(constant(n))
    if (
      [
        'ConditionalExpression',
        'LogicalExpression',
        'ArrayExpression',
        'SpreadElement',
      ].includes(n.type)
    )
      return children[n.type](n).forEach(next)
    if (slot === 'formatter') {
      const returned = results(n)
      if (returned) return returned.forEach(inspect)
    } else {
      const props = fields(n)
      if (props) {
        for (const [k, v] of props) if (!slot.includes(k)) inspect(v)
        return
      }
    }
    inspect(n)
  }
  function avatarLeaf(opening) {
    const el = owner(opening)
    const [child, ...rest] =
      el.children?.filter((c) => c.type !== 'JSXText' || c.value.trim()) ?? []
    const call = local(child?.expression)
    const fn = program.body.find(
      (n) => n.declaration?.id?.name === 'Avatar',
    )?.declaration
    const name = fn?.params[0]?.properties?.find(
      (p) => p.key?.name === 'name',
    )?.value
    const derive = program.body.find(
      (n) => n.declaration?.id?.name === 'avatarInitial',
    )?.declaration
    return (
      file === 'packages/ui/src/avatar.tsx' &&
      opening.name.property?.name === 'Fallback' &&
      imported(opening.name.object, avatar) === 'Avatar' &&
      !rest.length &&
      child?.type === 'JSXExpressionContainer' &&
      call?.type === 'CallExpression' &&
      derive?.type === 'FunctionDeclaration' &&
      direct(call.callee, derive.id.start) &&
      call.arguments.length === 1 &&
      name &&
      direct(call.arguments[0], name.start)
    )
  }
  function exportedFunction(tag, name) {
    const fn = program.body.find(
      (item) => item.declaration?.id?.name === name,
    )?.declaration
    return (
      fn?.type === 'FunctionDeclaration' && declaration(tag) === fn.id.start
    )
  }
  function attribute(name, n, opening, site) {
    if (name?.toLowerCase() === 'translate') {
      if (
        site.type !== 'JSXAttribute' ||
        name !== 'translate' ||
        n?.value !== 'no' ||
        !avatarLeaf(opening)
      )
        report(
          site,
          'I18N-TRANSLATE',
          'Reserve translate="no" for the Avatar fallback initial',
        )
      return
    }
    if (story || metadata.has(name) || /^data-/.test(name)) return
    const tag = opening.name
    if (closed(file, tag, name, n)) {
      if (n?.type === 'ConditionalExpression') inspect(n.test)
      return
    }
    // Functions for a component, not events of the page. Only what they return could be shown.
    if (
      /^[A-Z]/.test(tag.name) &&
      !/^on(?:Focus|Blur|Scroll|Key|Pointer|Mouse)/.test(name) &&
      n &&
      results(n)
    )
      return results(n).forEach(inspect)
    if (
      file === 'packages/ui/src/timeline-links.tsx' &&
      tag.type === 'JSXIdentifier' &&
      ((tag.name === 'marker' &&
        ((name === 'markerUnits' && n?.value === 'userSpaceOnUse') ||
          (name === 'orient' && n?.value === 'auto'))) ||
        (tag.name === 'polygon' &&
          name === 'points' &&
          n?.value === '0,0 7,3.5 0,7') ||
        (tag.name === 'path' &&
          name === 'strokeDasharray' &&
          n?.type === 'ConditionalExpression' &&
          n.consequent.value === '4 3' &&
          n.alternate.name === 'undefined'))
    )
      return
    if (
      file === 'packages/ui/src/timeline-schedule-strip.tsx' &&
      name === 'variant' &&
      n?.value === 'primary' &&
      imported(tag, new Map([['./controls', ['Button']]])) === 'Button'
    )
      return
    if (
      file === 'packages/ui/src/date-range-field.tsx' &&
      name === 'aria-haspopup' &&
      n?.value === 'dialog' &&
      imported(tag, new Map([['@base-ui/react/button', ['Button']]])) ===
        'Button'
    )
      return
    const control = binding(tag)
    if (
      file === 'packages/ui/src/agent-run-panel.tsx' &&
      control?.from === './avatar' &&
      control.name === 'AgentAvatar' &&
      name === 'size' &&
      n?.value === 'md'
    )
      return
    if (
      file === 'packages/ui/src/activity-feed.tsx' &&
      ((control?.from === './avatar' &&
        (control.name === 'Avatar' || control.name === 'AgentAvatar') &&
        name === 'size' &&
        n?.value === 'md') ||
        (control?.from === './node-card' &&
          control.name === 'CardAction' &&
          name === 'variant' &&
          ['secondary', 'outline'].includes(n?.value)))
    )
      return
    if (
      file === 'packages/ui/src/delivery.tsx' &&
      control?.from === './node-card' &&
      control.name === 'CardAction' &&
      name === 'variant' &&
      n?.value === 'ghost'
    )
      return
    if (
      file === 'packages/ui/src/agent-log.tsx' &&
      control?.from === './node-card' &&
      control.name === 'CardAction' &&
      name === 'variant' &&
      n?.value === 'secondary'
    )
      return
    if (
      file === 'packages/ui/src/node-card.tsx' &&
      name === 'variant' &&
      n?.value === 'secondary' &&
      exportedFunction(tag, 'CardAction')
    )
      return
    if (
      file === 'packages/ui/src/text-parts.tsx' &&
      binding(tag.object)?.from === '@base-ui/react/scroll-area' &&
      binding(tag.object)?.name === 'ScrollArea' &&
      tag.property?.name === 'Scrollbar' &&
      name === 'orientation' &&
      n?.value === 'horizontal'
    )
      return
    if (
      control?.from === './resize-handle' &&
      control.name === 'PaneHandle' &&
      name === 'side' &&
      ((file === 'packages/ui/src/detail-drawer.tsx' && n?.value === 'start') ||
        (file === 'packages/ui/src/app-shell.tsx' && n?.value === 'end'))
    )
      return
    if (
      file === 'packages/ui/src/resize-handle.tsx' &&
      name === 'side' &&
      n?.value === 'end' &&
      exportedFunction(tag, 'PaneHandle')
    )
      return
    if (
      file === 'packages/ui/src/icon-button.tsx' &&
      name === 'icon' &&
      n?.value === 'X' &&
      exportedFunction(tag, 'IconFace')
    )
      return
    if (
      file === 'packages/ui/src/item-parts.tsx' &&
      control?.from === './skeleton' &&
      control.name === 'Skeleton' &&
      ((name === 'shape' && ['text', 'block'].includes(n?.value)) ||
        (name === 'size' && ['xs', 'sm'].includes(n?.value)))
    )
      return
    if (file === 'packages/ui/src/app-shell.tsx') {
      if (tag.name === 'a' && name === 'href' && skipHref(file, n, bindings))
        return
      const root = binding(tag.object)
      if (
        root?.from === '@base-ui/react/drawer' &&
        root.name === 'Drawer' &&
        tag.property?.name === 'Root' &&
        name === 'swipeDirection' &&
        n?.value === 'left'
      )
        return
    }
    if (
      file === 'packages/ui/src/app-rail.tsx' ||
      file === 'packages/ui/src/sidebar.tsx'
    ) {
      if (
        file === 'packages/ui/src/app-rail.tsx' &&
        control?.from === './badge' &&
        control.name === 'CountBadge' &&
        name === 'tone' &&
        n?.value === 'destructive'
      )
        return
      if (
        control?.from === './tooltip' &&
        control.name === 'TooltipPortal' &&
        name === 'side' &&
        n?.value === 'right'
      )
        return
    }
    if (file === 'packages/ui/src/breadcrumb.tsx') {
      if (
        tag.type === 'JSXIdentifier' &&
        tag.name === 'li' &&
        name === 'aria-current' &&
        n?.value === 'page'
      )
        return
      if (
        control?.from === './menu' &&
        control.name === 'Menu' &&
        name === 'trigger' &&
        fields(n)?.get('icon')?.value === 'Ellipsis'
      )
        return inspectSlot(n, ['icon'])
    }
    if (file === 'packages/ui/src/toast.tsx') {
      const root = binding(tag.object)
      if (
        root?.from === '@base-ui/react/toast' &&
        root.name === 'Toast' &&
        tag.property?.name === 'Root' &&
        name === 'swipeDirection' &&
        n?.value === 'left'
      )
        return
      if (
        control?.from === './icon-button' &&
        control.name === 'IconButton' &&
        name === 'icon' &&
        n?.value === 'X'
      )
        return
    }
    if (
      file === 'packages/ui/src/search-field.tsx' &&
      control?.from === '@base-ui/react/input' &&
      control.name === 'Input' &&
      name === 'type' &&
      n?.value === 'search'
    )
      return
    if (control?.from === '@aster/ui') {
      if (file === 'packages/view-query/src/value.tsx') {
        if (control.name === 'Input' && name === 'size' && n?.value === 'md')
          return
        if (
          (control.name === 'Input' && name === 'delay') ||
          (control.name === 'SearchSelect' && name === 'search')
        )
          return inspectSlot(n, [])
      }
    }
    if (
      file === 'packages/ui/src/board-card.tsx' &&
      ((control?.from === './type-icon' &&
        control.name === 'TypeIcon' &&
        name === 'size' &&
        n?.value === 'sm') ||
        (control?.from === './tag' &&
          control.name === 'Tag' &&
          name === 'hue' &&
          n?.value === 'blue'))
    )
      return
    if (
      file === 'packages/ui/src/board-window.tsx' &&
      control?.from === './skeleton' &&
      control.name === 'Skeleton' &&
      ((name === 'shape' && ['text', 'circle'].includes(n?.value)) ||
        (name === 'size' && ['md', 'sm'].includes(n?.value)))
    )
      return
    const boardAction = new Map([
      ['packages/ui/src/board-column.tsx', ['Plus', 'FoldHorizontal']],
      ['packages/ui/src/board-lane.tsx', ['Plus']],
    ]).get(file)
    if (
      boardAction &&
      control?.from === './icon-button' &&
      control.name === 'IconButtonControl' &&
      name === 'action' &&
      boardAction.includes(fields(n)?.get('icon')?.value)
    )
      return inspectSlot(n, ['icon'])
    if (file === 'packages/ui/src/filter-toolbar.tsx') {
      if (
        control?.from === './icon-button' &&
        control.name === 'ToolbarIcon' &&
        name === 'icon' &&
        n?.value === 'Search'
      )
        return
      if (
        control?.from === './popover' &&
        control.name === 'PopoverContent' &&
        ((name === 'side' && n?.value === 'bottom') ||
          (name === 'align' && n?.value === 'start') ||
          (name === 'size' &&
            n?.type === 'ConditionalExpression' &&
            n.consequent.value === 'panel' &&
            n.alternate.value === 'order'))
      )
        return
      if (
        ((control?.from === './filter-chip' &&
          control.name === 'ChipControl') ||
          (control?.from === './search-field' &&
            control.name === 'SearchInput')) &&
        name === 'toolbar'
      )
        return inspectSlot(n, [])
    }
    if (
      file === 'packages/view-query/src/view-toolbar.tsx' &&
      control?.from === '@aster/ui' &&
      control.name === 'FilterToolbar'
    ) {
      const icon = fields(n)?.get('icon')?.value
      if (
        (name === 'action' && icon === 'Funnel') ||
        (name === 'sort' && icon === 'ArrowUpDown') ||
        (name === 'group' && icon === 'Rows3')
      )
        return inspectSlot(n, ['icon'])
      if (name === 'search') return inspectSlot(n, ['onValueChange'])
    }
    if (
      tag.name === 'a' &&
      ['target', 'rel'].includes(name) &&
      textLink(file, opening, bindings)
    )
      return
    if (
      file === 'packages/ui/src/block.tsx' &&
      control?.from === './type-icon' &&
      control.name === 'TypeIcon' &&
      name === 'size' &&
      n?.value === 'lg'
    )
      return
    if (
      [
        'packages/ui/src/field.tsx',
        'packages/ui/src/text-section.tsx',
      ].includes(file) &&
      control?.from === './icon-button' &&
      control.name === 'IconButtonControl' &&
      name === 'action' &&
      fields(n)?.get('icon')?.value === 'Pencil'
    )
      return inspectSlot(n, ['icon', 'onClick'])
    if (
      file === 'packages/ui/src/member-list.tsx' &&
      control?.from === './icon-button' &&
      control.name === 'IconButtonControl' &&
      name === 'action' &&
      fields(n)?.get('icon')?.value === 'X'
    )
      return inspectSlot(n, ['icon', 'onClick'])
    if (
      file === 'packages/ui/src/field.tsx' &&
      binding(tag.object)?.from === './form-control' &&
      binding(tag.object)?.name === 'FieldStatusContext' &&
      tag.property?.name === 'Provider' &&
      name === 'value'
    )
      return inspectSlot(n, [])
    if (
      file === 'packages/ui/src/timeline-candidates.tsx' &&
      control?.from === './picker-parts' &&
      control.name === 'PickerRow' &&
      name === 'candidate'
    )
      return inspectSlot(n, ['onClick'])
    if (
      file === 'packages/ui/src/bulk-bar.tsx' ||
      file === 'packages/ui/src/search-select.tsx'
    ) {
      if (
        control?.from === './controls' &&
        control.name === 'Button' &&
        ((name === 'variant' && n?.value === 'ghost') ||
          (name === 'size' && n?.value === 'sm'))
      )
        return
      if (
        file === 'packages/ui/src/bulk-bar.tsx' &&
        control?.from === './icon-button' &&
        ['IconButton', 'ToolbarIcon'].includes(control.name) &&
        name === 'icon' &&
        ['Ellipsis', 'X'].includes(n?.value)
      )
        return
    }
    const receiver = imported(tag, receivers)
    if (
      receiver &&
      (
        components[receiver] ??
        (receiver === 'IconFace' ? 'size variant' : 'size')
      )
        .split(' ')
        .includes(name)
    )
      return
    if (
      tag.type === 'JSXIdentifier' &&
      /^[a-z]/.test(tag.name) &&
      (['type', 'name'].includes(name) ||
        (ui &&
          (uiHandlers.has(name) ||
            formHandler(file, tag.name, name) ||
            timelineHandler(file, tag.name, name) ||
            (tag.name === 'table' && name === 'onFocus') ||
            (tag.name === 'div' && name === 'onScrollCapture'))))
    )
      return
    if (
      ui &&
      ((name === 'type' && n?.value === 'button') ||
        (name === 'align' && ['start', 'center', 'end'].includes(n?.value))) &&
      binding(tag.object ?? tag)?.from.startsWith('@base-ui/react/')
    )
      return
    const [component, prop] = privateProps.get(file) ?? []
    if (component && component === tag.name && name === prop) return
    if (
      file === 'apps/web/src/main.tsx' &&
      name === 'messageKey' &&
      binding(tag)?.from === './router' &&
      binding(tag).name === 'Failure'
    )
      return
    inspectSlot(n, slots.get(receiver + '.' + name))
  }
  visit(program, (n, parent) => {
    // The mark of a mention is the same in every language.
    const mark =
      file === 'packages/ui/src/text-parts.tsx' &&
      n.type === 'JSXText' &&
      n.value === '@' &&
      inComponent(n, bindings.parent, 'Mention')
    if (n.type === 'JSXText' && !mark) inspect(n)
    if (n.type === 'JSXSpreadAttribute') {
      const props = fields(spread(n.argument))
      if (!props) return reject(n)
      for (const [name, value] of props) attribute(name, value, parent, n)
    }
    if (n.type === 'JSXAttribute' && !brand.has(n))
      attribute(n.name.name, n.value?.expression ?? n.value, parent, n)
    if (n.type === 'JSXExpressionContainer' && parent.type !== 'JSXAttribute')
      inspect(n.expression)
  })
  return diagnostics
}

for (const [en, zh, message] of [
  [{ x: '中' }, { x: '中文' }, 'I18N-SCRIPT en#/x'],
  [{ x: 'Unknown' }, { x: '未Ж值' }, 'I18N-SCRIPT zh-CN#/x'],
  [{ x: 'a' }, { y: 'b' }, 'I18N-KEYS #/x'],
  [{}, {}, 'I18N-KEYS #'],
  [{ x: ' ' }, { x: 'b' }, 'I18N-KEYS #/x'],
  [{ '': 'a' }, { '': 'b' }, 'I18N-KEYS #/'],
  [{ ' ': 'a' }, { ' ': 'b' }, 'I18N-KEYS #/ '],
]) {
  assert.equal(keys({ x: 'café × 2' }, { x: '中文 A ≠ B' }), 1)
  assert.throws(() => keys(en, zh), { message })
}
checkPairs('messages', 200, literals)
for (const handler of uiHandlers) {
  const file = 'packages/ui/src/example.tsx'
  const source = `function move(){};<div tabIndex={0} ${handler}={()=>{move()}}/>`
  for (const scan of [architecture, literals])
    assert.deepEqual(scan(file, source), [])
}
for (const scan of [architecture, literals]) {
  assert.deepEqual(
    scan(
      'packages/ui/src/example.tsx',
      'function move(){};<table tabIndex={0} onFocus={()=>{move()}}/>',
    ),
    [],
  )
  for (const [file, code] of [
    [
      'packages/ui/src/example.tsx',
      'function move(){};<div onFocus={()=>{move()}}/>',
    ],
    [
      'packages/ui/src/example.tsx',
      'function move(){};<td onFocus={()=>{move()}}/>',
    ],
    [
      'packages/ui/src/example.tsx',
      'function move(){};<button onFocus={()=>{move()}}/>',
    ],
    [
      'domains/alpha/src/index.tsx',
      'function move(){};<table onFocus={()=>{move()}}/>',
    ],
    [
      'packages/ui/src/example.tsx',
      'function move(){};<table onBlur={()=>{move()}}/>',
    ],
    [
      'packages/ui/src/example.tsx',
      'function move(){};<table onFocusCapture={()=>{move()}}/>',
    ],
    [
      'packages/ui/src/example.tsx',
      'function move(){};<table onFocusIn={()=>{move()}}/>',
    ],
  ])
    assert.ok(scan(file, code).length > 0, file + ' ' + code)
}
const entry = 'apps/web/index.html'
function checkEntry(text) {
  return entryTags(
    text,
    () => 'ARCH-ENTRY ' + entry,
    (attr) => {
      if (attr.name.toLowerCase() !== 'translate') return
      const { line, col } = attr.sourceSpan.start
      throw Error(
        `I18N-TRANSLATE ${entry}:${line + 1}:${col + 1} remove translate from entry HTML`,
      )
    },
  )
}
await checkEntry('<body lang="en"></body>')
await assert.rejects(checkEntry('<body translate="no"></body>'), {
  message:
    'I18N-TRANSLATE apps/web/index.html:1:7 remove translate from entry HTML',
})
await checkEntry(read(entry))
function inputSet(paths) {
  if (!paths.some((f) => !f.startsWith('apps/storybook/')))
    throw Error('I18N-EMPTY workspace')
  return paths
}
assert.deepEqual(inputSet(['apps/web/src/main.tsx']), ['apps/web/src/main.tsx'])
assert.throws(() => inputSet(['apps/storybook/src/a.tsx']), {
  message: 'I18N-EMPTY workspace',
})
// Nobody could tell which of two texts with the same name is shown.
const texts = languages.map((name) => {
  const files = textFolders.map((folder) => json(folder + name + '.json'))
  const all = Object.assign({}, ...files)
  const total = files.reduce((sum, file) => sum + Object.keys(file).length, 0)
  assert.equal(total, Object.keys(all).length, 'I18N-KEYS ' + name)
  return { files, all }
})
const [english, ...others] = texts
for (const other of others)
  for (const [index, file] of english.files.entries())
    keys(file, other.files[index])
const count = Object.keys(english.all).length
const inputs = inputSet(sources())
// The words that code can hand to a message. A type or an import only names something.
function words(file, text) {
  const { program } = parse(file, text)
  const names = new Set()
  const other = new Set()
  visit(program, (n) => {
    if (n.type === 'TSLiteralType') other.add(n.literal)
    if (n.source) other.add(n.source)
    if (n.type === 'Literal' && typeof n.value === 'string' && !other.has(n))
      names.add(n.value)
  })
  return names
}
assert.deepEqual(
  words(
    'domains/alpha/src/a.tsx',
    'import a from "from";type T="type";/* "note" */t(\'said\');<A key="shown"/>',
  ),
  new Set(['said', 'shown']),
)
const used = new Map()
for (const file of inputs) {
  const [root, , , layer] = file.split('/')
  const part = textArea(file)
  // The layers without a screen say nothing.
  if (
    (root === 'domains' && !['data', 'model'].includes(layer)) ||
    file.startsWith('apps/web/')
  )
    used.set(part, words(file).union(used.get(part) ?? new Set()))
}
assert.deepEqual(
  misplaced(
    (area) => (area === 'shared' ? { word: '' } : {}),
    new Map([
      ['identity', new Set(['word'])],
      ['identity-settings', new Set(['word'])],
    ]),
  ),
  ['shared/word'],
)
const textsOf = (area) => json('packages/i18n/src/texts/' + area + '/en.json')
assert.deepEqual(
  misplaced(
    (area) => ({ [area]: '' }),
    new Map([
      ['web', new Set(areas)],
      ['inbox', new Set(['inbox'])],
    ]),
  ),
  areas
    .filter((area) => !['web', 'inbox'].includes(area))
    .map((a) => a + '/' + a),
)
assert.deepEqual(
  misplaced(textsOf, used),
  [],
  'I18N-OWNER Move the text to the part that uses it, or delete it',
)
const joinText = (file) => read('packages/i18n/src/' + file)
assert.deepEqual(
  wrongJoins(joinText),
  [],
  'I18N-JOIN Join each area once in both languages and wait for its group',
)
for (const [file, from, to, found] of [
  ['en.ts', './texts/web/', './web/', ['en']],
  ['en.ts', '...web,', '', ['en']],
  ['zh-CN-items.ts', './texts/search/', './search/', ['zh-CN', 'zh-CN-items']],
  ['zh-CN-items.ts', '...search,', '...inbox,', ['zh-CN', 'zh-CN-items']],
  ['en.ts', '...web,', '...web, ...web,', ['en']],
  [
    'en.ts',
    'export default {',
    "import extra from './texts/inbox/en.json'\nexport default { ...extra,",
    ['en'],
  ],
  ['stories.ts', './texts/inbox', './inbox', ['stories']],
  ['texts/inbox/index.ts', 'createLaterMessages<', 'other<', ['inbox']],
  ['texts/web/index.ts', 'createMessages<', 'createLaterMessages<', ['web']],
  ['texts/inbox/index.ts', "'items'", "'settings'", ['inbox']],
])
  assert.deepEqual(
    wrongJoins((name) =>
      name === file ? joinText(name).replace(from, to) : joinText(name),
    ),
    found,
  )
// Every folder is still joined once, but two are in the wrong file.
assert.deepEqual(
  wrongJoins((file) => {
    const text = joinText(file)
    if (file === 'zh-CN-items.ts')
      return text.replace('./texts/search/', './texts/project-settings/')
    if (file === 'zh-CN-settings.ts')
      return text.replace('./texts/project-settings/', './texts/search/')
    return text
  }),
  ['zh-CN-items', 'zh-CN-settings'],
)

// The names in a type such as `Variables`, as valuesOf writes them.
function declared(file, name, text) {
  const values = {}
  visit(parse(file, text).program, (n) => {
    if (n.type !== 'TSTypeAliasDeclaration' || n.id.name !== name) return
    for (const { key, typeAnnotation } of n.typeAnnotation.members)
      values[key.name] = typeAnnotation.typeAnnotation.members
        .map((one) => one.key.name)
        .toSorted((a, b) => a.localeCompare(b))
  })
  return values
}
assert.deepEqual(
  valuesOf(
    { a: '{{b}}', c_one: '1', c_other: '{{count, number}}', d: 'd' },
    { a: '{{b}} {{a}}', c_other: '' },
  ),
  { a: ['a', 'b'], c: ['count'] },
)
assert.deepEqual(
  declared('a.ts', 'V', 'type V = { a: { b: string; a: number } }'),
  { a: ['a', 'b'] },
)
for (const [file, name, folder] of [
  ...areas.map((area) => {
    const folder = 'texts/' + area
    return [folder + '/index.ts', 'Variables', folder]
  }),
  ['stories.ts', 'StoryVariables', 'stories'],
])
  assert.deepEqual(
    declared('packages/i18n/src/' + file, name),
    valuesOf(
      ...languages.map((language) =>
        json('packages/i18n/src/' + folder + '/' + language + '.json'),
      ),
    ),
    'I18N-VALUES ' + folder,
  )
verify(
  inputs.flatMap((f) => literals(f)),
  'English and Chinese: ' + count + ' keys, ' + inputs.length + ' modules',
)
