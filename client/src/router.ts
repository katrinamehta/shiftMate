import { createBrowserRouter } from 'react-router-dom'
import { AppLayout } from './layouts/AppLayout'
import { HomePage } from './pages/HomePage'
import { LoginPage } from './pages/LoginPage'
import { GuestRoute } from './routes/GuestRoute'
import { ProtectedRoute } from './routes/ProtectedRoute'

export const router = createBrowserRouter([
  {
    Component: GuestRoute,
    children: [{ path: '/login', Component: LoginPage }],
  },
  {
    Component: ProtectedRoute,
    children: [
      {
        Component: AppLayout,
        children: [{ index: true, Component: HomePage }],
      },
    ],
  },
])
