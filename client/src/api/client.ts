import axios, { type AxiosRequestConfig } from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  withCredentials: true,
})

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

// Server-side (5xx) and network failures carry no message the user can act on,
// so they get the caller's friendly fallback. Client errors (4xx) keep the
// server's message, since it explains what to fix.
export function userFacingErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError && err.status < 500) return err.message
  return fallback
}

function parseErrorMessage(data: unknown, statusText: string): string {
  if (data && typeof data === 'object') {
    const body = data as { error?: unknown; title?: unknown; errors?: unknown }
    if (typeof body.error === 'string') return body.error
    // Service-level failures (e.g. Identity password rules) arrive as a flat list.
    if (Array.isArray(body.errors) && body.errors.length > 0) return body.errors.join(' ')
    if (typeof body.title === 'string') {
      const fieldErrors = body.errors as Record<string, string[]> | undefined
      const firstFieldError = fieldErrors && Object.values(fieldErrors)[0]?.[0]
      return firstFieldError ?? body.title
    }
  }
  return statusText || 'Something went wrong.'
}

// Called when an authenticated request is rejected with 401 — the session
// cookie expired, was revoked (e.g. the staff member was deactivated), or was
// never there. AuthProvider registers one that signs the UI out.
let unauthorizedHandler: (() => void) | null = null

export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler
}

interface ApiRequestOptions {
  // For requests where 401 is an ordinary answer rather than a lost session,
  // e.g. a login attempt with the wrong password.
  ignoreUnauthorized?: boolean
}

export async function apiRequest<T>(
  path: string,
  config?: AxiosRequestConfig,
  { ignoreUnauthorized = false }: ApiRequestOptions = {},
): Promise<T> {
  try {
    const response = await api.request<T>({ url: path, ...config })
    return (response.data === '' ? undefined : response.data) as T
  } catch (err) {
    if (axios.isAxiosError(err) && err.response) {
      const { status, data, statusText } = err.response
      if (status === 401 && !ignoreUnauthorized) unauthorizedHandler?.()
      throw new ApiError(status, parseErrorMessage(data, statusText))
    }
    throw err
  }
}
