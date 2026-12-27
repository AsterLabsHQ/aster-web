import { projects, workspace } from './projects.mjs'
import assert from 'node:assert/strict'
import { isDeepStrictEqual } from 'node:util'
import { globSync } from 'node:fs'
import { parse } from 'yaml'
import { read, json, pnpm } from './run.mjs'
import * as browserPlan from './browser-plan.mjs'

const required = ['foundation', 'supply', 'browser']
const permissions = { contents: 'read' }
const concurrency = {
  group: 'ci-${{ github.event.pull_request.number || github.run_id }}',
  'cancel-in-progress': true,
}
const node = { NODE_OPTIONS: '--max-old-space-size=3072' }
const matrix =
  "${{ github.event_name == 'push' && github.ref_type == 'branch' && 'smoke' || 'full' }}"
const triggers = {
  pull_request: null,
  push: { branches: ['master'], tags: ['**'] },
  workflow_dispatch: null,
  schedule: [{ cron: '15 19 * * *' }],
}
const failure =
  '${{ always() && (' +
  required
    .map((name) => 'needs.' + name + ".result != 'success'")
    .join(' || ') +
  ') }}'
const common = 'checkout setup corepack install '
const sequences = {
  foundation:
    common +
    'chromium check:workspace tokens:check check:contract test:guards test:ui-policy check:arch check:ui-policy typecheck test:build-graph lint format:check check:unused test:unit test:ci-policy check:css check:i18n check:chunks test:components',
  browser:
    common + 'baselines browsers build build:storybook shard upload failures',
  gate: 'status ' + common + 'download ci:required',
  inventory: common + 'check:supply-chain upload',
}
const commands = {
  corepack: 'corepack enable',
  install: 'pnpm install --frozen-lockfile',
  chromium: 'pnpm exec playwright install --with-deps chromium --only-shell',
  browsers: 'pnpm exec playwright install chromium firefox webkit --only-shell',
  baselines: 'node tooling/ci.mjs baselines',
  status: 'exit 1',
  shard:
    'pnpm exec playwright test --update-snapshots=none --shard=${{ matrix.shard }}/' +
    browserPlan.shards.length,
}
const environments = {
  shard: { SHARD_OUTPUT: 'shards/${{ matrix.shard }}.json' },
  'ci:required': { REQUIRED_RESULTS: '${{ toJSON(needs) }}' },
}
const actions = {
  checkout: 'actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1',
  setup: 'actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce',
  upload: 'actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9',
  download:
    'actions/download-artifact@9000827ccba6bdab643e8b6fd33ac0654aef8333',
}
function validateStep(step, role, job, path) {
  if (role === 'failures') {
    assert(job === 'browser', 'CI_POLICY ' + path)
    compare(
      step,
      {
        if: 'failure()',
        uses: actions.upload,
        with: {
          'if-no-files-found': 'ignore',
          name: 'browser-failures-${{ matrix.shard }}',
          path: 'test-results/**/*.png\ntest-results/**/error-context.md\n',
          'retention-days': 7,
        },
      },
      path,
    )
    return
  }
  if (Object.hasOwn(actions, role)) {
    const options = {
      checkout: { 'persist-credentials': false },
      setup: { 'node-version-file': '.nvmrc', 'package-manager-cache': false },
      download: { pattern: 'shard-*', path: 'shards', 'merge-multiple': true },
      upload: {
        'if-no-files-found': 'error',
        ...(job === 'browser'
          ? { name: 'shard-${{ matrix.shard }}', path: 'shards/*.json' }
          : {
              name: 'inventory',
              path: 'artifacts/licenses.json\nartifacts/sbom.json\n',
            }),
      },
    }
    compare(step, { uses: actions[role], with: options[role] }, path)
    return
  }
  if (!commands[role])
    assert(
      Object.hasOwn(targets, role),
      'CI_SCRIPT package.json#/scripts/' + role,
    )
  const run = commands[role] ?? 'pnpm run ' + role
  compare(
    step,
    {
      run,
      ...(environments[role] ? { env: environments[role] } : {}),
      ...(role === 'status' ? { if: failure } : {}),
    },
    path,
  )
}
const jobs = {
  ci: [...required, 'gate'],
  security: ['inventory'],
}
const controls = {
  gate: {
    if: 'always()',
    needs: required,
    name: 'CI Gate (Required Status Check)',
  },
  browser: {
    strategy: { 'fail-fast': false, matrix: { shard: browserPlan.shards } },
  },
  inventory: { env: node },
}
const targets = json('tooling/commands.json')
const environment = {
  ...node,
  STORYBOOK_DISABLE_TELEMETRY: '1',
  TURBO_TELEMETRY_DISABLED: '1',
  MATRIX: matrix,
}
const reusable = {
  supply: './.github/workflows/security.yml',
}
function validate(input) {
  compare(input.hooks, false, 'pnpm-workspace.yaml#/enablePrePostScripts')
  for (const path of projects)
    compare(
      input.scripts[path],
      approved[path] ?? {},
      (path === '.' ? '' : path + '/') + 'package.json#/scripts',
    )
  compare(input.turbo, reviewed, 'turbo.json#')
  for (const [name, names] of Object.entries(jobs)) {
    const { jobs: actual, name: title, on, env, ...top } = input[name]
    const file = name + '.yml#'
    assert(typeof title === 'string' && title.trim(), 'CI_NAME ' + file)
    compare(
      top,
      name === 'ci' ? { permissions, concurrency } : { permissions },
      file,
    )
    compare(
      on,
      name === 'ci' ? triggers : { workflow_call: null },
      file + '/on',
    )
    compare(env, name === 'ci' ? environment : undefined, file + '/env')
    compare(Object.keys(actual).sort(), names.toSorted(), file + '/jobs')
    for (const job of names) {
      const path = file + '/jobs/' + job
      if (reusable[job]) {
        compare(actual[job], { uses: reusable[job] }, path)
        continue
      }
      const { steps: sequence, ...options } = actual[job]
      const windows = job === 'browser' || job === 'gate'
      const runner = windows ? 'windows-2025' : 'ubuntu-24.04'
      compare(options, { 'runs-on': runner, ...controls[job] }, path)
      const roles = sequences[job].split(' ')
      for (let i = 0; i < Math.max(roles.length, sequence.length); i++) {
        const at = path + '/steps/' + i
        if (!sequence[i] || !roles[i]) compare(sequence[i], roles[i], at)
        validateStep(sequence[i], roles[i], job, at)
      }
    }
  }
}
function compare(value, expected, path) {
  if (isDeepStrictEqual(value, expected)) return
  if (
    value &&
    expected &&
    typeof value === 'object' &&
    typeof expected === 'object' &&
    Array.isArray(value) === Array.isArray(expected)
  ) {
    for (const key of new Set([
      ...Object.keys(expected),
      ...Object.keys(value),
    ]))
      compare(value[key], expected[key], path + '/' + key)
  }
  const rule = [
    ['SCRIPT', 'package.json#'],
    ['TRIGGER', '/on/'],
    ['ACTION', '/uses'],
    ['MATRIX', 'MATRIX'],
    ['POLICY', ''],
  ].find(([, key]) => path.includes(key))
  throw Error('CI_' + rule[0] + ' ' + path)
}
const files = globSync('.github/workflows/*.{yml,yaml}')
  .map((f) => f.replaceAll('\\', '/'))
  .sort()
assert.deepEqual(
  files,
  Object.keys(jobs).map((name) => '.github/workflows/' + name + '.yml'),
  'CI_FILES workflows',
)
const actual = Object.fromEntries(
  Object.keys(jobs).map((name) => [
    name,
    parse(read('.github/workflows/' + name + '.yml')),
  ]),
)
const approved = {
  '.': targets,
  'apps/web': { build: 'vite build' },
  'apps/storybook': { build: 'storybook build --quiet --disable-telemetry' },
}
const reviewed = {
  $schema: 'https://turbo.build/schema.json',
  globalDependencies:
    'pnpm-workspace.yaml tsconfig*.json packages/*/src/** domains/*/src/** apps/*/src/** tooling/budgets.json tooling/deps/**'.split(
      ' ',
    ),
  tasks: {
    build: {
      dependsOn: ['^build'],
      outputs: ['dist/**', 'storybook-static/**'],
      env: ['NODE_ENV'],
      passThroughEnv:
        'NODE_OPTIONS STORYBOOK_DISABLE_TELEMETRY RAYON_NUM_THREADS GOMAXPROCS'.split(
          ' ',
        ),
    },
  },
}

actual.turbo = json('turbo.json')
actual.hooks = workspace.enablePrePostScripts
actual.scripts = Object.fromEntries(
  projects.map((path) => {
    const { scripts = {} } = json(path + '/package.json')
    return [path, scripts]
  }),
)
const dependencies = {
  web: [
    'i18n',
    'identity',
    'inbox',
    'metrics',
    'organization',
    'panoramas',
    'platform',
    'project-settings',
    'search',
    'spaces',
    'transport',
    'ui',
    'work-items',
  ],
  storybook: [
    'i18n',
    'ui',
    'grid',
    'timeline',
    'board',
    'calendar',
    'node-flow',
    'view-query',
    'markdown',
    'editor',
    'identity',
    'work-items',
  ],
  'work-items': [
    'i18n',
    'platform',
    'ui',
    'grid',
    'timeline',
    'board',
    'calendar',
    'node-flow',
    'view-query',
    'markdown',
    'editor',
  ],
  'node-flow': ['tokens', 'ui'],
  board: ['grid', 'tokens', 'ui'],
  calendar: ['grid', 'tokens', 'ui'],
  grid: ['tokens', 'ui'],
  'view-query': ['ui'],
  markdown: ['ui'],
  editor: ['markdown', 'ui'],
  timeline: ['grid', 'tokens', 'ui'],
  identity: ['i18n', 'platform', 'ui'],
  inbox: ['i18n', 'platform', 'ui'],
  metrics: ['i18n', 'platform', 'ui', 'view-query'],
  organization: ['i18n', 'platform', 'ui'],
  panoramas: ['grid', 'i18n', 'platform', 'ui', 'view-query'],
  'project-settings': ['i18n', 'node-flow', 'platform', 'ui'],
  search: ['i18n', 'platform', 'ui'],
  spaces: ['i18n', 'platform', 'ui'],
  ui: ['tokens'],
}
function graph(tasks, root, paths = projects) {
  const expected = new Set([root])
  const name = (id) => '@aster/' + id + '#build'
  for (const id of expected) {
    const deps = (dependencies[id] ?? []).filter(
      (dep) =>
        id !== 'storybook' ||
        ![
          'grid',
          'timeline',
          'board',
          'calendar',
          'node-flow',
          'view-query',
          'markdown',
          'editor',
          'identity',
          'work-items',
        ].includes(dep) ||
        paths.some((path) => path.endsWith('/' + dep)),
    )
    for (const dep of deps) expected.add(dep)
    const task = tasks.find((t) => t.taskId === name(id))
    const at = 'turbo.json#/tasks/' + name(id)
    const command = approved['apps/' + id]?.build ?? '<NONEXISTENT>'
    compare(task?.command, command, at + '/command')
    compare(
      task.dependencies.toSorted(),
      deps.map(name).sort(),
      at + '/dependencies',
    )
  }
  const ids = tasks.map((t) => t.taskId).sort()
  compare(ids, [...expected].map(name).sort(), 'turbo.json#/tasks')
}
function gate(results) {
  for (const name of required)
    assert(results[name]?.result === 'success', 'CI_STATUS ' + name)
}
validate(actual)
const mode = process.argv[2]
if (mode === 'test') {
  const build = (id) => '@aster/' + id + '#build'
  const task = (id, ...deps) => ({
    taskId: build(id),
    command: approved['apps/' + id]?.build ?? '<NONEXISTENT>',
    dependencies: deps.map(build),
  })
  const render = [
    task('i18n'),
    task('tokens'),
    task('ui', 'tokens'),
    task('grid', 'ui', 'tokens'),
  ]
  const paths = ['packages/grid']
  for (const owner of [
    'grid',
    'timeline',
    'board',
    'calendar',
    'node-flow',
    'view-query',
    'markdown',
    'editor',
    'work-items',
    'identity',
  ]) {
    if (owner === 'identity') {
      paths.push('domains/identity')
      render.push(task(owner, 'i18n', 'platform', 'ui'))
    }
    if (owner === 'work-items') {
      paths.push('domains/work-items')
      render.push(
        task('platform'),
        task(
          owner,
          'i18n',
          'platform',
          'ui',
          ...paths.slice(0, -1).map((path) => path.split('/')[1]),
        ),
      )
    }
    if (['timeline', 'board', 'calendar'].includes(owner)) {
      paths.push('packages/' + owner)
      render.push(task(owner, 'ui', 'tokens', 'grid'))
    }
    if (owner === 'node-flow') {
      paths.push('packages/node-flow')
      render.push(task(owner, 'ui', 'tokens'))
    }
    if (owner === 'view-query' || owner === 'markdown') {
      paths.push('packages/' + owner)
      render.push(task(owner, 'ui'))
    }
    if (owner === 'editor') {
      paths.push('packages/editor')
      render.push(task(owner, 'markdown', 'ui'))
    }
    const storybook = task(
      'storybook',
      'i18n',
      'ui',
      ...paths.map((path) => path.split('/')[1]),
    )
    const check = () => graph([...render, storybook], 'storybook', paths)
    check()
    storybook.dependencies.pop()
    assert.throws(
      check,
      /CI_POLICY turbo.json#\/tasks\/@aster\/storybook#build\/dependencies/,
    )
  }
  for (const invocation of Object.values(targets).filter((t) =>
    t.startsWith('turbo run '),
  )) {
    const args = invocation.split(' ')
    const root = args.find((arg) => arg.startsWith('--filter=')).split('/')[1]
    const { tasks } = JSON.parse(pnpm(['exec', ...args, '--dry=json']))
    graph(tasks, root)
    for (const task of tasks) {
      const candidate = structuredClone(tasks)
      const changed = candidate.find((t) => t.taskId === task.taskId)
      const at = 'CI_POLICY turbo.json#/tasks/' + task.taskId
      changed.dependencies.push('zz#unexpected')
      assert.throws(() => graph(candidate, root), {
        message: at + '/dependencies/' + task.dependencies.length,
      })
      changed.dependencies.pop()
      changed.command = 'echo unexpected'
      assert.throws(() => graph(candidate, root), {
        message: at + '/command',
      })
    }
    assert.throws(() => graph([...tasks, { taskId: 'zz#postbuild' }], root), {
      message: 'CI_POLICY turbo.json#/tasks/' + tasks.length,
    })
  }
  const green = Object.fromEntries(
    required.map((name) => [name, { result: 'success' }]),
  )
  gate(green)
  for (const name of required)
    for (const result of ['failure', 'skipped', 'cancelled'])
      assert.throws(
        () => gate({ ...green, [name]: { result } }),
        (e) => e.message === 'CI_STATUS ' + name,
      )
  function reject(change, message) {
    const candidate = structuredClone(actual)
    validate(candidate)
    change(candidate)
    assert.throws(() => validate(candidate), { message })
  }
  for (const key of Object.keys(actual.ci.on))
    reject(
      ({ ci }) => Reflect.deleteProperty(ci.on, key),
      'CI_TRIGGER ci.yml#/on/' + key,
    )
  const mutations = json('tooling/fixtures/ci.json')
  assert.equal(mutations.length, 21)
  for (const [rule, field, value] of mutations) {
    const [file, ...keys] = field.split('/')
    const message = rule + ' ' + file + '.yml#/' + keys.join('/')
    const last = keys.pop()
    reject((input) => {
      const parent = keys.reduce((obj, key) => obj[key], input[file])
      if (value === undefined) Reflect.deleteProperty(parent, last)
      else parent[last] = value
    }, message)
  }
  const reordered = structuredClone(actual)
  reordered.ci.jobs = Object.fromEntries(
    Object.entries(actual.ci.jobs).reverse(),
  )
  reordered.ci.jobs.browser.steps[10] = {
    if: 'failure()',
    uses: actions.upload,
    with: {
      name: 'browser-failures-${{ matrix.shard }}',
      path: 'test-results/**/*.png\ntest-results/**/error-context.md\n',
      'retention-days': 7,
      'if-no-files-found': 'ignore',
    },
  }
  validate(reordered)
  for (const path of projects) {
    const prefix = path === '.' ? '' : path + '/'
    const extras =
      'build postbuild prebuild prelint prepare pretest:unit postbuild:storybook postdev other'.split(
        ' ',
      )
    for (const key of new Set([
      ...Object.keys(actual.scripts[path]),
      ...extras,
    ]))
      reject(
        (input) => Reflect.set(input.scripts[path], key, 'echo ok'),
        'CI_SCRIPT ' + prefix + 'package.json#/scripts/' + key,
      )
  }
  reject(
    (input) => input.turbo.globalDependencies.splice(2, 1),
    'CI_POLICY turbo.json#/globalDependencies/2',
  )
  for (const key of ['outputs', 'dependsOn']) {
    const last = actual.turbo.tasks.build[key].length - 1
    const message = 'CI_POLICY turbo.json#/tasks/build/' + key + '/' + last
    reject((input) => input.turbo.tasks.build[key].pop(), message)
  }
  for (const hooks of [true, undefined])
    reject((input) => {
      input.hooks = hooks
    }, 'CI_POLICY pnpm-workspace.yaml#/enablePrePostScripts')
  browserPlan.fixtures()
  console.log(
    'Workflow triggers, actions, permissions, reports and shard fixtures passed',
  )
} else if (mode === 'baselines') browserPlan.preflight()
else if (mode === 'shards')
  browserPlan.verifyShards('.work/local-shards', process.env.MATRIX)
else if (mode === 'required') {
  gate(JSON.parse(process.env.REQUIRED_RESULTS ?? '{}'))
  const matrix = browserPlan.eventMatrix(
    process.env.GITHUB_EVENT_NAME,
    process.env.GITHUB_REF_TYPE,
  )
  assert.equal(process.env.MATRIX, matrix, 'CI_MATRIX event')
  browserPlan.preflight()
  browserPlan.verifyShards('shards', matrix)
} else throw Error('Unknown CI command')
