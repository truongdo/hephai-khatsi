import { Outlet, createFileRoute } from '@tanstack/react-router'
import { FillerPageFrame } from '#/components/filler/FillerPageFrame'

export const Route = createFileRoute('/k')({
  component: () => (
    <FillerPageFrame>
      <Outlet />
    </FillerPageFrame>
  ),
})
