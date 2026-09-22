const API_URL = import.meta.env.VITE_API_URL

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

async function parseErrorMessage(response: Response): Promise<string> {
  try {
    const data = await response.json()
    if (typeof data.error === 'string') return data.error
    if (typeof data.title === 'string') {
      const errors = data.errors as Record<string, string[]> | undefined
      const firstFieldError = errors && Object.values(errors)[0]?.[0]
      return firstFieldError ?? data.title
    }
  } catch {
    // Response had no JSON body — fall through to the status text.
  }
  return response.statusText || 'Something went wrong.'
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  })

  if (!response.ok) {
    throw new ApiError(response.status, await parseErrorMessage(response))
  }

  const text = await response.text()
  return (text ? JSON.parse(text) : undefined) as T
}
