import assert from 'node:assert/strict'
import { json } from './run.mjs'

// Each valid source is paired with mutations marked at every expected UTF-16 offset.
export function checkPairs(name, expected, scan) {
  let count = 0
  for (const [file, { setup = '', prefix = '', ...rules }] of Object.entries(
    json('tooling/fixtures/' + name + '.json'),
  )) {
    const line = prefix.split('\n').length
    assert.ok(Object.keys(rules).length, file)
    for (const [sample, mutations] of Object.entries(rules)) {
      const [id, ok] = sample.split(/ (.*)/s)
      assert.deepEqual(scan(file, prefix + setup + ok), [], ok)
      for (const text of [mutations].flat()) {
        const columns = Array.from(
          text.matchAll(/\^/g),
          (m, i) => m.index - i + 1,
        )
        const bad = text.replaceAll('^', '')
        assert.ok(ok && bad && columns.length, id)
        const actual = scan(file, prefix + bad).map(
          ({ detail: _detail, ...where }) => where,
        )
        assert.deepEqual(
          actual,
          columns.map((column) => ({ file, id, line, column })),
          bad,
        )
        count++
      }
    }
  }
  assert.equal(count, expected, name)
  return count
}
