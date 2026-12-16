import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'yaml'
import { build } from 'vite'
import { moduleSource } from './standalone.mjs'
import { generate, temporary } from './sdk.mjs'
import { sample } from './fixtures.mjs'

if (process.argv[2] === 'error') {
  const { Error: schema } = parse(
    readFileSync('tests/contracts/openapi.yaml', 'utf8'),
  ).components.schemas
  process.stdout.write(moduleSource(schema))
} else {
  await temporary(async (directory) => {
    await generate(await sample(), directory)
    const input = join(directory, 'probe.js')
    writeFileSync(
      input,
      `import {events} from './operations'
   import {validate as request} from './input0.mjs'
   import {validate as response} from './output0.mjs'
   import {validate as error} from './error.mjs'
   const data={when:'2026-01-01T00:00:00Z',distinct:[{a:1},{a:2}]}
   document.documentElement.dataset.validators=JSON.stringify([
    request(data),response(data),error({code:'x',message:'value'}),events.ping({...data,future:true}),
    request({...data,future:true}),response({when:'2026-02-30T00:00:00Z'}),error({code:1})
   ])`,
    )
    const { output } = await build({
      configFile: false,
      logLevel: 'error',
      build: { write: false, rolldownOptions: { input } },
    })
    if (output.length !== 1) throw Error('Unexpected probe assets')
    process.stdout.write(output[0].code)
  })
}
