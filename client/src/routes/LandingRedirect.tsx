import { Navigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'

// The index route: sends each signed-in visitor to their own landing page
// rather than rendering shared content at "/".
export function LandingRedirect() {
  const { user } = useAuth()
  return user?.roles.includes('Admin') ? <Navigate to="/schedule" replace /> : <Navigate to="/my-shifts" replace />
}
