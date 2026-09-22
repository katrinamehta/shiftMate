import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'

// Guards routes meant only for signed-out visitors (e.g. /login) — an
// already-authenticated user is sent to the app instead of seeing the form.
export function GuestRoute() {
  const { status } = useAuth()

  if (status === 'authenticated') {
    return <Navigate to="/" replace />
  }

  return <Outlet />
}
