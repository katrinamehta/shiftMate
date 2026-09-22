import { Outlet } from 'react-router-dom'
import { NavBar } from '../components/NavBar'

export function AppLayout() {
  return (
    <>
      <NavBar />
      <main className="app-main">
        <Outlet />
      </main>
    </>
  )
}
