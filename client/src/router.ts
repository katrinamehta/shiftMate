import { createBrowserRouter } from 'react-router-dom'
import { RequireAuth } from './routes/RequireAuth'
import { AppLayout } from './layouts/AppLayout'
import { HomePage } from './pages/HomePage'
import { LoginPage } from './pages/LoginPage'

export const router = createBrowserRouter([
  { path: '/login', Component: LoginPage },
  {
    Component: RequireAuth,
    children: [
      {
        Component: AppLayout,
        children: [{ index: true, Component: HomePage }],
      },
    ],
  },
])
