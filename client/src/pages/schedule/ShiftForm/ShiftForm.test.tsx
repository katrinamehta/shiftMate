import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import type { Shift } from '../../../api/shifts'
import type { StaffMember } from '../../../api/staff'
import { apiUrl, server } from '../../../test/server'
import { ShiftForm } from './ShiftForm'

const jordan: StaffMember = {
  id: 1,
  name: 'Jordan Lee',
  email: 'jordan@example.com',
  role: 'Server',
  phoneNumber: '+14165550101',
  isActive: true,
  isAdmin: false,
}

const sam: StaffMember = { ...jordan, id: 2, name: 'Sam Rivera', email: 'sam@example.com', role: 'Cook' }

const created: Shift = {
  id: 10,
  date: '2030-01-07',
  startTime: '18:00',
  endTime: '02:00',
  endsNextDay: true,
  role: 'Server',
  assignedStaffId: 1,
  assignedStaffName: 'Jordan Lee',
  status: 'Assigned',
}

// Serves GET /api/staff filtered by ?role=, like the real endpoint.
function handleStaffList() {
  const roles: (string | null)[] = []
  server.use(
    http.get(apiUrl('/api/staff'), ({ request }) => {
      const role = new URL(request.url).searchParams.get('role')
      roles.push(role)
      return HttpResponse.json([jordan, sam].filter((member) => member.role === role))
    }),
  )
  return { roles }
}

// Serves POST /api/shifts and records each JSON body the form sent.
function handleCreate(respond: () => Response | Promise<Response>) {
  const bodies: unknown[] = []
  server.use(
    http.post(apiUrl('/api/shifts'), async ({ request }) => {
      bodies.push(await request.json())
      return respond()
    }),
  )
  return { bodies }
}

function renderForm() {
  const user = userEvent.setup()
  const onSuccess = vi.fn()
  const onCancel = vi.fn()
  const onPendingChange = vi.fn()
  render(<ShiftForm onSuccess={onSuccess} onCancel={onCancel} onPendingChange={onPendingChange} />)
  return { user, onSuccess, onCancel, onPendingChange }
}

async function fillTimes(user: ReturnType<typeof userEvent.setup>, start = '18:00', end = '02:00') {
  await user.type(screen.getByLabelText('Date'), '2030-01-07')
  await user.type(screen.getByLabelText('Start'), start)
  await user.type(screen.getByLabelText('End'), end)
}

async function chooseRole(user: ReturnType<typeof userEvent.setup>, role: string) {
  await user.selectOptions(screen.getByLabelText('Role'), role)
  await waitFor(() => expect(assignee()).toBeEnabled())
}

const assignee = () => screen.getByLabelText('Assign to')
const submitButton = () => screen.getByRole('button', { name: 'Create shift' })

describe('ShiftForm', () => {
  it('shows a message for every missing field and sends nothing', async () => {
    const { bodies } = handleCreate(() => HttpResponse.json(created, { status: 201 }))
    const { user } = renderForm()

    await user.click(submitButton())

    expect(await screen.findByText('Choose a date')).toBeInTheDocument()
    expect(screen.getByText('Choose a start time')).toBeInTheDocument()
    expect(screen.getByText('Choose an end time')).toBeInTheDocument()
    expect(screen.getByText('Choose a role')).toBeInTheDocument()
    expect(bodies).toHaveLength(0)
  })

  it('rejects an end time equal to the start time', async () => {
    const { user } = renderForm()

    await fillTimes(user, '09:00', '09:00')
    await user.click(submitButton())

    expect(await screen.findByText('End time must be different from the start time')).toBeInTheDocument()
  })

  it('notes when the shift runs past midnight', async () => {
    const { user } = renderForm()

    await fillTimes(user, '18:00', '02:00')

    expect(screen.getByText('Ends the next day.')).toBeInTheDocument()
  })

  it('keeps the assignee list disabled until a role is chosen', () => {
    renderForm()

    expect(assignee()).toBeDisabled()
    expect(screen.getByText('Choose a role to see who can take this shift.')).toBeInTheDocument()
  })

  it('only offers staff whose role matches the shift', async () => {
    const { roles } = handleStaffList()
    const { user } = renderForm()

    await chooseRole(user, 'Server')

    const options = within(assignee()).getAllByRole('option').map((option) => option.textContent)
    expect(options).toEqual(['Unassigned', 'Jordan Lee'])
    expect(roles).toEqual(['Server'])
  })

  it('says so when no staff have the chosen role', async () => {
    handleStaffList()
    const { user } = renderForm()

    await user.selectOptions(screen.getByLabelText('Role'), 'Manager')

    expect(await screen.findByText('No active managers yet.')).toBeInTheDocument()
  })

  it('sends the shift with its assignee and reports success', async () => {
    handleStaffList()
    const { bodies } = handleCreate(() => HttpResponse.json(created, { status: 201 }))
    const { user, onSuccess, onPendingChange } = renderForm()

    await fillTimes(user)
    await chooseRole(user, 'Server')
    await user.selectOptions(assignee(), 'Jordan Lee')
    await user.click(submitButton())

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(created))
    expect(bodies).toEqual([
      { date: '2030-01-07', startTime: '18:00', endTime: '02:00', role: 'Server', assignedStaffId: 1 },
    ])
    expect(onPendingChange).toHaveBeenNthCalledWith(1, true)
    expect(onPendingChange).toHaveBeenLastCalledWith(false)
  })

  it('sends a null assignee for an unassigned shift', async () => {
    handleStaffList()
    const { bodies } = handleCreate(() => HttpResponse.json({ ...created, assignedStaffId: null }, { status: 201 }))
    const { user, onSuccess } = renderForm()

    await fillTimes(user, '09:00', '17:00')
    await chooseRole(user, 'Cook')
    await user.click(submitButton())

    await waitFor(() => expect(onSuccess).toHaveBeenCalled())
    expect(bodies).toEqual([
      { date: '2030-01-07', startTime: '09:00', endTime: '17:00', role: 'Cook', assignedStaffId: null },
    ])
  })

  it('shows an overlap conflict on the assignee field', async () => {
    handleStaffList()
    handleCreate(() =>
      HttpResponse.json({ error: 'Jordan Lee already has a shift that overlaps this time.' }, { status: 409 }),
    )
    const { user, onSuccess } = renderForm()

    await fillTimes(user)
    await chooseRole(user, 'Server')
    await user.selectOptions(assignee(), 'Jordan Lee')
    await user.click(submitButton())

    expect(await screen.findByText('Jordan Lee already has a shift that overlaps this time.')).toBeInTheDocument()
    expect(assignee()).toHaveAttribute('aria-invalid', 'true')
    expect(onSuccess).not.toHaveBeenCalled()
  })

  it("shows the server's validation message", async () => {
    handleStaffList()
    handleCreate(() => HttpResponse.json({ errors: ["Shifts can't be created in the past."] }, { status: 400 }))
    const { user } = renderForm()

    await fillTimes(user)
    await chooseRole(user, 'Server')
    await user.click(submitButton())

    expect(await screen.findByText("Shifts can't be created in the past.")).toBeInTheDocument()
  })

  it('falls back to a friendly message on a server error', async () => {
    handleStaffList()
    handleCreate(() => new HttpResponse(null, { status: 500 }))
    const { user } = renderForm()

    await fillTimes(user)
    await chooseRole(user, 'Server')
    await user.click(submitButton())

    expect(await screen.findByText("Couldn't create this shift. Please try again.")).toBeInTheDocument()
  })
})

describe('ShiftForm (edit)', () => {
  function renderEditForm(shift: Shift = created) {
    const user = userEvent.setup()
    const onSuccess = vi.fn()
    const onCancel = vi.fn()
    const onPendingChange = vi.fn()
    render(<ShiftForm shift={shift} onSuccess={onSuccess} onCancel={onCancel} onPendingChange={onPendingChange} />)
    return { user, onSuccess, onCancel, onPendingChange }
  }

  const saveButton = () => screen.getByRole('button', { name: 'Save changes' })

  it('prefills every field from the shift being edited', () => {
    handleStaffList()
    renderEditForm()

    expect(screen.getByLabelText('Date')).toHaveValue('2030-01-07')
    expect(screen.getByLabelText('Start')).toHaveValue('18:00')
    expect(screen.getByLabelText('End')).toHaveValue('02:00')
    expect(screen.getByLabelText('Role')).toHaveValue('Server')
  })

  it('preselects the current assignee once the staff list loads', async () => {
    handleStaffList()
    renderEditForm()

    await waitFor(() => expect(assignee()).toBeEnabled())
    expect(assignee()).toHaveValue('1')
  })

  it('clears the assignee if they are no longer valid for the shift\'s role', async () => {
    // The shift's role is 'Server' and its assignedStaffId (1) is Jordan Lee,
    // but the staff list for 'Server' returned here doesn't include them —
    // e.g. their StaffRole changed to Cook since this shift was assigned.
    server.use(
      http.get(apiUrl('/api/staff'), ({ request }) => {
        const role = new URL(request.url).searchParams.get('role')
        return HttpResponse.json(role === 'Server' ? [] : [])
      }),
    )
    renderEditForm()

    await waitFor(() => expect(assignee()).toBeEnabled())

    expect(assignee()).toHaveValue('')
  })

  it('does not resubmit the original assignee after switching to a different role', async () => {
    handleStaffList()
    const bodies: unknown[] = []
    server.use(
      http.put(apiUrl('/api/shifts/10'), async ({ request }) => {
        bodies.push(await request.json())
        return HttpResponse.json({ ...created, role: 'Cook', assignedStaffId: null })
      }),
    )
    const { user } = renderEditForm()
    await waitFor(() => expect(assignee()).toBeEnabled())
    expect(assignee()).toHaveValue('1')

    await user.selectOptions(screen.getByLabelText('Role'), 'Cook')
    await waitFor(() => expect(assignee()).toBeEnabled())
    expect(assignee()).toHaveValue('')

    await user.click(saveButton())

    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]).toMatchObject({ role: 'Cook', assignedStaffId: null })
  })

  it('saves changes with PUT and reports success', async () => {
    handleStaffList()
    const bodies: unknown[] = []
    server.use(
      http.put(apiUrl('/api/shifts/10'), async ({ request }) => {
        bodies.push(await request.json())
        return HttpResponse.json({ ...created, startTime: '19:00' })
      }),
    )
    const { user, onSuccess } = renderEditForm()
    await waitFor(() => expect(assignee()).toBeEnabled())

    const start = screen.getByLabelText('Start')
    await user.clear(start)
    await user.type(start, '19:00')
    await user.click(saveButton())

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith({ ...created, startTime: '19:00' }))
    expect(bodies).toEqual([
      { date: '2030-01-07', startTime: '19:00', endTime: '02:00', role: 'Server', assignedStaffId: 1 },
    ])
  })

  it("shows the server's error on save", async () => {
    handleStaffList()
    server.use(
      http.put(apiUrl('/api/shifts/10'), () =>
        HttpResponse.json({ errors: ["This shift has already started and can't be changed."] }, { status: 400 }),
      ),
    )
    const { user } = renderEditForm()
    await waitFor(() => expect(assignee()).toBeEnabled())

    await user.click(saveButton())

    expect(await screen.findByText("This shift has already started and can't be changed.")).toBeInTheDocument()
  })
})
