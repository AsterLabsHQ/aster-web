import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import * as contract from './artifact.mjs'
import { json } from './bundle.mjs'
import { generate } from './sdk.mjs'
import { fail } from './schema.mjs'

const policy = 'contracts/core/'
const sdk = 'packages/api-core/src/generated'
const read = (file) => (existsSync(file) ? readFileSync(file) : undefined)
const local = (name) => read(policy + name)
const load = (directory, settings) =>
  contract.validateArtifact((name) =>
    ['lock.json', 'operations.json'].includes(name)
      ? settings(name)
      : directory && read(join(directory, name)),
  )
const acknowledgements = (reader) =>
  json(reader, 'acknowledgements.json', z.array(z.unknown()))

async function real(directory, previousDirectory) {
  const { compareBase, checkAcknowledgements } = contract
  const artifact = await load(directory, local)
  const sha = process.env.CONTRACT_BASE_SHA
  if (
    (process.env.GITHUB_ACTIONS || sha !== undefined) &&
    !/^(?!0{40})[0-9a-f]{40}$/.test(sha)
  )
    fail('BASE', 'CONTRACT_BASE_SHA', 'Expected a full Git commit')
  const base = sha ?? 'HEAD'
  const git = (...args) =>
    execFileSync('git', args, { maxBuffer: 64 * 1024 * 1024 })
  const prior = (name) => git('show', base + ':' + policy + name)
  const actual = acknowledgements(local)
  let required
  const initial = !git('ls-tree', base, '--', policy + 'lock.json').length
  if (
    process.env.GITHUB_ACTIONS &&
    (sha === process.env.GITHUB_SHA ||
      process.env.CONTRACT_BASE_MODE !== (initial ? 'initial' : 'compare'))
  )
    fail('BASE', 'CONTRACT_BASE_MODE', 'Check the comparison commit')
  if (
    initial &&
    git(
      'log',
      '--full-history',
      '-1',
      '--format=%H',
      base,
      '--',
      policy + 'lock.json',
    ).length
  )
    fail('BASE', 'lock.json', 'Missing historical pin')
  if (initial) required = compareBase(null, artifact)
  else if (
    json(prior, 'lock.json', z.object({ digest: z.string() })).digest ===
    artifact.pin.digest
  ) {
    required = acknowledgements(prior)
    const published = compareBase(null, artifact)
    checkAcknowledgements(published, actual.slice(0, published.length))
  } else required = compareBase(await load(previousDirectory, prior), artifact)
  checkAcknowledgements(required, actual)
  const { pin, meta, browser, registry, browserEvents, events, permissions } =
    artifact
  console.log(
    pin.digest,
    meta.commit,
    `Browser operations ${Object.keys(browser).length}/${Object.keys(registry).length},`,
    `events ${browserEvents.length}/${events.events.length} (v${events.version}),`,
    `${permissions.length} permissions`,
  )
  return artifact
}

async function main(command, ...args) {
  if (command === 'fixtures') {
    const { fixtures } = await import('./fixtures.mjs')
    return fixtures()
  }
  if (!['real', 'generate', 'drift'].includes(command))
    throw new Error('Expected fixtures, real, generate or drift')
  const artifact = await real(...args)
  if (command !== 'real') await generate(artifact, sdk, command)
  console.log('Contract ' + command + ' passed')
}

try {
  await main(...process.argv.slice(2))
} catch (error) {
  console.error('Contract snapshot failed strict validation:', error.message)
  process.exitCode = 1
}
