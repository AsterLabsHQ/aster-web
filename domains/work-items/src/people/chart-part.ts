import { createPart } from '../part'
import type { PeopleChartContext } from './chart-context'

export const peopleChart = createPart<PeopleChartContext>(
  () => import('../views/people-chart'),
)
