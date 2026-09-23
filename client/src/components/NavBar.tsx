import { NavLink } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import './NavBar.css'

export function NavBar() {
  const { user, logout } = useAuth()

  if (!user) {
    return null
  }

  return (
    <header className="navbar">
      <span className="navbar__brand">ShiftMate</span>
      {user.roles.includes('Admin') ? (
        <nav className="navbar__links">
          <NavLink to="/schedule" className="navbar__link">
            Schedule
          </NavLink>
          <NavLink to="/users" className="navbar__link">
            Users
          </NavLink>
        </nav>
      ) : (
        <nav className="navbar__links">
          <NavLink to="/my-shifts" className="navbar__link">
            My Shifts
          </NavLink>
        </nav>
      )}
      <div className="navbar__identity">
        <span className="navbar__name">{user.staffName}</span>
        {user.roles[0] && <span className="navbar__role">{user.roles[0]}</span>}
        <button type="button" className="navbar__signout" onClick={() => void logout()}>
          Sign out
        </button>
      </div>
    </header>
  )
}
