import { moduleSource, resolveSchema } from './standalone.mjs'
import * as fs from 'node:fs'
import { join } from 'node:path'
import openapiTS, { astToString } from 'openapi-typescript'
import { fail } from './schema.mjs'
import { compare } from './bundle.mjs'

export async function temporary(action) {
  const parent = join(import.meta.dirname, 'node_modules', '.cache')
  fs.mkdirSync(parent, { recursive: true })
  const directory = fs.mkdtempSync(join(parent, 'contract-'))
  try {
    return await action(directory)
  } finally {
    fs.rmSync(directory, { recursive: true, force: true })
  }
}

async function sdkFiles({ api, browser, browserEvents }) {
  const entries = Object.entries(browser).sort(([a], [b]) => compare(a, b))
  const paths = Object.create(null),
    schemas = Object.create(null)
  const files = new Map()
  const imports = [],
    methods = [],
    registry = []
  function emit(id, schema, request = false) {
    const file = id + '.mjs'
    files.set(file, moduleSource(schema, request))
    if (!entries.length) return
    const strip = 'export declare function strip(value:unknown):unknown\n'
    files.set(
      id + '.d.mts',
      `export declare const validate: import('@aster/transport').Validator\n${request ? '' : strip}`,
    )
    imports.push('import * as ' + id + " from './" + file + "'")
  }
  const catalog = browserEvents.map(({ name, dataSchema }, i) => {
    const id = 'event' + i
    emit(id, resolveSchema(dataSchema, dataSchema))
    return '[' + JSON.stringify(name) + ']:decode(' + id + ')'
  })
  if (!entries.length) return files
  emit('error', resolveSchema(api.components.schemas.Error, api))
  for (const [i, [name, { request, schema, ...policy }]] of entries.entries()) {
    const id = JSON.stringify(name),
      verb = policy.method.toLowerCase(),
      path = policy.path
    const endpoint = api.paths[path][verb]
    paths[path] ??= {}
    paths[path][verb] = {
      ...endpoint,
      responses: { 200: endpoint.responses[200] },
    }
    const post = verb === 'post'
    emit('input' + i, post ? resolveSchema(request, api, schemas) : false, true)
    emit('output' + i, resolveSchema(schema, api, schemas))
    const type = 'paths[' + JSON.stringify(path) + "]['" + verb + "']"
    const input = post
      ? `body: ${type}['requestBody']['content']['application/json'], idempotencyKey:string, `
      : ''
    registry.push(`registry.set(${id},{...${JSON.stringify(policy)},validateBody(body){
     ${post ? "if(body===undefined)throw new ContractViolationError('SDK_REQUEST','')" : 'if(body===undefined)return true'}
     validateContract(input${i}.validate,body,'SDK_REQUEST')
     return true
   },decode:decode(output${i})})`)
    methods.push(`[${id}]: async (${input}signal?:AbortSignal) => {
     const result=await dispatch(${id},{${post ? 'body,idempotencyKey,' : ''}...(signal?{signal}:{})})
     if(result.state!=='confirmed')throw new Error('SDK_STATUS')
     return result.value as Success<${type}>
   }`)
  }
  const filtered = {
    openapi: api.openapi,
    info: { title: 'Browser', version: api.info.version },
    paths,
    components: { schemas },
  }
  files.set(
    'schema.d.ts',
    astToString(
      await openapiTS(structuredClone(filtered), { alphabetize: true }),
    ).replaceAll('\r\n', '\n'),
  )
  imports.push(`import type { FetchResponse } from 'openapi-fetch'
import type { paths } from './schema'
type Success<T extends Record<string | number, unknown>> = Exclude<FetchResponse<T, {}, 'application/json'>['data'], undefined>`)
  files.set(
    'operations.ts',
    `import {createTransport,validateContract,ContractDriftError,ContractViolationError,type Operation} from '@aster/transport'
${imports.join('\n')}
function decode(module:typeof error,message:'SDK_RESPONSE'|'TRANSPORT_ERROR'='SDK_RESPONSE'){
 return (value:unknown)=>{
   const valid=module.validate(value)
   const pointer=module.validate.errors?.[0]?.instancePath ?? ''
   const projected=module.strip(value)
   if(valid)validateContract(module.validate,projected,message)
   else if(module.validate(projected))throw new ContractDriftError(pointer)
   else throw new ContractViolationError(message,pointer)
   return projected
 }
}
const decodeError=decode(error,'TRANSPORT_ERROR')
export const events={${catalog.join(',')}}
const registry=new Map<string,Operation>()
${registry.join('\n')}
export function createSdk(csrf:()=>string|undefined){
 const dispatch=createTransport(registry,csrf,value=>{decodeError(value);return true})
 return {${methods.join(',\n')}}
}
`,
  )
  return files
}

export async function generate(artifact, directory, mode = 'generate') {
  const files = await sdkFiles(artifact)
  const actual = fs.lstatSync(directory, { throwIfNoEntry: false })
  if (!files.size) {
    if (actual) fail('SDK-FILES', 'generated/', 'Remove the SDK directory')
    return
  }
  if (!actual && mode === 'generate')
    fs.mkdirSync(directory, { recursive: true })
  else if (!actual?.isDirectory())
    fail('SDK-FILES', 'generated/', 'Generate the SDK first')
  for (const entry of fs.readdirSync(directory, { withFileTypes: true }))
    if (!entry.isFile() || !files.has(entry.name))
      fail('SDK-FILES', entry.name, 'Remove unapproved files')
  for (const [name, text] of files) {
    const path = join(directory, name)
    if (mode === 'generate') fs.writeFileSync(path, text)
    else if (!fs.existsSync(path))
      fail('SDK-FILES', name, 'Generate the SDK first')
    else if (!fs.readFileSync(path).equals(Buffer.from(text)))
      fail('SDK-BYTES', name, 'Regenerate the SDK')
  }
}
