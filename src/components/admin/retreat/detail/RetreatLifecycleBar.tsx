import { Stepper } from '@mantine/core'
import { m } from '#/paraglide/messages'
import type { RetreatDisplayStatus } from '../retreatLabels'

const STEPS: { status: RetreatDisplayStatus; label: () => string }[] = [
  { status: 'draft', label: () => m.retreat_form_lifecycle_draft() },
  { status: 'open', label: () => m.retreat_form_lifecycle_open() },
  { status: 'closed', label: () => m.retreat_form_lifecycle_closed() },
  { status: 'finalized', label: () => m.retreat_form_lifecycle_finalized() },
  { status: 'ongoing', label: () => m.retreat_form_lifecycle_ongoing() },
  { status: 'finished', label: () => m.retreat_form_lifecycle_finished() },
]

/** Step bar of the retreat lifecycle (section 4); the current step is highlighted. */
export function RetreatLifecycleBar({ status }: { status: RetreatDisplayStatus }) {
  const active = STEPS.findIndex((step) => step.status === status)

  return (
    <Stepper
      active={active}
      size="xs"
      aria-label={m.retreat_form_lifecycle_aria()}
    >
      {STEPS.map((step) => (
        <Stepper.Step
          key={step.status}
          component="div"
          label={step.label()}
          data-status={step.status}
          aria-current={step.status === status ? 'step' : undefined}
        />
      ))}
    </Stepper>
  )
}
