import { useAnswer, type Reading } from '@aster/platform'

// Only the frame polls a submitted job. Open dialogs observe the same answer.
export function useBackgroundJob<T>(reading: Reading<T>, watch: boolean) {
  return useAnswer({
    ...reading,
    every: watch ? 3000 : 0,
    select: (value) => value,
  })
}
