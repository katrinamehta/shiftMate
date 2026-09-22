import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import type { StaffMember } from '../api/staff'
import { apiUrl, server } from '../test/server'
import { CreateStaffForm } from './CreateStaffForm'

const created: StaffMember = {
  id: 7,
  name: 'Jordan Lee',
  email: 'jordan@example.com',
  role: 'Server',
  phoneNumber: '+14165550101',
  isActive: true,
}

// Serves POST /api/staff and records each JSON body the form sent.
function handleCreate(respond: () => Response | Promise<Response>) {
  const bodies: unknown[] = []
  server.use(
    http.post(apiUrl('/api/staff'), async ({ request }) => {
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
  render(<CreateStaffForm onSuccess={onSuccess} onCancel={onCancel} onPendingChange={onPendingChange} />)
  return { user, onSuccess, onCancel, onPendingChange }
}

async function fillValidForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Full name'), '  Jordan Lee ')
  await user.selectOptions(screen.getByLabelText('Role'), 'Server')
  await user.type(screen.getByLabelText('Phone'), ' (416) 555-0101 ')
  await user.type(screen.getByLabelText('Email'), 'jordan@example.com')
  await user.type(screen.getByLabelText('Temporary password'), 'Welcome1!')
}

const submitButton = () => screen.getByRole('button', { name: 'Add staff member' })

describe('CreateStaffForm', () => {
  it('focuses the name field first', () => {
    renderForm()

    expect(screen.getByLabelText('Full name')).toHaveFocus()
  })

  describe('validation', () => {
    it('shows a message for every missing field and sends nothing', async () => {
      const { bodies } = handleCreate(() => HttpResponse.json(created, { status: 201 }))
      const { user } = renderForm()

      await user.click(submitButton())

      expect(await screen.findByText('Name is required')).toBeInTheDocument()
      expect(screen.getByText('Choose a role')).toBeInTheDocument()
      expect(screen.getByText('Phone number is required')).toBeInTheDocument()
      expect(screen.getByText('Enter a valid email address')).toBeInTheDocument()
      expect(screen.getByText('Password must be at least 6 characters')).toBeInTheDocument()
      expect(bodies).toHaveLength(0)
    })

    it("rejects a password that doesn't meet the server's policy", async () => {
      const { user } = renderForm()

      await user.type(screen.getByLabelText('Temporary password'), 'welcome1')
      await user.click(submitButton())

      expect(await screen.findByText('Password needs an uppercase letter')).toBeInTheDocument()
    })

    it('rejects a phone number that is not a 10-digit North American number', async () => {
      const { user } = renderForm()

      await user.type(screen.getByLabelText('Phone'), '555-0101')
      await user.click(submitButton())

      expect(
        await screen.findByText('Enter a 10-digit phone number, e.g. (416) 555-0123'),
      ).toBeInTheDocument()
      expect(screen.getByLabelText('Phone')).toHaveAttribute('aria-invalid', 'true')
    })
  })

  it('posts the trimmed form and reports the created staff member', async () => {
    const { bodies } = handleCreate(() => HttpResponse.json(created, { status: 201 }))
    const { user, onSuccess } = renderForm()

    await fillValidForm(user)
    await user.click(submitButton())

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(created))
    expect(bodies).toEqual([
      {
        name: 'Jordan Lee',
        role: 'Server',
        phoneNumber: '(416) 555-0101',
        email: 'jordan@example.com',
        password: 'Welcome1!',
      },
    ])
  })

  it('disables the actions while the request is in flight', async () => {
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    handleCreate(async () => {
      await gate
      return HttpResponse.json(created, { status: 201 })
    })
    const { user, onSuccess, onPendingChange } = renderForm()

    await fillValidForm(user)
    await user.click(submitButton())

    expect(await screen.findByRole('button', { name: 'Adding…' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
    expect(onPendingChange.mock.calls).toEqual([[true]])

    release()
    await waitFor(() => expect(onSuccess).toHaveBeenCalled())
    expect(onPendingChange.mock.calls).toEqual([[true], [false]])
  })

  it('reports the request as settled when it fails', async () => {
    handleCreate(() => HttpResponse.json({ error: 'Nope' }, { status: 500 }))
    const { user, onPendingChange } = renderForm()

    await fillValidForm(user)
    await user.click(submitButton())

    await screen.findByRole('alert')
    expect(onPendingChange.mock.calls).toEqual([[true], [false]])
  })

  it('does not report pending when validation fails', async () => {
    const { user, onPendingChange } = renderForm()

    await user.click(submitButton())

    await screen.findByText('Name is required')
    expect(onPendingChange).not.toHaveBeenCalled()
  })

  it('flags and focuses the email field when it is already registered', async () => {
    handleCreate(() => HttpResponse.json({ error: 'Email already registered.' }, { status: 409 }))
    const { user, onSuccess } = renderForm()

    await fillValidForm(user)
    await user.click(submitButton())

    expect(await screen.findByText('A staff member with this email already exists')).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toHaveFocus()
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true')
    expect(onSuccess).not.toHaveBeenCalled()
  })

  it("shows the server's validation errors", async () => {
    handleCreate(() =>
      HttpResponse.json(
        { errors: ['Passwords must have at least one non alphanumeric character.'] },
        { status: 400 },
      ),
    )
    const { user } = renderForm()

    await fillValidForm(user)
    await user.click(submitButton())

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Passwords must have at least one non alphanumeric character.',
    )
  })

  it('shows a generic message for server errors without leaking details', async () => {
    handleCreate(() => HttpResponse.json({ error: 'DbUpdateException' }, { status: 500 }))
    const { user } = renderForm()

    await fillValidForm(user)
    await user.click(submitButton())

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Couldn't add this staff member. Please try again.",
    )
    expect(screen.queryByText('DbUpdateException')).not.toBeInTheDocument()
  })

  it('calls onCancel when Cancel is clicked', async () => {
    const { user, onCancel } = renderForm()

    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(onCancel).toHaveBeenCalledTimes(1)
  })
})
