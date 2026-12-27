import { cva } from 'class-variance-authority'
import type { ReactNode } from 'react'

export type PlainTableProps = {
  readonly label: string
  readonly columns: readonly { readonly id: string; readonly name: string }[]
  // One text for each column. The first one names the row, the others are numbers.
  readonly rows: readonly {
    readonly id: string
    readonly cells: readonly string[]
  }[]
}

const cell = cva('px-2 py-1.5 font-normal', {
  variants: { number: { true: 'text-right tabular-nums', false: '' } },
})

function Head({ name, number }: { name: ReactNode; number: boolean }) {
  return (
    <th scope="col" className={cell({ number })}>
      {name}
    </th>
  )
}
function Cell({ text, number }: { text: ReactNode; number: boolean }) {
  return number ? (
    <td className={cell({ number })}>{text}</td>
  ) : (
    <th scope="row" className={cell({ number })}>
      {text}
    </th>
  )
}
function Row({ cells }: { cells: readonly ReactNode[] }) {
  return (
    <tr className="border-t border-border-subtle">
      {cells.map((text, index) => (
        <Cell key={index} text={text} number={index > 0} />
      ))}
    </tr>
  )
}

// Numbers to read, such as those of a chart. It has no controls and shows every row.
export function PlainTable({ label, columns, rows }: PlainTableProps) {
  return <NumberTable label={label} columns={columns} rows={rows} />
}

export function NumberTable({
  label,
  columns,
  rows,
}: {
  label: string
  columns: readonly { id: string | number; name: ReactNode }[]
  rows: readonly { id: string | number; cells: readonly ReactNode[] }[]
}) {
  return (
    <table aria-label={label} className="w-full text-left text-body">
      <thead className="text-caption text-muted-foreground">
        <tr>
          {columns.map(({ id, name }, index) => (
            <Head key={id} name={name} number={index > 0} />
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(({ id, cells }) => (
          <Row key={id} cells={cells} />
        ))}
      </tbody>
    </table>
  )
}
