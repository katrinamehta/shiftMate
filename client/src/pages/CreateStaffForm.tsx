import { useId, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import * as z from 'zod'
import { ApiError, userFacingErrorMessage } from '../api/client'
import { createStaff, STAFF_ROLES, type StaffMember } from '../api/staff'
import { isValidPhoneNumber } from '../lib/phone'
import './CreateStaffForm.css'

const CREATE_FAILED_MESSAGE = "Couldn't add this staff member. Please try again."

// Mirrors the server's CreateStaffRequest annotations and ASP.NET Core Identity's
// default password policy, so most mistakes are caught before a round trip.
const createStaffSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(200, 'Name must be 200 characters or fewer'),
  email: z.email('Enter a valid email address'),
  phoneNumber: z
    .string()
    .trim()
    .min(1, 'Phone number is required')
    .max(20, 'Phone number must be 20 characters or fewer')
    .refine(isValidPhoneNumber, 'Enter a 10-digit phone number, e.g. (416) 555-0123'),
  role: z.enum(STAFF_ROLES, 'Choose a role'),
  password: z
    .string()
    .min(6, 'Password must be at least 6 characters')
    .regex(/[a-z]/, 'Password needs a lowercase letter')
    .regex(/[A-Z]/, 'Password needs an uppercase letter')
    .regex(/\d/, 'Password needs a digit')
    .regex(/[^a-zA-Z0-9]/, 'Password needs a symbol'),
})

type CreateStaffInput = z.input<typeof createStaffSchema>
type CreateStaffValues = z.output<typeof createStaffSchema>

interface CreateStaffFormProps {
  onSuccess: (staff: StaffMember) => void
  onCancel: () => void
  // Reports when the create request starts and settles, e.g. so a surrounding
  // Modal can stop being dismissible while it's in flight.
  onPendingChange?: (pending: boolean) => void
}

export function CreateStaffForm({ onSuccess, onCancel, onPendingChange }: CreateStaffFormProps) {
  const idPrefix = useId()
  const [formError, setFormError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CreateStaffInput, unknown, CreateStaffValues>({
    resolver: zodResolver(createStaffSchema),
    // role is left unset so the placeholder option shows until one is chosen.
    defaultValues: { name: '', email: '', phoneNumber: '', password: '' },
  })

  async function submit(values: CreateStaffValues) {
    setFormError(null)
    onPendingChange?.(true)
    try {
      onSuccess(await createStaff(values))
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setError('email', { message: 'A staff member with this email already exists' }, { shouldFocus: true })
        return
      }
      setFormError(userFacingErrorMessage(err, CREATE_FAILED_MESSAGE))
    } finally {
      // Explicit rather than an effect on isSubmitting: onSuccess usually
      // unmounts this form, and an effect wouldn't get to report false.
      onPendingChange?.(false)
    }
  }

  const fieldId = (name: keyof CreateStaffInput) => `${idPrefix}-${name}`

  // Hints and errors sit outside the <label> and are linked with aria-describedby,
  // so they're announced with the field without becoming part of its name.
  const describe = (name: keyof CreateStaffInput, hasHint = false) => ({
    id: fieldId(name),
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby':
      [errors[name] && `${fieldId(name)}-error`, hasHint && `${fieldId(name)}-hint`]
        .filter(Boolean)
        .join(' ') || undefined,
  })

  const fieldError = (name: keyof CreateStaffInput) =>
    errors[name] && (
      <span id={`${fieldId(name)}-error`} className="staff-form__error" role="alert">
        {errors[name].message}
      </span>
    )

  return (
    <form className="staff-form" onSubmit={handleSubmit(submit)} noValidate>
      <div className="staff-form__field">
        <label htmlFor={fieldId('name')}>Full name</label>
        <input type="text" autoComplete="off" autoFocus {...describe('name')} {...register('name')} />
        {fieldError('name')}
      </div>

      <div className="staff-form__row">
        <div className="staff-form__field">
          <label htmlFor={fieldId('role')}>Role</label>
          <select {...describe('role')} {...register('role')}>
            <option value="">Select a role</option>
            {STAFF_ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          {fieldError('role')}
        </div>

        <div className="staff-form__field">
          <label htmlFor={fieldId('phoneNumber')}>Phone</label>
          <input
            type="tel"
            autoComplete="off"
            placeholder="(416) 555-0123"
            {...describe('phoneNumber')}
            {...register('phoneNumber')}
          />
          {fieldError('phoneNumber')}
        </div>
      </div>

      <div className="staff-form__field">
        <label htmlFor={fieldId('email')}>Email</label>
        <input type="email" autoComplete="off" {...describe('email')} {...register('email')} />
        {fieldError('email')}
      </div>

      <div className="staff-form__field">
        <label htmlFor={fieldId('password')}>Temporary password</label>
        <input
          type="password"
          autoComplete="new-password"
          {...describe('password', true)}
          {...register('password')}
        />
        {fieldError('password')}
        <span id={`${fieldId('password')}-hint`} className="staff-form__hint">
          At least 6 characters, with upper and lowercase letters, a digit and a symbol.
        </span>
      </div>

      {formError && (
        <p className="staff-form__error" role="alert">
          {formError}
        </p>
      )}

      <div className="staff-form__actions">
        <button type="button" className="staff-form__cancel" onClick={onCancel} disabled={isSubmitting}>
          Cancel
        </button>
        <button type="submit" className="staff-form__submit" disabled={isSubmitting}>
          {isSubmitting ? 'Adding…' : 'Add staff member'}
        </button>
      </div>
    </form>
  )
}
