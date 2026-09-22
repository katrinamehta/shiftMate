import { RouterProvider } from 'react-router-dom'
import './App.css'
import { AuthProvider } from './auth/AuthProvider'
import { useAuth } from './auth/useAuth'
import { router } from './router'

function AppShell() {
  const { status, initError } = useAuth()

  if (status === 'loading') {
    return (
      <section id="center">
        <p>Loading...</p>
      </section>
    )
  }

  if (status === 'error') {
    return (
      <section id="center">
        <p role="alert">{initError ?? 'Could not reach the server.'}</p>
        <button type="button" onClick={() => window.location.reload()}>
          Retry
        </button>
      </section>
    )
  }

  return <RouterProvider router={router} />
}

function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  )
}

export default App
