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
  phoneNumber: '+14165550101',
  isActive: true,
  isAdmin: false,
}

const sam: StaffMember = {
  id: 2,
  name: 'Sam Rivera',
  email: 'sam@example.com',
  role: 'Cook',
  phoneNumber: '+14165550102',
  isActive: true,
  isAdmin: false,
}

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
  it('opens the add staff dialog when Add staff is clicked', async () => {
    handleStaffList(() => HttpResponse.json([jordan]))
    const { user } = renderPage()
    await screen.findByRole('table')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Add staff' }))

    const dialog = screen.getByRole('dialog', { name: 'Add staff member' })
    expect(dialog).toHaveAttribute('open')
    expect(within(dialog).getByLabelText('Full name')).toBeInTheDocument()
  })

  it('hides the add staff dialog when clicking outside it', async () => {
    handleStaffList(() => HttpResponse.json([jordan]))
    const { user } = renderPage()
    await screen.findByRole('table')
    await user.click(screen.getByRole('button', { name: 'Add staff' }))

    // Backdrop clicks land on the <dialog> element itself.
    await user.click(screen.getByRole('dialog'))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('keeps the add staff dialog open when clicking inside it', async () => {
    handleStaffList(() => HttpResponse.json([jordan]))
    const { user } = renderPage()
    await screen.findByRole('table')
    await user.click(screen.getByRole('button', { name: 'Add staff' }))
    const dialog = screen.getByRole('dialog', { name: 'Add staff member' })

    await user.click(within(dialog).getByLabelText('Full name'))

    expect(screen.getByRole('dialog', { name: 'Add staff member' })).toBeInTheDocument()
  })

  it('adds a staff member through the modal and refreshes the list', async () => {
    let roster = [jordan]
    const { queries } = handleStaffList(() => HttpResponse.json(roster))
    server.use(
      http.post(apiUrl('/api/staff'), () => {
        roster = [jordan, sam]
        return HttpResponse.json(sam, { status: 201 })
      }),
    )
    const { user } = renderPage()
    await screen.findByRole('cell', { name: 'Jordan Lee' })

    await user.click(screen.getByRole('button', { name: 'Add staff' }))
    const dialog = screen.getByRole('dialog', { name: 'Add staff member' })
    await user.type(within(dialog).getByLabelText('Full name'), 'Sam Rivera')
    await user.selectOptions(within(dialog).getByLabelText('Role'), 'Cook')
    await user.type(within(dialog).getByLabelText('Phone'), '416-555-0102')
    await user.type(within(dialog).getByLabelText('Email'), 'sam@example.com')
    await user.type(within(dialog).getByLabelText('Temporary password'), 'Welcome1!')
    await user.click(within(dialog).getByRole('button', { name: 'Add staff member' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Sam Rivera was added to the roster.')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await screen.findByRole('cell', { name: 'Sam Rivera' })).toBeInTheDocument()
    expect(queries()).toEqual(['', ''])
  })

  it('keeps the modal open on a backdrop click while the create is in flight', async () => {
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    handleStaffList(() => HttpResponse.json([jordan]))
    server.use(
      http.post(apiUrl('/api/staff'), async () => {
        await gate
        return HttpResponse.json(sam, { status: 201 })
      }),
    )
    const { user } = renderPage()
    await screen.findByRole('table')

    await user.click(screen.getByRole('button', { name: 'Add staff' }))
    const dialog = screen.getByRole('dialog', { name: 'Add staff member' })
    await user.type(within(dialog).getByLabelText('Full name'), 'Sam Rivera')
    await user.selectOptions(within(dialog).getByLabelText('Role'), 'Cook')
    await user.type(within(dialog).getByLabelText('Phone'), '416-555-0102')
    await user.type(within(dialog).getByLabelText('Email'), 'sam@example.com')
    await user.type(within(dialog).getByLabelText('Temporary password'), 'Welcome1!')
    await user.click(within(dialog).getByRole('button', { name: 'Add staff member' }))
    await within(dialog).findByRole('button', { name: 'Adding…' })

    await user.click(dialog)
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    release()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    // Dismissible again on the next open.
    await user.click(screen.getByRole('button', { name: 'Add staff' }))
    await user.click(screen.getByRole('dialog'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('closes the modal without adding anyone when cancelled', async () => {
    handleStaffList(() => HttpResponse.json([jordan]))
    const { user } = renderPage()
    await screen.findByRole('table')

    await user.click(screen.getByRole('button', { name: 'Add staff' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it("opens the edit dialog prefilled with the row's staff member", async () => {
    handleStaffList(() => HttpResponse.json([jordan, sam]))
    const { user } = renderPage()
    await screen.findByRole('table')

    await user.click(screen.getByRole('button', { name: 'Edit Jordan Lee' }))

    const dialog = screen.getByRole('dialog', { name: 'Edit staff member' })
    expect(within(dialog).getByLabelText('Full name')).toHaveValue('Jordan Lee')
    expect(within(dialog).getByLabelText('Email')).toHaveValue('jordan@example.com')
    expect(within(dialog).getByLabelText('New password')).toHaveValue('')
  })

  it('saves an edit through the modal and refreshes the list', async () => {
    let roster = [jordan]
    const { queries } = handleStaffList(() => HttpResponse.json(roster))
    const bodies: unknown[] = []
    server.use(
      http.put(apiUrl('/api/staff/1'), async ({ request }) => {
        bodies.push(await request.json())
        const updated = { ...jordan, name: 'Jordan Leigh' }
        roster = [updated]
        return HttpResponse.json(updated)
      }),
    )
    const { user } = renderPage()
    await screen.findByRole('cell', { name: 'Jordan Lee' })

    await user.click(screen.getByRole('button', { name: 'Edit Jordan Lee' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit staff member' })
    const name = within(dialog).getByLabelText('Full name')
    await user.clear(name)
    await user.type(name, 'Jordan Leigh')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Jordan Leigh was updated.')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await screen.findByRole('cell', { name: 'Jordan Leigh' })).toBeInTheDocument()
    expect(bodies).toEqual([
      { name: 'Jordan Leigh', role: 'Server', phoneNumber: '(416) 555-0101', email: 'jordan@example.com' },
    ])
    expect(queries()).toEqual(['', ''])
  })

  it('closes the edit dialog without saving when cancelled', async () => {
    handleStaffList(() => HttpResponse.json([jordan]))
    const { user } = renderPage()
    await screen.findByRole('table')

    await user.click(screen.getByRole('button', { name: 'Edit Jordan Lee' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('deactivates a staff member after confirmation and drops them from the list', async () => {
    let roster = [jordan, sam]
    const { queries } = handleStaffList(() => HttpResponse.json(roster))
    const deactivated: string[] = []
    server.use(
      http.post(apiUrl('/api/staff/:id/deactivate'), ({ params }) => {
        deactivated.push(String(params.id))
        roster = [jordan]
        return HttpResponse.json({ ...sam, isActive: false })
      }),
    )
    const { user } = renderPage()
    await screen.findByRole('cell', { name: 'Sam Rivera' })

    await user.click(screen.getByRole('button', { name: 'Deactivate Sam Rivera' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Deactivate staff member' })
    expect(dialog).toHaveAccessibleDescription(expect.stringContaining('Sam Rivera will no longer be able to sign in'))
    await user.click(within(dialog).getByRole('button', { name: 'Deactivate' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Sam Rivera was deactivated.')
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('cell', { name: 'Sam Rivera' })).not.toBeInTheDocument())
    expect(screen.getByRole('cell', { name: 'Jordan Lee' })).toBeInTheDocument()
    expect(deactivated).toEqual(['2'])
    expect(queries()).toEqual(['', ''])
  })

  it('closes the deactivate dialog without a request when cancelled', async () => {
    handleStaffList(() => HttpResponse.json([jordan]))
    const deactivated: unknown[] = []
    server.use(
      http.post(apiUrl('/api/staff/:id/deactivate'), ({ params }) => {
        deactivated.push(params.id)
        return HttpResponse.json(jordan)
      }),
    )
    const { user } = renderPage()
    await screen.findByRole('table')

    await user.click(screen.getByRole('button', { name: 'Deactivate Jordan Lee' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(screen.getByRole('cell', { name: 'Jordan Lee' })).toBeInTheDocument()
    expect(deactivated).toEqual([])
  })

  it('keeps the deactivate dialog locked while the request is in flight', async () => {
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    handleStaffList(() => HttpResponse.json([jordan]))
    server.use(
      http.post(apiUrl('/api/staff/:id/deactivate'), async () => {
        await gate
        return HttpResponse.json({ ...jordan, isActive: false })
      }),
    )
    const { user } = renderPage()
    await screen.findByRole('table')

    await user.click(screen.getByRole('button', { name: 'Deactivate Jordan Lee' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Deactivate staff member' })
    await user.click(within(dialog).getByRole('button', { name: 'Deactivate' }))

    expect(await within(dialog).findByRole('button', { name: 'Deactivating…' })).toBeDisabled()
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeDisabled()
    await user.click(dialog)
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()

    release()
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
  })

  it("shows the server's reason when it refuses, and clears it on the next open", async () => {
    handleStaffList(() => HttpResponse.json([jordan]))
    server.use(
      http.post(apiUrl('/api/staff/:id/deactivate'), () =>
        HttpResponse.json({ error: "The admin account can't be deactivated." }, { status: 400 }),
      ),
    )
    const { user } = renderPage()
    await screen.findByRole('table')

    await user.click(screen.getByRole('button', { name: 'Deactivate Jordan Lee' }))
    const dialog = screen.getByRole('alertdialog')
    await user.click(within(dialog).getByRole('button', { name: 'Deactivate' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      "The admin account can't be deactivated.",
    )
    expect(within(dialog).getByRole('button', { name: 'Deactivate' })).toBeEnabled()
    expect(screen.getByRole('status')).toBeEmptyDOMElement()

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await user.click(screen.getByRole('button', { name: 'Deactivate Jordan Lee' }))
    expect(within(screen.getByRole('alertdialog')).queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows a generic message when deactivation fails on the server', async () => {
    handleStaffList(() => HttpResponse.json([jordan]))
    server.use(
      http.post(apiUrl('/api/staff/:id/deactivate'), () =>
        HttpResponse.json({ error: 'DbUpdateException' }, { status: 500 }),
      ),
    )
    const { user } = renderPage()
    await screen.findByRole('table')

    await user.click(screen.getByRole('button', { name: 'Deactivate Jordan Lee' }))
    const dialog = screen.getByRole('alertdialog')
    await user.click(within(dialog).getByRole('button', { name: 'Deactivate' }))

    const alert = await within(dialog).findByRole('alert')
    expect(alert).toHaveTextContent("Couldn't deactivate this staff member. Please try again.")
    expect(alert).not.toHaveTextContent('DbUpdateException')
  })
})
