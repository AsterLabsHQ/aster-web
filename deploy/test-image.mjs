import { execFileSync, spawn, spawnSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'
import errors from './nginx/errors.js'
import { checkPermissions, headers as requiredHeaders } from './headers.mjs'
import { diagnosticLimit, exchange, parseResponse } from './probe.mjs'
const gateway = { code: 'gateway_error', message: 'Gateway error' }
const stale = { code: 'stale_revision', message: 'Conflict' }
const split = { ...stale, requestId: 'req', details: { source: 'split' } }
const conflict = '{"code":"stale_revision","message":"\u4e2d"}'
for (const [type, status, input, valid] of [
  ['application/problem+json', 409, conflict, true],
  ['application/json; charset=UTF-8', 409, conflict, true],
  ['application/json', 409, JSON.stringify(split), true],
  ['application/json', 409, JSON.stringify({ ...stale, extra: 1 }), true],
  ['application/json', 409, '{"code":"stale_revision"}', false],
  ['application/json', 409, JSON.stringify({ ...stale, code: 1 }), false],
  [
    'application/json',
    409,
    JSON.stringify({ ...stale, message: false }),
    false,
  ],
  ['application/json', 409, JSON.stringify({ ...stale, requestId: 1 }), false],
  ['application/json', 409, JSON.stringify({ ...stale, details: [] }), false],
  ['application/json', 409, JSON.stringify({ ...stale, details: null }), false],
  ['text/plain', 200, 'ok', true],
  ['text/html', 503, '<html>', false],
  ['application/json', 503, '<html>', false],
  ['application/json-text', 409, conflict, false],
  ['application/json', 409, conflict + 'bad', false],
  ['application/json', 503, '[]', false],
  [
    'application/json',
    503,
    Buffer.from([123, 34, 120, 34, 58, 34, 255, 34, 125]),
    false,
  ],
  ['application/json', 503, '', false],
  [
    'application/json',
    503,
    JSON.stringify({ ...stale, data: 'x'.repeat(65536) }),
    false,
  ],
]) {
  const output = []
  const r = {
    status,
    variables: {},
    rawVariables: { error_body: Buffer.alloc(0) },
    headersOut: {
      'Content-Type': type,
      'Content-Length': String(input.length),
    },
    sendBuffer: (chunk) => output.push(chunk),
  }
  errors.headers(r)
  const bytes = Buffer.from(input)
  errors.body(r, bytes.subarray(0, -3), { last: false })
  errors.body(r, bytes.subarray(-3), { last: true })
  assert.equal(
    Buffer.concat(output.map((chunk) => Buffer.from(chunk))).toString(),
    valid ? input : JSON.stringify(gateway),
    'IMAGE_ERROR_BODY errors.js',
  )
  if (status >= 400) assert(!('Content-Length' in r.headersOut))
}
console.log('API header and body filter fixtures passed')
const permissions = requiredHeaders['Permissions-Policy'].split(', ')
checkPermissions(permissions.join(', '))
for (const item of permissions) {
  const feature = item.split('=')[0]
  for (const changed of [
    permissions.filter((entry) => entry !== item),
    [...permissions, item],
    permissions.map((entry) => (entry === item ? feature + '=(self)' : entry)),
  ])
    assert.throws(() => checkPermissions(changed.join(', ')), {
      message: 'IMAGE_PERMISSION headers.conf ' + feature,
    })
}
const input = 'GET / HTTP/1.0\r\nConnection: close\r\n\r\n'
const sample =
  'HTTP/1.0 504 Gateway Timeout\r\nContent-Length: 6\r\n\r\na\r\n\r\nb'
assert.throws(() => parseResponse(Buffer.alloc(0)), /IMAGE_EMPTY/)
assert.throws(
  () => parseResponse(Buffer.from('HTTP/1.0 504 ')),
  /IMAGE_TRUNCATED headers/,
)
assert.throws(
  () => parseResponse(Buffer.from(sample.slice(0, -1))),
  /IMAGE_TRUNCATED body/,
)
const peer = (script) => spawn(process.execPath, ['-e', script])
const responder = peer(`
  process.stdin.once('data', () => process.stdout.write(${JSON.stringify(sample.slice(0, -1))}))
  process.stdin.once('end', () => process.stdout.write('b'))
`)
const response = exchange(responder, input, performance.now() + 6000)
assert.equal(responder.stdin.writableEnded, false)
assert.deepEqual(await response, {
  code: 504,
  headers: sample.slice(0, -10),
  body: 'a\r\n\r\nb',
})
const partial = peer(`
  process.stdin.once('data', () => {
    process.stderr.write('x'.repeat(${diagnosticLimit + 1}))
    process.stdout.write('HTTP/1.0 200')
  })
`)
const captured = {}
await assert.rejects(
  exchange(partial, input, performance.now() + 6000, captured),
  /IMAGE_TRUNCATED headers/,
)
assert.equal(captured.stdout.toString(), 'HTTP/1.0 200')
assert.equal(captured.stderr.toString(), 'x'.repeat(diagnosticLimit))
const hanging = peer('process.stdin.resume()')
await assert.rejects(exchange(hanging, input, performance.now() + 100), {
  message: 'IMAGE_TIMEOUT',
})
assert(hanging.killed && (hanging.signalCode || hanging.exitCode !== null))
console.log(
  'HTTP deadline, response framing and',
  permissions.length,
  'permission policies verified',
)
const template = readFileSync('deploy/nginx/default.conf.template', 'utf8')
function forwarded(source) {
  assert.match(
    source,
    /^\s*proxy_set_header X-Forwarded-For \$remote_addr;\s*$/m,
    'IMAGE_XFF default.conf.template',
  )
}
forwarded(template)
assert.throws(
  () =>
    forwarded(
      template.replace(
        'X-Forwarded-For $remote_addr',
        'X-Forwarded-For $proxy_add_x_forwarded_for',
      ),
    ),
  /IMAGE_XFF/,
)
if (process.argv[2] === 'filters') process.exit(0)
const docker = (...args) =>
  execFileSync('docker', args, { encoding: 'utf8', timeout: 15000 }).trim()
function printStreams(label, output) {
  for (const stream of ['stdout', 'stderr']) {
    const bytes = output[stream]
    if (!bytes) continue
    const text = bytes.subarray(0, diagnosticLimit).toString()
    console.error(label, stream, bytes.length, 'bytes', JSON.stringify(text))
  }
}
function bestEffort(action) {
  try {
    action()
  } catch (error) {
    console.error(error.message.slice(0, diagnosticLimit))
  }
}
function dockerDiagnostics(...args) {
  bestEffort(() => {
    const result = spawnSync('docker', args, {
      timeout: 5000,
      killSignal: 'SIGKILL',
      maxBuffer: 65536,
    })
    printStreams('docker ' + args[0], result)
    if (result.error) throw result.error
  })
}
const image = docker(
  'image',
  'inspect',
  '--format',
  '{{.Id}}',
  'aster-web:smoke',
)
for (const origin of [
  'http://host/path',
  'http://host\nother',
  'https://user@host',
  'http://test:65536',
  'http://test;',
]) {
  assert.throws(
    () =>
      docker(
        'run',
        '--network',
        'none',
        '--rm',
        '-e',
        'ASTER_DEPLOYMENT=cloud',
        '-e',
        'ASTER_LOCALE=en',
        '-e',
        'ASTER_API_UPSTREAM=' + origin,
        image,
      ),
    (error) => error.status === 64,
  )
}
for (const [deployment, locale] of [
  ['cloud', 'en'],
  ['private', 'zh-CN'],
]) {
  const id = docker(
    'run',
    '--network',
    'none',
    '-d',
    '-e',
    'ASTER_DEPLOYMENT=' + deployment,
    '-e',
    'ASTER_LOCALE=' + locale,
    '-e',
    'ASTER_API_UPSTREAM=http://127.0.0.1:9080',
    '-v',
    resolve('deploy/smoke.conf') + ':/etc/nginx/extra/smoke.conf:ro',
    '-v',
    resolve('deploy/smoke.js') + ':/etc/nginx/extra/smoke.js:ro',
    image,
  )
  let lastRequest
  let removing = false
  const remove = () => docker('rm', '-f', id)
  try {
    assert.notEqual(docker('exec', id, 'id', '-u'), '0')
    async function request(path, status = 200, mode = 'navigate', extra = []) {
      const deadline = performance.now() + 6000
      const input = [
        'GET ' + path + ' HTTP/1.0',
        'Host: localhost',
        ...extra,
        'Accept: text/html',
        'Sec-Fetch-Mode: ' + mode,
        'X-Forwarded-For: 192.0.2.5',
        'Connection: close',
        '',
        '',
      ].join('\r\n')
      let result
      while (!result) {
        lastRequest = { path }
        const child = spawn('docker', [
          'exec',
          '-i',
          id,
          'nc',
          '-vv',
          '127.0.0.1',
          '8080',
        ])
        try {
          result = await exchange(child, input, deadline, lastRequest)
        } catch (error) {
          if (
            path === '/healthz' &&
            performance.now() < deadline &&
            /^IMAGE_CLIENT 1 .*connection refused/i.test(error.message)
          )
            continue
          throw error
        }
      }
      const { code, headers, body } = result
      assert.equal(code, status, path + ' ' + headers)
      for (const [name, value] of Object.entries({
        ...requiredHeaders,
        'Cache-Control':
          path.startsWith('/assets/') && [200, 206, 304].includes(status)
            ? 'public, max-age=31536000, immutable'
            : 'no-store',
      })) {
        assert.deepEqual(
          headers
            .split('\r\n')
            .filter((line) =>
              line.toLowerCase().startsWith(name.toLowerCase() + ':'),
            )
            .map((line) => line.slice(name.length + 1).trim()),
          [value],
          path + ' ' + name,
        )
      }
      return body
    }
    assert.deepEqual(JSON.parse(await request('/healthz')), { status: 'ok' })
    assert.deepEqual(JSON.parse(await request('/runtime-config.json')), {
      deployment,
      locale,
    })
    const html = await request('/s/a/p/b/v/c')
    assert.match(html, /<!doctype html>/i)
    const asset = html.match(/src="(\/assets\/[^"]+.js)"/)[1]
    await request(asset)
    await request(asset, 206, 'navigate', ['Range: bytes=0-15'])
    await request(asset, 304, 'navigate', ['If-None-Match: *'])
    await request('/index.html', 304, 'navigate', ['If-None-Match: *'])
    await request('/assets/missing-12345678.js', 404)
    await request('/missing.css', 404)
    await request('/not-a-page', 404, 'cors')
    assert.equal(JSON.parse(await request('/open/echo')).peer, '127.0.0.1')
    assert.deepEqual(JSON.parse(await request('/api/error', 409)), stale)
    assert.deepEqual(JSON.parse(await request('/api/chunks', 409)), split)
    for (const [path, status] of [
      ['html', 503],
      ['bad-error', 503],
      ['mislabeled', 503],
      ['bad-type', 503],
      ['disconnect', 502],
      ['timeout', 504],
    ])
      assert.deepEqual(
        JSON.parse(await request('/api/' + path, status)),
        gateway,
      )
    console.log(deployment, locale, image)
    removing = true
    remove()
  } catch (error) {
    if (!removing && lastRequest)
      bestEffort(() => printStreams(lastRequest.path + ' nc', lastRequest))
    dockerDiagnostics('logs', id)
    dockerDiagnostics('inspect', '--format', '{{json .State}}', id)
    if (!removing) bestEffort(remove)
    throw error
  }
}
