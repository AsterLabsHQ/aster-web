import { describe, expect, it } from 'vitest'
import type { MetricChart } from '../../domains/metrics/src/data/api'
import {
  compareDecimals,
  metricFormat,
  plotDecimal,
} from '../../domains/metrics/src/decimals'
import { bucketKeys, projectResult } from '../../domains/metrics/src/result'
import {
  bucket,
  captions,
  card,
  input,
  labels,
  names,
  results,
  revisions,
} from './metric-result-data'

describe('chart values', () => {
  it('keeps small nonzero ticks distinct with at most two decimal places', () => {
    const format = metricFormat('en')
    expect([0, 0.001, -0.004, 1.237].map(format)).toEqual([
      '0',
      '1E-3',
      '-4E-3',
      '1.24',
    ])
  })
  it('recognizes a null first group without a disclosed query or mapping', () => {
    const chart: MetricChart = {
      id: 'c',
      revision: 1,
      updateMode: 'live',
      available: true,
      name: 'Items',
    }
    const row = { key: null, rowCount: 1, values: { count: '1' } }
    const hidden = projectResult(
      chart,
      { type: 'table' },
      results(row, { ...row, key: 'u' }),
      names,
      labels,
      captions,
    )
    expect(hidden.categories).toEqual(['None', 'Uma'])
    expect(hidden.selection(0, 0)?.input.keys).toEqual([null])
    expect(
      projectResult(
        chart,
        { type: 'indicator' },
        results(row),
        names,
        labels,
        captions,
      ).categories,
    ).toEqual(['Total'])
  })
  it('does not reuse field names or options from a different project', () => {
    const chart: MetricChart = {
      ...card,
      source: { kind: 'project', projectId: 'another' },
      query: {
        dimensions: [{ kind: 'column', columnId: 'stage' }],
        measures: input.query.measures,
      },
    }
    const field = {
      id: 'stage',
      name: 'Stage',
      kind: 'select',
      options: [{ id: 'on', label: 'Ready' }],
    }
    const types = [{ id: 't', name: 'Task', fields: [field] }]
    const plot = projectResult(
      chart,
      { type: 'table' },
      results(bucket(['on'], '2')),
      { ...names, types },
      labels,
      captions,
    )
    expect(plot.categories).toEqual(['Unknown'])
  })
  it('keeps the original digits and rejects overflow, underflow and lossy rounding', () => {
    expect(compareDecimals('1e400', '9e399')).toBeGreaterThan(0)
    expect(plotDecimal('1.25e-7')).toBe(1.25e-7)
    expect(plotDecimal('001.2300')).toBe(1.23)
    expect(plotDecimal('-0.0000005')).toBe(-5e-7)
    expect(plotDecimal('-0.00')).toBe(0)
    for (const text of [
      null,
      '',
      '-',
      'NaN',
      '1.0000000000000001',
      '9007199254740993',
      '9'.repeat(4096),
      '0.' + '0'.repeat(500) + '1',
    ])
      expect(plotDecimal(text)).toBeNull()
    expect(compareDecimals('-10.01', '-10.001')).toBeLessThan(0)
    expect(compareDecimals('0.90', '0.9')).toBe(0)
    expect(compareDecimals('123', '9')).toBeGreaterThan(0)
  })
  it('ranks values without converting them to numbers and drills the original bucket', () => {
    const large = '9'.repeat(4095)
    const result = results(
      bucket(['u'], large),
      bucket([null], null),
      bucket(['p'], large + '1'),
    )
    const plot = projectResult(
      card,
      {
        type: 'table',
        topN: 2,
        sort: { direction: 'desc', measureId: 'count' },
      },
      result,
      names,
      labels,
      captions,
    )
    expect(plot.categories).toEqual(['Project', 'Uma'])
    expect(plot.series[0]?.exact).toEqual([large + '1', large])
    expect(plot.series[0]?.values).toEqual([null, null])
    expect(plot.selection(0, 0)?.input).toEqual({
      ...revisions,
      keys: ['p'],
      measureId: 'count',
    })
  })
  it('uses display order without changing drill keys and leaves missing intersections empty', () => {
    const result = results(
      bucket(['u', '2026-01-01'], '2'),
      bucket([null, '2026-02-01'], '0'),
    )
    const chart: MetricChart = {
      ...card,
      query: {
        dimensions: [
          { kind: 'column', columnId: 'assignee' },
          { kind: 'property', property: 'created_at', granularity: 'month' },
        ],
        measures: input.query.measures,
      },
    }
    const plot = projectResult(
      chart,
      { type: 'line', dimensions: [1, 0] },
      result,
      names,
      labels,
      captions,
    )
    expect(plot.categories).toEqual(['2026-01', '2026-02'])
    expect(plot.series.map((s) => [s.name, s.values])).toEqual([
      ['Uma', [2, null]],
      ['None', [null, 0]],
    ])
    expect(plot.selection(1, 1)?.name).toBe('Items / 2026-02 / None')
    expect(plot.selection(1, 1)?.input).toEqual({
      ...revisions,
      keys: [null, '2026-02-01'],
      measureId: 'count',
    })
    expect(plot.selection(0, 1)).toBeUndefined()
    expect(plot.selection(-1, 1)).toBeUndefined()
    expect(plot.selection(1, -1)).toBeUndefined()
  })
  it('distinguishes a total from a missing group when no query is disclosed', () => {
    const row = { rowCount: 1, key: null, values: { amount: '2.371' } }
    expect(bucketKeys(row, false)).toEqual([])
    expect(bucketKeys(row, true)).toEqual([null])
    const chart: MetricChart = {
      name: 'Cost',
      id: 'x',
      revision: 7,
      available: true,
      updateMode: 'live',
    }
    const plot = projectResult(
      chart,
      { type: 'bar', dimensions: [0], measureIds: ['amount'] },
      results(row),
      names,
      labels,
      captions,
    )
    expect(plot.categories).toEqual(['None'])
    expect(plot.series[0]?.name).toBe('Cost')
    expect(plot.selection(0, 0)?.input).toEqual({
      ...revisions,
      keys: [null],
      measureId: 'amount',
    })
  })
})
