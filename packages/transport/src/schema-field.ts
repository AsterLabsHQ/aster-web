import * as z from 'zod/mini'
import { distinct, field, option, statusCategory, statusColor } from './fields'
import { id, type Schemas } from './operations'
import { groupName as label } from './project-groups'

type Expression = Schemas['FormulaExpression']
const resultKind = z.enum(['number', 'text', 'boolean', 'date'])
function validNode({
  op,
  rollupId,
  statusCategory,
  fieldId,
  kind,
  value,
  args,
}: Expression) {
  const literal = kind !== undefined || value !== undefined
  if (op === 'rollup')
    return rollupId !== undefined && fieldId === undefined && !literal && !args
  if (rollupId !== undefined || statusCategory !== undefined) return false
  if (op === 'literal')
    return (
      fieldId === undefined &&
      kind !== undefined &&
      value !== undefined &&
      !args
    )
  if (literal) return false
  if (op === 'field') return fieldId !== undefined && !args
  return (
    fieldId === undefined &&
    args?.length === (op === 'if' ? 3 : op === 'not' ? 1 : 2)
  )
}
function expressionAt(depth: number): z.ZodMiniType<Expression> {
  const args =
    depth === 12
      ? z.never()
      : z.array(expressionAt(depth + 1)).check(z.minLength(1), z.maxLength(3))
  return z
    .strictObject({
      op: z.enum([
        'field',
        'literal',
        'rollup',
        'add',
        'subtract',
        'multiply',
        'divide',
        'min',
        'max',
        'round',
        'eq',
        'gt',
        'gte',
        'lt',
        'lte',
        'not',
        'and',
        'or',
        'if',
        'concat',
        'coalesce',
        'daysBetween',
        'addDays',
      ]),
      fieldId: z.exactOptional(id),
      rollupId: z.exactOptional(id),
      statusCategory: z.exactOptional(statusCategory),
      kind: z.exactOptional(resultKind),
      value: z.exactOptional(z.union([z.string(), z.boolean(), z.number()])),
      args: z.exactOptional(args),
    })
    .check(z.refine(validNode))
}
function countNodes(node: Expression): number {
  return (node.args ?? []).reduce(
    (total, child) => total + countNodes(child),
    1,
  )
}
const formula = z.strictObject({
  resultKind,
  expression: expressionAt(1).check(
    z.refine((value) => countNodes(value) <= 64),
  ),
})
function validHelpUrl(value: string) {
  // Check controls before URL parsing can remove tabs and newlines.
  if (/[\p{Cc}\p{Cs}]/u.test(value)) return false
  const link = value.trim()
  if (!/^https?:\/\/[^@/?#\\\s]+(?:[/?#][^\\\s]*)?$/i.test(link)) return false
  // The server limits the trimmed URL to 2048 UTF-8 bytes.
  let bytes = 0
  for (const character of link) {
    const code = character.codePointAt(0) ?? 0
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4
    if (bytes > 2048) return false
  }
  return true
}
const helpUrl = z.pipe(
  z.string().check(z.refine(validHelpUrl)),
  z.url({ protocol: /^https?$/, hostname: /.+/ }),
)
const format = z.exactOptional(
  z.strictObject({
    decimals: z.exactOptional(z.int().check(z.gte(0), z.lte(6))),
    grouping: z.exactOptional(z.boolean()),
    style: z.exactOptional(z.enum(['plain', 'percent'])),
    unit: z.exactOptional(z.string().check(z.maxLength(16))),
  }),
)
const helpLinks = z.exactOptional(
  z
    .array(
      z.strictObject({
        label: z
          .string()
          .check(
            z.refine(
              (value) =>
                value.trim() !== '' &&
                Array.from(value.trim()).length <= 100 &&
                !/\p{Cc}/u.test(value),
            ),
          ),
        url: helpUrl,
      }),
    )
    .check(
      z.maxLength(8),
      z.refine((links) =>
        distinct(
          links.map((link) =>
            JSON.stringify([link.label.trim(), link.url.trim()]),
          ),
        ),
      ),
    ),
)
const options = z
  .array(z.object({ ...option, label, color: statusColor }))
  .check(z.refine((items) => distinct(items.map((item) => item.id))))
const details = {
  name: label,
  helpText: z.exactOptional(z.string().check(z.maxLength(500))),
  helpLinks,
  numberFormat: format,
}
const child = z
  .strictObject({
    ...details,
    id,
    required: z.exactOptional(z.boolean()),
    kind: z.enum([
      'text',
      'rich_text',
      'number',
      'select',
      'boolean',
      'multi_select',
      'tags',
      'percentage',
      'date',
      'date_range',
      'url',
      'member',
      'multi_member',
    ]),
    options: z.exactOptional(options.check(z.maxLength(100))),
  })
  .check(
    z.refine(
      ({ kind, options }) =>
        (kind === 'select' || kind === 'multi_select') ===
        (options?.length ?? 0) > 0,
    ),
  )
export const readableField = z
  .strictObject({
    ...field.shape,
    ...details,
    key: id,
    required: z.boolean(),
    options: z.exactOptional(options),
    formula: z.exactOptional(formula),
    children: z.exactOptional(
      z.array(child).check(
        z.minLength(1),
        z.maxLength(16),
        z.refine((items) => distinct(items.map((item) => item.id))),
      ),
    ),
    compoundLayout: z.exactOptional(z.enum(['list', 'form'])),
  })
  .check(
    z.refine(
      ({ kind, children, compoundLayout, formula, required, options }) =>
        (kind === 'compound') === (children !== undefined) &&
        (kind === 'compound' || compoundLayout === undefined) &&
        (kind === 'formula' ? !required : formula === undefined) &&
        ((kind !== 'formula' && kind !== 'compound') ||
          (options?.length ?? 0) === 0),
    ),
  )
