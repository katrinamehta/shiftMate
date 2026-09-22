import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import type { StaffMember } from '../api/staff'
import { apiUrl, server } from '../test/server'
import { UsersPage } from './UsersPage'

const jordan: StaffMember = {
  id: 1,
  name: 'Jordan Lee',
  email: 'jordan@example.com',
  role: 'Server',
  phoneNumber: '555-0101',
  isActive: true,
}

const sam: StaffMember = {
  id: 2,
  name: 'Sam Rivera',
  email: 'sam@example.com',
  role: 'Cook',
  phoneNumber: '555-0102',
  isActive: false,
}

const LOAD_FAILED_MESSAGE = "Couldn't load staff. Please try again."

// Serves GET /api/staff and records each request, so tests can assert on the
// query string the page actually sent.
function handleStaffList(respond: (params: URLSearchParams) => Response | Promise<Response>) {
  const requests: Request[] = []
  server.use(
    http.get(apiUrl('/api/staff'), ({ request }) => {
      requests.push(request)
      return respond(new URL(request.url).searchParams)
    }),
  )
  return {
    requests,
    queries: () => requests.map((request) => new URL(request.url).searchParams.toString()),
  }
}

function renderPage() {
  const user = userEvent.setup()
  render(<UsersPage />)
  return { user }
}

describe('UsersPage', () => {
  it('shows a loading message until staff arrive', async () => {
    handleStaffList(() => HttpResponse.json([jordan]))
    renderPage()

    expect(screen.getByText('Loading staff…')).toBeInTheDocument()
    expect(await screen.findByRole('table')).toBeInTheDocument()
    expect(screen.queryByText('Loading staff…')).not.toBeInTheDocument()
  })

  it('requests all staff on mount, with cookies and no filter params', async () => {
    const { requests, queries } = handleStaffList(() => HttpResponse.json([]))
    renderPage()

    await screen.findByText('No staff members yet.')
    expect(queries()).toEqual([''])
    expect(requests[0].credentials).toBe('include')
  })

  it('renders a row per staff member with their details and status', async () => {
    handleStaffList(() => HttpResponse.json([jordan, sam]))
    renderPage()

    const table = await screen.findByRole('table')
    const [, jordanRow, samRow] = within(table).getAllByRole('row')

    expect(within(jordanRow).getAllByRole('cell').map((cell) => cell.textContent)).toEqual([
      'Jordan Lee',
      'Server',
      '555-0101',
      'jordan@example.com',
      'Active',
    ])
    expect(within(samRow).getAllByRole('cell').map((cell) => cell.textContent)).toEqual([
      'Sam Rivera',
      'Cook',
      '555-0102',
      'sam@example.com',
      'Inactive',
    ])
  })

  it('shows an empty-roster message when there are no staff and no filters', async () => {
    handleStaffList(() => HttpResponse.json([]))
    renderPage()

    expect(await screen.findByText('No staff members yet.')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('shows a no-matches message when filters return nothing', async () => {
    handleStaffList((params) => HttpResponse.json(params.has('role') ? [] : [jordan]))
    const { user } = renderPage()
    await screen.findByRole('table')

    await user.selectOptions(screen.getByRole('combobox', { name: 'Role' }), 'Manager')

    expect(await screen.findByText('No staff match these filters.')).toBeInTheDocument()
  })

  it('debounces search input into a single request with the trimmed final value', async () => {
    const { queries } = handleStaffList(() => HttpResponse.json([jordan]))
    const { user } = renderPage()
    await screen.findByRole('table')

    await user.type(screen.getByRole('searchbox', { name: 'Search by name' }), '  Jor ')

    await waitFor(() => expect(queries()).toEqual(['', 'search=Jor']))
  })

  it('refetches with the selected role', async () => {
    const { queries } = handleStaffList((params) =>
      HttpResponse.json(params.get('role') === 'Cook' ? [sam] : [jordan, sam]),
    )
    const { user } = renderPage()
    await screen.findByRole('cell', { name: 'Jordan Lee' })

    await user.selectOptions(screen.getByRole('combobox', { name: 'Role' }), 'Cook')

    await waitFor(() => expect(screen.queryByRole('cell', { name: 'Jordan Lee' })).not.toBeInTheDocument())
    expect(screen.getByRole('cell', { name: 'Sam Rivera' })).toBeInTheDocument()
    expect(queries()).toEqual(['', 'role=Cook'])
  })

  it('ignores a stale response that arrives after the filters changed', async () => {
    let releaseFirstResponse!: () => void
    const firstResponseGate = new Promise<void>((resolve) => {
      releaseFirstResponse = resolve
    })
    const { requests } = handleStaffList(async (params) => {
      if (params.get('role') === 'Cook') return HttpResponse.json([sam])
      await firstResponseGate
      return HttpResponse.json([jordan])
    })
    const { user } = renderPage()
    // Wait out the debounce so the first request is genuinely in flight.
    await waitFor(() => expect(requests).toHaveLength(1))

    await user.selectOptions(screen.getByRole('combobox', { name: 'Role' }), 'Cook')
    await screen.findByRole('cell', { name: 'Sam Rivera' })

    releaseFirstResponse()
    await new Promise((resolve) => setTimeout(resolve, 50))

    expect(screen.queryByRole('cell', { name: 'Jordan Lee' })).not.toBeInTheDocument()
    expect(screen.getByRole('cell', { name: 'Sam Rivera' })).toBeInTheDocument()
  })

  it("shows the server's error message for client errors", async () => {
    handleStaffList(() =>
      HttpResponse.json({ error: 'You do not have access to staff.' }, { status: 403 }),
    )
    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent('You do not have access to staff.')
  })

  it('shows the first field error from a validation problem response', async () => {
    handleStaffList(() =>
      HttpResponse.json(
        {
          title: 'One or more validation errors occurred.',
          errors: { role: ['Role must be Server, Cook, or Manager.'] },
        },
        { status: 400 },
      ),
    )
    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Role must be Server, Cook, or Manager.',
    )
  })

  it('shows a generic message for server errors without leaking details', async () => {
    handleStaffList(() =>
      HttpResponse.json({ error: 'NullReferenceException at line 42' }, { status: 500 }),
    )
    renderPage()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(LOAD_FAILED_MESSAGE)
    expect(alert).not.toHaveTextContent('NullReferenceException')
  })

  it('shows a generic message for network failures', async () => {
    handleStaffList(() => HttpResponse.error())
    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent(LOAD_FAILED_MESSAGE)
  })

  it('retries the fetch and recovers when "Try again" is clicked', async () => {
    let attempt = 0
    const { queries } = handleStaffList(() =>
      ++attempt === 1 ? HttpResponse.error() : HttpResponse.json([jordan]),
    )
    const { user } = renderPage()

    await user.click(await screen.findByRole('button', { name: 'Try again' }))

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByText('Loading staff…')).toBeInTheDocument()
    expect(await screen.findByRole('cell', { name: 'Jordan Lee' })).toBeInTheDocument()
    expect(queries()).toEqual(['', ''])
  })
})
