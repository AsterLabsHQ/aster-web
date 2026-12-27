import { capabilities } from './capabilities.mjs'
import { posix } from 'node:path'
import { key } from '../conflicts/scope.mjs'
import { parse, visit } from './source.mjs'
import { languageFiles, textArea } from '../texts.mjs'

const ui = [
  '@aster/ui',
  '@aster/ui/cn',
  '@aster/ui/icons',
  '@aster/i18n',
  'react',
]
const foundations = ['@aster/platform', '@aster/fields', '@aster/view-model']
const model = ['@aster/fields', '@aster/view-model', 'zod/mini']
const render = [
  '@aster/grid',
  '@aster/timeline',
  '@aster/board',
  '@aster/calendar',
]
const renderer = [
  'react',
  '@aster/ui',
  '@aster/tokens',
  '@tanstack/virtual-core',
]
const domain = [
  ...ui,
  ...foundations,
  '@aster/view-query',
  '@aster/markdown',
  '@aster/editor',
  '@aster/node-flow',
]
const matrix = {
  web: [
    ...ui,
    '@aster/ui/styles.css',
    '@aster/tokens',
    '@aster/platform',
    '@aster/identity',
    '@aster/identity/directory',
    '@aster/identity/password',
    '@aster/inbox',
    '@aster/metrics',
    '@aster/panoramas',
    '@aster/project-settings',
    '@aster/search',
    '@aster/spaces',
    '@aster/spaces/audit',
    '@aster/spaces/create',
    '@aster/spaces/access',
    '@aster/spaces/members',
    '@aster/spaces/recycle-bin',
    '@aster/spaces/settings',
    '@aster/work-items/archive',
    '@aster/work-items/development',
    '@aster/work-items/links',
    '@aster/work-items/my-time',
    '@aster/work-items/nodes',
    '@aster/work-items/sprints',
    '@aster/work-items/work-time',
    '@aster/platform/browser',
    '@aster/platform/kept',
    '@aster/platform/save-file',
    'react-dom/client',
    '@tanstack/react-router',
    'zod/mini',
  ],
  storybook: [
    ...ui.filter((name) => name !== '@aster/i18n'),
    '@aster/i18n/stories',
    ...render,
    '@aster/work-items',
    '@aster/identity',
    '@aster/node-flow',
    '@aster/view-query',
    '@aster/markdown',
    '@aster/editor',
    '@aster/ui/foundations',
    '@aster/ui/styles.css',
    'storybook/test',
    '@storybook/react-vite',
    '@storybook/react',
    'react-dom',
    'axe-core',
  ],
  domain,
  // The views of a domain draw with the heavy renderers. The page loads each one when it is shown.
  view: [...domain, ...render],
  'node-flow': ['react', '@aster/ui', '@aster/tokens'],
  'view-query': ['react', '@aster/ui', '@aster/ui/icons'],
  markdown: [
    'react',
    '@aster/ui',
    'mdast-util-from-markdown',
    'mdast-util-to-markdown',
    'mdast-util-gfm',
    'micromark-extension-gfm',
    'micromark-extension-cjk-friendly',
    'micromark-extension-cjk-friendly-gfm-strikethrough',
  ],
  editor: [
    'react',
    '@aster/ui',
    '@aster/markdown',
    '@tiptap/core',
    '@tiptap/extension-code',
    '@tiptap/extension-list',
    '@tiptap/extensions',
    '@tiptap/pm/model',
    '@tiptap/pm/state',
    '@tiptap/pm/view',
    '@tiptap/react',
    '@tiptap/starter-kit',
  ],
  data: ['@aster/platform', '@tanstack/react-query'],
  platform: ['@tanstack/react-query', 'zod/mini', 'react'],
  transport: ['zod/mini'],
  i18n: ['react', 'i18next', 'react-i18next'],
  ui: [
    'react',
    'react-dom',
    'class-variance-authority',
    'clsx',
    'tailwind-merge',
    '@aster/tokens',
    '@aster/ui/cn',
    '@aster/ui/icons',
  ],
  tokens: [],
  grid: [...renderer, '@tanstack/react-table'],
  timeline: [...renderer, '@aster/grid'],
  board: [
    'react',
    '@aster/ui',
    '@aster/ui/icons',
    '@aster/tokens',
    '@aster/grid',
  ],
  calendar: ['react', '@aster/ui', '@aster/tokens', '@aster/grid'],
  'plugin-sdk': ['zod/mini'],
  model,
  worker: model,
  fields: model,
  'view-model': model,
}
// A settings section has one route and type-only imports in its server adapter.
const organizationEntries = new Map([
  ['applications', ['applications', 'application-refusal']],
  ['teams', ['planning-teams', 'team-refusal']],
  ['work-calendar', ['work-calendar', 'calendar-refusal']],
  ['member-hours', ['member-hours', 'hours-refusal']],
  ['invitations', ['invitations', 'invitation-refusal']],
])
const loaders = new Map([
  ['apps/web/src/handover.tsx', ['./handover-dialog']],
  ['apps/web/src/project-settings.tsx', ['./server/automation']],
  [
    'domains/project-settings/src/automation/triggers.ts',
    [
      './triggers/created',
      './triggers/updated',
      './triggers/status',
      './triggers/assignees',
      './triggers/activated',
      './triggers/completed',
      './triggers/deadline',
      './triggers/dwell',
      './triggers/recurring',
      './triggers/collection',
    ],
  ],
  [
    'domains/project-settings/src/automation/steps.ts',
    [
      './steps/fields',
      './steps/transition',
      './steps/dates',
      './steps/assignees',
      './steps/create',
      './steps/notification',
      './steps/channel',
    ],
  ],
  ['apps/web/src/router.tsx', ['./frame', './frame.tsx']],
  [
    'apps/web/src/pages.tsx',
    [
      './archive',
      './audit',
      './directory',
      './groups',
      './channels',
      './inbox',
      './metrics',
      './panoramas',
      './list',
      './access',
      './members',
      './personal',
      './organization',
      './my-time',
      './my-work',
      './project-settings',
      './record',
      './recycle-bin',
      './schedule',
      './settings',
      './sprints',
    ],
  ],
  ['apps/web/src/use-password.tsx', ['./password']],
  ['packages/transport/src/places.ts', ['./workspace']],
  ['apps/web/src/composition.ts', ['./server/renewal']],
  [
    'apps/web/src/organization-sections.ts',
    [...organizationEntries.keys()].map(
      (section) => './organization-' + section,
    ),
  ],
  [
    'apps/web/src/personal-sections.ts',
    [
      './personal-notifications',
      './personal-security',
      './personal-appearance',
    ],
  ],
  ['apps/web/src/inbox.tsx', ['./work']],
  ['apps/web/src/metrics.tsx', ['./work']],
  ['domains/metrics/src/editor-part.tsx', ['./edit']],
  ['apps/web/src/panoramas.tsx', ['./work']],
  ['apps/web/src/recycle-bin.tsx', ['./panorama-bin']],
  ['domains/panoramas/src/page.tsx', ['./views/table']],
  ['domains/panoramas/src/dialogs.tsx', ['./edit/dialog', './access/dialog']],
  ['apps/web/src/list.tsx', ['./work']],
  ['apps/web/src/archive.tsx', ['./archive-selection']],
  [
    'domains/work-items/src/bulk/selections.ts',
    ['./edit', './workflow-dialog', './lifecycle'],
  ],
  ['domains/work-items/src/bulk/jobs/watch.tsx', ['./dialog']],
  ['apps/web/src/my-time.tsx', ['./work']],
  ['apps/web/src/my-work.tsx', ['./work']],
  ['apps/web/src/new-item.tsx', ['./create']],
  ['apps/web/src/new-place.tsx', ['./create-place']],
  ['apps/web/src/place-routes.tsx', ['./recycle-bin']],
  [
    'apps/web/src/record-parts.tsx',
    ['./development', './links', './nodes', './sprint', './work-time'],
  ],
  ['apps/web/src/schedule.tsx', ['./work']],
  ['apps/web/src/sprints.tsx', ['./work']],
  ['apps/web/src/search-layer.tsx', ['./search']],
  ['domains/project-settings/src/nodes/later-panel.ts', ['./panel']],
  ['domains/project-settings/src/types/section.tsx', ['./dialog']],
  [
    'domains/project-settings/src/sections.ts',
    [
      './automation/section',
      './basics/section',
      './navigation/section',
      './item-page/section',
      './new-items/section',
      './defaults/section',
      './termination-reasons/section',
      './versions/section',
      './relations/section',
      './step-forms/section',
      './access/section',
      './actions/section',
      './roles/section',
      './workflows/section',
    ],
  ],
  ['packages/editor/src/composer.tsx', ['./composer-editor']],
  [
    'packages/i18n/src/index.ts',
    Array.from(
      languageFiles.keys(),
      (file) => './' + posix.basename(file, '.ts'),
    ),
  ],
  [
    'domains/work-items/src/view-looks.ts',
    [
      './views/table-view',
      './views/gantt-view',
      './views/board-view',
      './views/calendar-view',
    ],
  ],
  ['domains/work-items/src/feed-part.ts', ['./feed-view']],
  [
    'domains/work-items/src/record/lifecycle.ts',
    ['../copy/dialog', '../change-type/dialog', '../move/dialog'],
  ],
  ['domains/work-items/src/record/actions.tsx', ['./dialogs']],
  [
    'domains/work-items/src/records/registry.ts',
    ['../export/dialog', '../import/dialog'],
  ],
  ['domains/work-items/src/people/chart-part.ts', ['../views/people-chart']],
  ['domains/work-items/src/records/view-tools.tsx', ['./view-editor']],
  ['domains/work-items/src/records/page.tsx', ['./move-dialog']],
  [
    'domains/work-items/src/fields/formatted-part.ts',
    ['../views/formatted-text'],
  ],
  ['domains/work-items/src/fields/files-part.ts', ['../views/files-control']],
])
const moduleEnd = /\.[cm]?[jt]sx?$/
// Whatever loads later stays out of every static import.
const deferred = new Set(
  [...loaders].flatMap(([file, specs]) =>
    specs.map((spec) =>
      posix.join(posix.dirname(file), spec).replace(moduleEnd, ''),
    ),
  ),
)
const exceptions = {
  date: ['react-aria-components', '@internationalized/date'],
  tree: ['react-aria-components'],
  'split-pane': ['react-resizable-panels'],
  candidates: ['@tanstack/virtual-core'],
}
const testInput =
  /(?:^|\/)(?:tests?|__tests__|fixtures|tooling|apps\/storybook)(?:\/|$)|\.(?:test|spec|stories)(?:\.|$)/
const heavy =
  /(?:^@aster\/(?:ui\/(?:date|tree)|grid|timeline|board|calendar)|^(?:echarts|elkjs|yjs|hls.js|konva|@tiptap|@xyflow|@fullcalendar)(?:\/|$))/

function layer(file) {
  const [area, name] = file.split('/')
  if (area === 'tooling') return 'tooling'
  if (/\.worker\.|\/workers?\//.test(file)) return 'worker'
  if (area === 'domains') {
    if (file.includes('/data/')) return 'data'
    if (file.includes('/model/')) return 'model'
    if (file.includes('/views/')) return 'view'
    return 'domain'
  }
  return name
}

export function edge(file, spec, dynamic = false, types = false) {
  const owner = layer(file)
  if (
    /^lucide-react(?:\/|$)/.test(spec) &&
    file !== 'packages/ui/src/icons.tsx'
  )
    return 'ARCH-LUCIDE'
  if (owner === 'tooling') {
    if (/^@aster\/|\.\.\/(?:apps|domains|packages)\//.test(spec))
      return 'ARCH-TOOLING'
    return
  }
  if (spec.includes('\\') || spec.includes('?') || spec.includes('#'))
    return 'ARCH-ALIAS'
  if (testInput.test(spec) && owner !== 'storybook') return 'ARCH-TEST'
  if (dynamic && !loaders.get(file)?.includes(spec)) return 'ARCH-LOADER'
  if (/^\.{1,2}\//.test(spec)) {
    const to = posix.join(posix.dirname(file), spec)
    if (/^packages\/tokens\/src\/reference(?:\.|$)/.test(to)) return 'ARCH-DEEP'
    if (!to.startsWith(file.split('/').slice(0, 2).join('/') + '/src/'))
      return 'ARCH-ESCAPE'
    if (/\.css$/.test(to) && !['ui', 'tokens'].includes(owner))
      return 'ARCH-CSS'
    const capability = to.match(
      /^packages\/ui\/src\/(date|tree)(?:\/|\.|$)/,
    )?.[1]
    if (
      owner === 'ui' &&
      capability &&
      !file.startsWith('packages/ui/src/' + capability + '/') &&
      !types
    )
      return 'ARCH-HEAVY'
    // Only the files of a language bring its texts, so nobody loads another language.
    const language = to.match(
      /^packages\/i18n\/src\/texts\/.*\/(.+)\.json$/,
    )?.[1]
    if (language && !types && languageFiles.get(file) !== language)
      return 'ARCH-HEAVY'
    if (
      !dynamic &&
      !types &&
      (deferred.has(to.replace(moduleEnd, '')) ||
        (owner !== 'view' && layer(to) === 'view'))
    )
      return 'ARCH-HEAVY'
    if (['worker', 'model'].includes(owner) && layer(to) !== owner)
      return 'ARCH-PURE'
    if (owner === 'data' && !['data', 'model'].includes(layer(to)))
      return 'ARCH-EDGE'
    if (['data', 'domain'].includes(owner) && ['worker'].includes(layer(to)))
      return 'ARCH-WORKER'
    return
  }
  if (spec !== posix.normalize(spec)) return 'ARCH-ALIAS'
  if (
    owner === 'web' &&
    /^apps\/web\/src\/(?:composition|server\/[a-z-]+)\.ts$/.test(file) &&
    /^@aster\/transport(?:\/[a-z-]+)?$/.test(spec)
  )
    return
  if (owner === 'web') {
    if (
      spec === '@aster/identity/renewal' &&
      file === 'apps/web/src/server/renewal.ts'
    )
      return
    if (
      spec === '@aster/identity/security' &&
      (file === 'apps/web/src/personal-security.tsx' ||
        (types && file === 'apps/web/src/server/security.ts'))
    )
      return
    if (
      spec === '@aster/organization' &&
      file === 'apps/web/src/organization.tsx'
    )
      return
    for (const [section, adapters] of organizationEntries)
      if (
        spec === '@aster/organization/' + section &&
        (file === 'apps/web/src/organization-' + section + '.tsx' ||
          (types &&
            adapters.some(
              (name) => file === 'apps/web/src/server/' + name + '.ts',
            )))
      )
        return
    if (
      spec === '@aster/inbox/preferences' &&
      (file === 'apps/web/src/personal-notifications.tsx' ||
        (types && file === 'apps/web/src/server/preferences.ts'))
    )
      return
  }
  // The pages with work items load later. The rest of the app knows only its types.
  if (owner === 'web' && spec === '@aster/work-items/mine')
    return file === 'apps/web/src/my-work.tsx' ||
      (types && file === 'apps/web/src/server/my-work.ts')
      ? undefined
      : 'ARCH-HEAVY'
  if (owner === 'web' && spec === '@aster/work-items')
    return /^apps\/web\/src\/(?:create|list|record|schedule|work)\.tsx$/.test(
      file,
    ) ||
      (types &&
        /^apps\/web\/src\/(?:record-parts\.tsx|server\/[a-z-]+\.ts)$/.test(
          file,
        ))
      ? undefined
      : 'ARCH-HEAVY'
  if (owner === 'ui') {
    if (spec === 'lucide-react') return
    if (
      file === 'packages/ui/src/foundations.tsx' &&
      spec === '@aster/tokens/reference'
    )
      return
    if (
      file === 'packages/ui/src/styles.css' &&
      spec === '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'
    )
      return
    if (spec.startsWith('@base-ui/react/') || spec === '@base-ui/react') return
    if (exceptions[file.split('/')[3].split('.')[0]]?.includes(spec)) return
  }
  if (types && owner === 'domain' && render.includes(spec)) return
  if (types && ['timeline', 'grid'].includes(owner) && model.includes(spec))
    return
  // The page loads these with the first composer, not before.
  if (
    !types &&
    /^packages\/editor\/src\/(?:index|composer|comment-composer|text-editor|bytes)\./.test(
      file,
    ) &&
    spec.startsWith('@tiptap/')
  )
    return 'ARCH-HEAVY'
  // Each part of the app has its own texts, and shares some with the others.
  if (
    ['web', 'domain', 'view'].includes(owner) &&
    spec === '@aster/i18n/' + textArea(file)
  )
    return
  if (matrix[owner]?.includes(spec)) return
  if (owner !== 'storybook' && heavy.test(spec)) return 'ARCH-HEAVY'
  if (spec.startsWith('@aster/') && spec.split('/').length > 2)
    return 'ARCH-DEEP'
  return 'ARCH-EDGE'
}

export function scan(file, text, receivers) {
  const source = parse(file, text)
  const { program, comments, report, diagnostics } = source
  const owner = layer(file)
  if (owner !== 'tooling') capabilities(source, owner, receivers)
  for (const comment of comments)
    if (
      /oxlint-disable|eslint-disable|@ts-(?:ignore|expect-error|nocheck)|@vite-ignore/.test(
        comment.value,
      )
    )
      report(comment, 'ARCH-SUPPRESSION', 'Remove the suppression')
  visit(program, (n) => {
    const dynamic = n.type === 'ImportExpression'
    if (
      dynamic ||
      ([
        'ImportDeclaration',
        'ExportNamedDeclaration',
        'ExportAllDeclaration',
        'TSImportType',
      ].includes(n.type) &&
        (n.source || n.argument))
    ) {
      const spec = (n.source ?? n.argument)?.value
      if (typeof spec !== 'string')
        return report(n, 'ARCH-DYNAMIC', 'Use a registered literal import')
      const id = edge(
        file,
        spec,
        dynamic,
        n.importKind === 'type' ||
          n.exportKind === 'type' ||
          n.type === 'TSImportType',
      )
      if (id)
        report(
          n,
          id,
          id === 'ARCH-LUCIDE'
            ? 'Import curated glyphs from @aster/ui/icons'
            : 'Import only approved entries: ' + spec,
        )
    }
    if (owner === 'tooling') return
    if (
      n.type === 'CallExpression' &&
      n.callee.type === 'MemberExpression' &&
      key(n.callee) === 'glob'
    )
      report(n, 'ARCH-DYNAMIC', 'Register individual literal imports')
    if (n.type === 'TSImportEqualsDeclaration')
      report(n, 'ARCH-DYNAMIC', 'Use ESM')
  })
  return diagnostics
}

export function aliases(file, text) {
  const { program, diagnostics, report } = parse(file, text)
  visit(program, (n) => {
    if (
      (n.type === 'Property' && key(n) === 'alias') ||
      (n.type === 'MemberExpression' && key(n) === 'alias')
    )
      report(n, 'ARCH-ALIAS', 'Resolve through package exports')
  })
  return diagnostics
}
