import { useEffect, useId, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import * as z from 'zod'
import { ApiError, userFacingErrorMessage } from '../../../api/client'
import { createShift, updateShift, type Shift } from '../../../api/shifts'
import { listStaff, type StaffMember } from '../../../api/staff'
import { STAFF_ROLES, type StaffRole } from '../../../constants/staffRole'
import { todayLocal } from '../../../lib/dates'
import './ShiftForm.css'

const CREATE_FAILED_MESSAGE = "Couldn't create this shift. Please try again."
const UPDATE_FAILED_MESSAGE = "Couldn't save changes to this shift. Please try again."
const STAFF_LOAD_FAILED_MESSAGE = "Couldn't load staff for this role."

// Mirrors the server's own checks, so most mistakes are caught before a round
// trip. The server still decides "in the past", in the restaurant's timezone.
const shiftFields = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a date'),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Choose a start time'),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, 'Choose an end time'),
  role: z.enum(STAFF_ROLES, 'Choose a role'),
  // '' is "Unassigned". Undefined while the select is disabled (no role yet),
  // since react-hook-form reads disabled fields as undefined.
  assignedStaffId: z
    .string()
    .optional()
    .transform((value) => (value ? Number(value) : null)),
})

const shiftSchema = shiftFields.refine((values) => values.startTime !== values.endTime, {
  path: ['endTime'],
  message: 'End time must be different from the start time',
  // Runs once both times are valid, even while other fields (e.g. role) aren't,
  // so every problem shows on the first submit.
  when: (payload) =>
    shiftFields.pick({ startTime: true, endTime: true }).safeParse(payload.value).success,
})

type ShiftFormInput = z.input<typeof shiftSchema>
type ShiftFormValues = z.output<typeof shiftSchema>

interface ShiftFormProps {
  // The shift being edited; omit to create a new one.
  shift?: Shift
  onSuccess: (shift: Shift) => void
  onCancel: () => void
  // Reports when the save request starts and settles, e.g. so a surrounding
  // Modal can stop being dismissible while it's in flight.
  onPendingChange?: (pending: boolean) => void
}

export function ShiftForm({ shift, onSuccess, onCancel, onPendingChange }: ShiftFormProps) {
  const idPrefix = useId()
  const [formError, setFormError] = useState<string | null>(null)
  const isEdit = shift !== undefined
  // The last staff lookup, tagged with the role it was for, so a stale result
  // from a previously chosen role is never shown as the current one.
  const [lookup, setLookup] = useState<{ role: StaffRole; staff: StaffMember[]; error: string | null } | null>(
    null,
  )

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<ShiftFormInput, unknown, ShiftFormValues>({
    resolver: zodResolver(shiftSchema),
    defaultValues: shift
      ? {
          date: shift.date,
          startTime: shift.startTime,
          endTime: shift.endTime,
          role: shift.role,
          assignedStaffId: shift.assignedStaffId ? String(shift.assignedStaffId) : '',
        }
      : // role is left unset so the placeholder option shows until one is chosen.
        { date: '', startTime: '', endTime: '', assignedStaffId: '' },
  })

  const [role, startTime, endTime] = useWatch({ control, name: ['role', 'startTime', 'endTime'] })
  const endsNextDay = startTime !== '' && endTime !== '' && endTime < startTime

  // Only staff whose role matches can take the shift — the server enforces the
  // same rule — so the assignee list follows the chosen role. Runs on mount in
  // edit mode too, since the role field starts pre-filled.
  useEffect(() => {
    if (!role) return
    const controller = new AbortController()
    listStaff({ role, signal: controller.signal })
      .then((staff) => setLookup({ role, staff, error: null }))
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        setLookup({ role, staff: [], error: userFacingErrorMessage(err, STAFF_LOAD_FAILED_MESSAGE) })
      })
    return () => controller.abort()
  }, [role])

  // Active staff with the chosen role; null while that role's list is loading.
  const current = role && lookup?.role === role ? lookup : null
  const candidates = !role ? [] : (current?.staff ?? null)

  // Preselects the shift's current assignee once its role's staff list loads
  // — or clears the field if that assignee is no longer valid for the role
  // (e.g. their StaffRole changed since this shift was assigned; editing a
  // staff member's role doesn't unassign their existing future shifts).
  // Guarded on the role still matching the shift's original role so that
  // changing the role away (which already clears assignedStaffId via the
  // Role select's onChange) is never silently undone by this effect firing
  // again once the new role's staff list resolves. Switching back to the
  // original role re-applies the original assignee (or clears it again if
  // they're still not a valid candidate), which is intended.
  useEffect(() => {
    if (!isEdit || role !== shift.role || !candidates) return
    const stillValid = shift.assignedStaffId !== null && candidates.some((member) => member.id === shift.assignedStaffId)
    setValue('assignedStaffId', stillValid ? String(shift.assignedStaffId) : '')
  }, [isEdit, shift, role, candidates, setValue])

  async function submit(values: ShiftFormValues) {
    setFormError(null)
    onPendingChange?.(true)
    try {
      onSuccess(await (shift ? updateShift(shift.id, values) : createShift(values)))
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setError('assignedStaffId', { message: err.message }, { shouldFocus: true })
        return
      }
      setFormError(userFacingErrorMessage(err, isEdit ? UPDATE_FAILED_MESSAGE : CREATE_FAILED_MESSAGE))
    } finally {
      // Explicit rather than an effect on isSubmitting: onSuccess usually
      // unmounts this form, and an effect wouldn't get to report false.
      onPendingChange?.(false)
    }
  }

  const fieldId = (name: keyof ShiftFormInput) => `${idPrefix}-${name}`

  // Hints and errors sit outside the <label> and are linked with aria-describedby,
  // so they're announced with the field without becoming part of its name.
  const describe = (name: keyof ShiftFormInput, hasHint = false) => ({
    id: fieldId(name),
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby':
      [errors[name] && `${fieldId(name)}-error`, hasHint && `${fieldId(name)}-hint`]
        .filter(Boolean)
        .join(' ') || undefined,
  })

  const fieldError = (name: keyof ShiftFormInput) =>
    errors[name] && (
      <span id={`${fieldId(name)}-error`} className="shift-form__error" role="alert">
        {errors[name].message}
      </span>
    )

  const assigneeHint = current?.error
    ? current.error
    : !role
      ? 'Choose a role to see who can take this shift.'
      : candidates?.length === 0
        ? `No active ${role.toLowerCase()}s yet.`
        : null

  const submitLabel = isEdit
    ? isSubmitting
      ? 'Saving…'
      : 'Save changes'
    : isSubmitting
      ? 'Creating…'
      : 'Create shift'

  return (
    <form className="shift-form" onSubmit={handleSubmit(submit)} noValidate>
      <div className="shift-form__field">
        <label htmlFor={fieldId('date')}>Date</label>
        <input type="date" min={todayLocal()} autoFocus {...describe('date')} {...register('date')} />
        {fieldError('date')}
      </div>

      <div className="shift-form__row">
        <div className="shift-form__field">
          <label htmlFor={fieldId('startTime')}>Start</label>
          <input type="time" {...describe('startTime')} {...register('startTime')} />
          {fieldError('startTime')}
        </div>

        <div className="shift-form__field">
          <label htmlFor={fieldId('endTime')}>End</label>
          <input type="time" {...describe('endTime', endsNextDay)} {...register('endTime')} />
          {fieldError('endTime')}
          {endsNextDay && (
            <span id={`${fieldId('endTime')}-hint`} className="shift-form__hint">
              Ends the next day.
            </span>
          )}
        </div>
      </div>

      <div className="shift-form__row">
        <div className="shift-form__field">
          <label htmlFor={fieldId('role')}>Role</label>
          <select
            {...describe('role')}
            {...register('role', {
              // The previous pick won't have the new role, so start over.
              onChange: () => setValue('assignedStaffId', ''),
            })}
          >
            <option value="">Select a role</option>
            {STAFF_ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          {fieldError('role')}
        </div>

        <div className="shift-form__field">
          <label htmlFor={fieldId('assignedStaffId')}>Assign to</label>
          <select
            disabled={!role || candidates === null}
            {...describe('assignedStaffId', assigneeHint !== null)}
            {...register('assignedStaffId')}
          >
            <option value="">{candidates === null ? 'Loading staff…' : 'Unassigned'}</option>
            {candidates?.map((member) => (
              <option key={member.id} value={String(member.id)}>
                {member.name}
              </option>
            ))}
          </select>
          {fieldError('assignedStaffId')}
          {assigneeHint && (
            <span id={`${fieldId('assignedStaffId')}-hint`} className="shift-form__hint">
              {assigneeHint}
            </span>
          )}
        </div>
      </div>

      {formError && (
        <p className="shift-form__error" role="alert">
          {formError}
        </p>
      )}

      <div className="shift-form__actions">
        <button type="button" className="shift-form__cancel" onClick={onCancel} disabled={isSubmitting}>
          Cancel
        </button>
        <button type="submit" className="shift-form__submit" disabled={isSubmitting}>
          {submitLabel}
        </button>
      </div>
    </form>
  )
}
