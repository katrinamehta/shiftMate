import { useEffect, useState } from 'react'
import { userFacingErrorMessage } from '../api/client'
import { listStaff, STAFF_ROLES, type StaffMember, type StaffRole } from '../api/staff'
import './UsersPage.css'

const SEARCH_DEBOUNCE_MS = 250
const LOAD_FAILED_MESSAGE = "Couldn't load staff. Please try again."

export function UsersPage() {
  const [search, setSearch] = useState('')
  const [role, setRole] = useState<StaffRole | ''>('')
  const [staff, setStaff] = useState<StaffMember[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Bumped by "Try again" to re-run the fetch effect with unchanged filters.
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(() => {
      listStaff({ search, role }, controller.signal)
        .then((result) => {
          setStaff(result)
          setError(null)
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted) return
          setError(userFacingErrorMessage(err, LOAD_FAILED_MESSAGE))
        })
    }, SEARCH_DEBOUNCE_MS)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [search, role, reloadKey])

  const retry = () => {
    setError(null)
    setStaff(null)
    setReloadKey((key) => key + 1)
  }

  const isFiltered = search.trim() !== '' || role !== ''

  return (
    <section className="staff">
      <header className="staff__header">
        <p className="staff__eyebrow">Back of house</p>
        <h1 className="staff__title">Staff</h1>
      </header>

      <div className="staff__filters" role="search">
        <label className="staff__field staff__field--search">
          Search by name
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="e.g. Jordan"
            autoComplete="off"
          />
        </label>
        <label className="staff__field">
          Role
          <select value={role} onChange={(e) => setRole(e.target.value as StaffRole | '')}>
            <option value="">All roles</option>
            {STAFF_ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error && (
        <div className="staff__error" role="alert">
          <p className="staff__message staff__message--error">{error}</p>
          <button type="button" className="staff__retry" onClick={retry}>
            Try again
          </button>
        </div>
      )}

      {!error && staff === null && <p className="staff__message">Loading staff…</p>}

      {!error && staff?.length === 0 && (
        <p className="staff__message">
          {isFiltered ? 'No staff match these filters.' : 'No staff members yet.'}
        </p>
      )}

      {!error && staff && staff.length > 0 && (
        <table className="staff__table">
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Role</th>
              <th scope="col">Phone</th>
              <th scope="col">Email</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {staff.map((member) => (
              <tr key={member.id} className={member.isActive ? undefined : 'staff__row--inactive'}>
                <td data-label="Name" className="staff__name">
                  {member.name}
                </td>
                <td data-label="Role">
                  <span className="staff__role">{member.role}</span>
                </td>
                <td data-label="Phone" className="staff__mono">
                  {member.phoneNumber}
                </td>
                <td data-label="Email" className="staff__email">
                  {member.email}
                </td>
                <td data-label="Status">
                  <span
                    className={`staff__status staff__status--${member.isActive ? 'active' : 'inactive'}`}
                  >
                    {member.isActive ? 'Active' : 'Inactive'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
