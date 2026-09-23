import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthContextValue } from '../auth/AuthContext'
import { LandingRedirect } from './LandingRedirect'

function authValue(roles: string[]): AuthContextValue {
  return {
    user: { email: 'someone@example.com', staffName: 'Someone', roles },
    login: vi.fn(),
    logout: vi.fn(),
  }
}

function renderAt(roles: string[]) {
  const router = createMemoryRouter(
    [
      { index: true, Component: LandingRedirect },
      { path: 'schedule', element: <h1>Schedule</h1> },
      { path: 'my-shifts', element: <h1>My Shifts</h1> },
    ],
    { initialEntries: ['/'] },
  )
  render(
    <AuthContext.Provider value={authValue(roles)}>
      <RouterProvider router={router} />
    </AuthContext.Provider>,
  )
}

describe('LandingRedirect', () => {
  it('sends an Admin to the Weekly Schedule', async () => {
    renderAt(['Admin'])

    expect(await screen.findByRole('heading', { name: 'Schedule' })).toBeInTheDocument()
  })

  it('sends an Employee to My Shifts', async () => {
    renderAt(['Employee'])

    expect(await screen.findByRole('heading', { name: 'My Shifts' })).toBeInTheDocument()
  })
})
