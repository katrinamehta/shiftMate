import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'

export function RequireRole({ role }: { role: string }) {
  const { user } = useAuth()
  return user?.roles.includes(role) ? <Outlet /> : <Navigate to="/" replace />
}
