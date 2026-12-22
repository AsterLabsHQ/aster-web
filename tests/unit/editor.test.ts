import { expect, it } from 'vitest'
import {
  fromDocument,
  schema,
  toDocument,
} from '../../packages/editor/src/index'
import { parse, write } from '../../packages/markdown/src/index'
import { makeGenerator, seen } from './markdown-trees'

it.each([1, 2, 3, 4, 5, 6])(
  'keeps every comment in the editor (seed %i)',
  (seed) => {
    const next = makeGenerator(seed)
    for (let i = 0; i < 150; i++) {
      const markdown = write(next())
      const document = schema.nodeFromJSON(toDocument(parse(markdown)))
      document.check()
      const back = write(fromDocument(document.toJSON()))
      expect(seen(parse(back)), markdown).toEqual(seen(parse(markdown)))
    }
  },
)
