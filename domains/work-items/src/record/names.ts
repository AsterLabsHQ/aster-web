// The parts that every task has beside the fields of its type. No ID of the
// server has a slash, so neither these nor the prefix can meet one.
export const task = {
  owner: 'task/owner',
  schedule: 'task/schedule',
  estimate: 'task/estimate',
} as const
export const fieldPrefix = 'field/'
