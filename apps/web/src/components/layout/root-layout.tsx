import { ReactQueryDevtools } from '@tanstack/react-query-devtools'
import { Outlet } from '@tanstack/react-router'
import { TanStackRouterDevtools } from '@tanstack/react-router-devtools'

import { ArchiveOverlay } from '#components/layout/archive-overlay'

function RootLayout() {
  return (
    <>
      <Outlet />
      <ArchiveOverlay />
      <ReactQueryDevtools initialIsOpen={false} />
      <TanStackRouterDevtools />
    </>
  )
}

export { RootLayout }
