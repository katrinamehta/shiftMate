import { useState } from 'react'
import { ApiError } from '../api/client'
import { useAuth } from '../auth/useAuth'
import './NavBar.css'

export function NavBar() {
  const { user, logout } = useAuth()
  const [error, setError] = useState<string | null>(null)

  async function handleLogout() {
    setError(null)
    try {
      await logout()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not sign out. Please try again.')
    }
  }

  return (
    <nav className="nav-bar">
      <span className="nav-bar-brand">ShiftMate</span>
      <div className="nav-bar-user">
        <span>{user?.name}</span>
        {error && <span role="alert">{error}</span>}
        <button type="button" onClick={() => void handleLogout()}>
          Sign Out
        </button>
      </div>
    </nav>
  )
}
