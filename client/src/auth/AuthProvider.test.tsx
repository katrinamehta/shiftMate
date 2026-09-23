import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { apiRequest } from '../api/client'
import { RequireAuth } from '../routes/RequireAuth'
import { apiUrl, server } from '../test/server'
import type { AuthUser } from './AuthContext'
import { AuthProvider } from './AuthProvider'
import { useAuth } from './useAuth'

const STORAGE_KEY = 'shiftmate.auth.user'

const joe: AuthUser = { email: 'joe@example.com', staffName: 'Joe Burger', roles: ['Employee'] }

function cache(user: AuthUser) {
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(user))
}

const cachedUser = () => {
  const raw = sessionStorage.getItem(STORAGE_KEY)
  return raw === null ? null : (JSON.parse(raw) as AuthUser)
}

// Records every GET /api/auth/me and answers with `respond`.
function handleMe(respond: () => Response | Promise<Response>) {
  const requests: Request[] = []
  server.use(
    http.get(apiUrl('/api/auth/me'), ({ request }) => {
      requests.push(request)
      return respond()
    }),
  )
  return { requests }
}

function Home() {
  const { user } = useAuth()
  return (
    <>
      <h1>Hello, {user?.staffName}</h1>
      <button type="button" onClick={() => apiRequest('/api/staff').catch(() => {})}>
        Load staff
      </button>
    </>
  )
}

function renderApp() {
  const user = userEvent.setup()
  const router = createMemoryRouter(
    [
      { path: '/login', element: <h1>Sign in</h1> },
      { Component: RequireAuth, children: [{ index: true, Component: Home }] },
    ],
    { initialEntries: ['/'] },
  )
  render(
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>,
  )
  return { user }
}

afterEach(() => sessionStorage.clear())

describe('AuthProvider', () => {
  it('starts signed out, without asking the server, when nothing is cached', () => {
    // No /me handler: an unexpected request would fail the test.
    renderApp()

    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  })

  it('renders the cached user immediately, before the session check answers', async () => {
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    handleMe(async () => {
      await gate
      return HttpResponse.json(joe)
    })
    cache(joe)

    renderApp()

    expect(screen.getByRole('heading', { name: 'Hello, Joe Burger' })).toBeInTheDocument()
    release()
  })

  it('signs out when the server has revoked the session, e.g. after deactivation', async () => {
    const { requests } = handleMe(() => HttpResponse.json(null, { status: 401 }))
    cache(joe)

    renderApp()

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(cachedUser()).toBeNull()
    expect(requests).toHaveLength(1)
    expect(requests[0].credentials).toBe('include')
  })

  it("refreshes the cached user from the server's answer", async () => {
    const renamed = { ...joe, staffName: 'Joseph Burger' }
    handleMe(() => HttpResponse.json(renamed))
    cache(joe)

    renderApp()

    expect(await screen.findByRole('heading', { name: 'Hello, Joseph Burger' })).toBeInTheDocument()
    expect(cachedUser()).toEqual(renamed)
  })

  it('keeps the cached user when the check fails for another reason', async () => {
    const { requests } = handleMe(() => HttpResponse.error())
    cache(joe)

    renderApp()

    await waitFor(() => expect(requests).toHaveLength(1))
    // Give the failed request a moment to settle.
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(screen.getByRole('heading', { name: 'Hello, Joe Burger' })).toBeInTheDocument()
    expect(cachedUser()).toEqual(joe)
  })

  it('signs out when any later API call comes back 401', async () => {
    handleMe(() => HttpResponse.json(joe))
    server.use(http.get(apiUrl('/api/staff'), () => HttpResponse.json(null, { status: 401 })))
    cache(joe)
    const { user } = renderApp()
    await waitFor(() => expect(cachedUser()).toEqual(joe))

    await user.click(screen.getByRole('button', { name: 'Load staff' }))

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(cachedUser()).toBeNull()
  })

  it('stays signed in when a later API call is forbidden (403) rather than unauthenticated', async () => {
    handleMe(() => HttpResponse.json(joe))
    const staffRequests: Request[] = []
    server.use(
      http.get(apiUrl('/api/staff'), ({ request }) => {
        staffRequests.push(request)
        return HttpResponse.json(null, { status: 403 })
      }),
    )
    cache(joe)
    const { user } = renderApp()
    await waitFor(() => expect(cachedUser()).toEqual(joe))

    await user.click(screen.getByRole('button', { name: 'Load staff' }))

    await waitFor(() => expect(staffRequests).toHaveLength(1))
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(screen.getByRole('heading', { name: 'Hello, Joe Burger' })).toBeInTheDocument()
  })
})
