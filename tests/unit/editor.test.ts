import { expect, it } from 'vitest'
import { fromDocument, toDocument } from '../../packages/editor/src/document'
import { schema } from '../../packages/editor/src/schema'
import { parse, write } from '../../packages/markdown/src/index'
import { makeGenerator, seen } from './markdown-trees'

it.each(Array.from({ length: 18 }, (_, n) => n + 1))(
  'keeps every comment in the editor (seed %i)',
  (seed) => {
    const next = makeGenerator(seed)
    for (let i = 0; i < 50; i++) {
      const markdown = write(next())
      const document = schema.nodeFromJSON(toDocument(parse(markdown)))
      document.check()
      const back = write(
        fromDocument(document.toJSON() as Parameters<typeof fromDocument>[0]),
      )
      expect(seen(parse(back)), markdown).toEqual(seen(parse(markdown)))
    }
  },
)
