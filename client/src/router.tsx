import { createBrowserRouter } from 'react-router-dom'
import { LandingRedirect } from './routes/LandingRedirect'
import { RequireAuth } from './routes/RequireAuth'
import { RequireRole } from './routes/RequireRole'
import { AppLayout } from './layouts/AppLayout'
import { LoginPage } from './pages/LoginPage'
import { MyShiftsPage } from './pages/MyShiftsPage'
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
          { index: true, Component: LandingRedirect },
          {
            element: <RequireRole role="Admin" />,
            children: [
              { path: 'schedule', Component: SchedulePage },
              { path: 'users', Component: UsersPage },
            ],
          },
          {
            element: <RequireRole role="Employee" />,
            children: [{ path: 'my-shifts', Component: MyShiftsPage }],
          },
        ],
      },
    ],
  },
])
