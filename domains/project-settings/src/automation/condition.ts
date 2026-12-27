export type Condition = {
  readonly property?: 'status' | 'assignee' | 'type' | 'due_date'
  readonly fieldId?: string
  readonly operator?:
    | 'eq'
    | 'ne'
    | 'gt'
    | 'lt'
    | 'contains'
    | 'any_of'
    | 'none_of'
    | 'is_empty'
    | 'is_set'
  readonly equals?: string | boolean | number
  readonly value?: string | boolean | number | readonly string[]
}
