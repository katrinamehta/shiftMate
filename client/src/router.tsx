import { createBrowserRouter } from 'react-router-dom'
import { RequireAuth } from './routes/RequireAuth'
import { RequireRole } from './routes/RequireRole'
import { AppLayout } from './layouts/AppLayout'
import { HomePage } from './pages/HomePage'
import { LoginPage } from './pages/LoginPage'
import { SchedulePage } from './pages/SchedulePage'
import { UsersPage } from './pages/UsersPage'

export const router = createBrowserRouter([
  { path: '/login', Component: LoginPage },
  {
    Component: RequireAuth,
    children: [
      {
        Component: AppLayout,
        children: [
          { index: true, Component: HomePage },
          {
            element: <RequireRole role="Admin" />,
            children: [
              { path: 'schedule', Component: SchedulePage },
              { path: 'users', Component: UsersPage },
            ],
          },
        ],
      },
    ],
  },
])
