import { Badge } from '@mantine/core'
import {
  RETREAT_STATUS_COLOR,
  retreatStatusLabel,
  type RetreatDisplayStatus,
} from './retreatLabels'

export function RetreatStatusBadge({ status }: { status: RetreatDisplayStatus }) {
  return (
    <Badge color={RETREAT_STATUS_COLOR[status]} variant="light" radius="sm">
      {retreatStatusLabel(status)}
    </Badge>
  )
}
