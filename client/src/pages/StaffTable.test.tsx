import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import type { StaffMember, StaffRole } from '../api/staff'
import { apiUrl, server } from '../test/server'
import { StaffTable } from './StaffTable'

const jordan: StaffMember = {
  id: 1,
  name: 'Jordan Lee',
  email: 'jordan@example.com',
  role: 'Server',
  phoneNumber: '+14165550101',
  isActive: true,
  isAdmin: false,
}

const sam: StaffMember = {
  id: 2,
  name: 'Sam Rivera',
  email: 'sam@example.com',
  role: 'Cook',
  phoneNumber: '555-0102',
  isActive: true,
  isAdmin: false,
}

const admin: StaffMember = {
  id: 3,
  name: 'John Doe',
  email: 'manager@shiftmate.com',
  role: 'Manager',
  phoneNumber: '+14165550100',
  isActive: true,
  isAdmin: true,
}

const LOAD_FAILED_MESSAGE = "Couldn't load staff. Please try again."

// Serves GET /api/staff and records each request, so tests can assert on the
// query string the table actually sent.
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

interface Props {
  search?: string
  role?: StaffRole | ''
  refreshKey?: number
}

function renderTable({ search = '', role = '', refreshKey = 0 }: Props = {}) {
  const user = userEvent.setup()
  const onEdit = vi.fn()
  const onDeactivate = vi.fn()
  const { rerender } = render(
    <StaffTable
      search={search}
      role={role}
      refreshKey={refreshKey}
      onEdit={onEdit}
      onDeactivate={onDeactivate}
    />,
  )
  return {
    user,
    onEdit,
    onDeactivate,
    rerender: (next: Props) =>
      rerender(
        <StaffTable
          search={next.search ?? search}
          role={next.role ?? role}
          refreshKey={next.refreshKey ?? refreshKey}
          onEdit={onEdit}
          onDeactivate={onDeactivate}
        />,
      ),
  }
}

const cellText = (row: HTMLElement) =>
  within(row).getAllByRole('cell').map((cell) => cell.textContent)

describe('StaffTable', () => {
  it('shows a loading message until staff arrive', async () => {
    handleStaffList(() => HttpResponse.json([jordan]))
    renderTable()

    expect(screen.getByText('Loading staff…')).toBeInTheDocument()
    expect(await screen.findByRole('table')).toBeInTheDocument()
    expect(screen.queryByText('Loading staff…')).not.toBeInTheDocument()
  })

  it('requests staff with cookies, sending only the filters that are set', async () => {
    const { requests, queries } = handleStaffList(() => HttpResponse.json([]))
    renderTable({ search: '  Jor ', role: 'Cook' })

    await screen.findByText('No staff match these filters.')
    expect(queries()).toEqual(['search=Jor&role=Cook'])
    expect(requests[0].credentials).toBe('include')
  })

  it('renders the headers and one row per staff member, in server order', async () => {
    handleStaffList(() => HttpResponse.json([jordan, sam]))
    renderTable()

    const table = await screen.findByRole('table')
    expect(within(table).getAllByRole('columnheader').map((th) => th.textContent)).toEqual([
      'Name',
      'Role',
      'Phone',
      'Email',
      'Actions',
    ])
    const [, jordanRow, samRow] = within(table).getAllByRole('row')
    expect(cellText(jordanRow)).toEqual([
      'Jordan Lee',
      'Server',
      '(416) 555-0101',
      'jordan@example.com',
      '',
    ])
    expect(cellText(samRow)).toEqual(['Sam Rivera', 'Cook', '555-0102', 'sam@example.com', ''])
  })

  it('labels each cell with its column for the stacked mobile layout', async () => {
    handleStaffList(() => HttpResponse.json([jordan]))
    renderTable()

    const [, row] = within(await screen.findByRole('table')).getAllByRole('row')
    expect(within(row).getAllByRole('cell').map((cell) => cell.dataset.label)).toEqual([
      'Name',
      'Role',
      'Phone',
      'Email',
      'Actions',
    ])
  })

  it("calls onEdit with the row's staff member when its edit button is clicked", async () => {
    handleStaffList(() => HttpResponse.json([jordan, sam]))
    const { user, onEdit } = renderTable()
    await screen.findByRole('table')

    await user.click(screen.getByRole('button', { name: 'Edit Sam Rivera' }))

    expect(onEdit).toHaveBeenCalledExactlyOnceWith(sam)
    expect(screen.getByRole('button', { name: 'Edit Jordan Lee' })).toBeInTheDocument()
  })

  it("calls onDeactivate with the row's staff member when its deactivate button is clicked", async () => {
    handleStaffList(() => HttpResponse.json([jordan, sam]))
    const { user, onDeactivate, onEdit } = renderTable()
    await screen.findByRole('table')

    await user.click(screen.getByRole('button', { name: 'Deactivate Sam Rivera' }))

    expect(onDeactivate).toHaveBeenCalledExactlyOnceWith(sam)
    expect(onEdit).not.toHaveBeenCalled()
  })

  it('offers no deactivate button on the admin row, but still allows editing', async () => {
    handleStaffList(() => HttpResponse.json([admin, jordan]))
    renderTable()
    await screen.findByRole('table')

    expect(screen.getByRole('button', { name: 'Edit John Doe' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Deactivate John Doe' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Deactivate Jordan Lee' })).toBeInTheDocument()
  })

  it('shows an empty-roster message when there are no staff and no filters', async () => {
    handleStaffList(() => HttpResponse.json([]))
    renderTable()

    expect(await screen.findByText('No staff members yet.')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('shows a no-matches message when filters return nothing', async () => {
    handleStaffList(() => HttpResponse.json([]))
    renderTable({ role: 'Manager' })

    expect(await screen.findByText('No staff match these filters.')).toBeInTheDocument()
  })

  it('refetches with unchanged filters when refreshKey changes', async () => {
    let roster = [jordan]
    const { queries } = handleStaffList(() => HttpResponse.json(roster))
    const { rerender } = renderTable()
    await screen.findByRole('cell', { name: 'Jordan Lee' })

    roster = [jordan, sam]
    rerender({ refreshKey: 1 })

    expect(await screen.findByRole('cell', { name: 'Sam Rivera' })).toBeInTheDocument()
    expect(queries()).toEqual(['', ''])
  })

  it("shows the server's error message for client errors", async () => {
    handleStaffList(() =>
      HttpResponse.json({ error: 'You do not have access to staff.' }, { status: 403 }),
    )
    renderTable()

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
    renderTable()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Role must be Server, Cook, or Manager.',
    )
  })

  it('shows a generic message for server errors without leaking details', async () => {
    handleStaffList(() =>
      HttpResponse.json({ error: 'NullReferenceException at line 42' }, { status: 500 }),
    )
    renderTable()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(LOAD_FAILED_MESSAGE)
    expect(alert).not.toHaveTextContent('NullReferenceException')
  })

  it('shows a generic message for network failures', async () => {
    handleStaffList(() => HttpResponse.error())
    renderTable()

    expect(await screen.findByRole('alert')).toHaveTextContent(LOAD_FAILED_MESSAGE)
  })

  it('retries the fetch and recovers when "Try again" is clicked', async () => {
    let attempt = 0
    const { queries } = handleStaffList(() =>
      ++attempt === 1 ? HttpResponse.error() : HttpResponse.json([jordan]),
    )
    const { user } = renderTable()

    await user.click(await screen.findByRole('button', { name: 'Try again' }))

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByText('Loading staff…')).toBeInTheDocument()
    expect(await screen.findByRole('cell', { name: 'Jordan Lee' })).toBeInTheDocument()
    await waitFor(() => expect(queries()).toEqual(['', '']))
  })
})
