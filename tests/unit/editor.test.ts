import { expect, it } from 'vitest'
import {
  fromDocument,
  schema,
  toDocument,
} from '../../packages/editor/src/index'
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
      const back = write(fromDocument(document.toJSON()))
      expect(seen(parse(back)), markdown).toEqual(seen(parse(markdown)))
    }
  },
)
