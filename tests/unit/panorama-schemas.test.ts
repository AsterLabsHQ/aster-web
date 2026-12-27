import { queryScope } from '@aster/platform'
import { expect, it, vi } from 'vitest'
import { schemaReading } from '../../domains/panoramas/src/data/readings'
import { typesById } from '../../domains/panoramas/src/data/schemas'
import { answerQueries } from '../../packages/platform/src/answers'

it('shares raw schemas with the editor and resolves a type in its own project', async () => {
  const scope = queryScope(
    {
      tenantId: 'north',
      memberId: 'maya',
      name: 'Maya',
      tenantAdmin: false,
    },
    1,
  )
  const story = { id: 'story', name: 'Story', isTask: false, fields: [] }
  const task = { ...story, isTask: true }
  const schema = vi.fn((id: string) =>
    Promise.resolve({ types: [id === 'apollo' ? story : task] }),
  )
  const group = { concurrency: 4 }
  function read(...ids: string[]) {
    const readings = ids.map((id) => schemaReading({ schema }, id))
    const queries = answerQueries(scope, group, readings, typesById)
    return Promise.all(queries.map((query) => scope.client.query(query)))
  }
  await read('apollo')
  const [voyager, apollo] = await read('voyager', 'apollo')
  expect(schema.mock.calls.map(([id]) => id)).toEqual(['apollo', 'voyager'])
  expect(apollo?.get('story')).toEqual(story)
  expect(voyager?.get('story')).toEqual(task)
  expect(
    scope.client.getQueryData(
      scope.key('metadata', 'panorama-schema', 'apollo'),
    ),
  ).toEqual({ types: [story] })
  scope.retire()()
})
