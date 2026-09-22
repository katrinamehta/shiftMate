import { Navigate, Outlet } from 'react-router-dom'
import { AccessRole } from '../api/roles'
import { useAuth } from '../auth/useAuth'

export function AdminRoute() {
  const { status, user } = useAuth()

  if (status === 'unauthenticated') {
    return <Navigate to="/login" replace />
  }
  if (user?.accessRole !== AccessRole.Admin) {
    return <Navigate to="/" replace />
  }

  return <Outlet />
}
