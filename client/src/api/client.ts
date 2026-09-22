const API_BASE_URL = import.meta.env.VITE_API_URL

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

type ApiFetchOptions = Omit<RequestInit, 'body'> & { body?: unknown }

export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const { body, headers, ...rest } = options
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    credentials: 'include',
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })

  if (!response.ok) {
    throw new ApiError(response.status, await extractErrorMessage(response))
  }
  // Bare `Ok()` results (e.g. /logout) return 200 with an empty body, not 204,
  // so parse defensively rather than assuming any non-204 success has JSON.
  const text = await response.text()
  return (text ? JSON.parse(text) : undefined) as T
}

async function extractErrorMessage(response: Response): Promise<string> {
  try {
    const data: unknown = await response.json()
    if (data && typeof data === 'object') {
      if ('error' in data && typeof data.error === 'string') {
        return data.error
      }
      // ASP.NET Core's default [ApiController] model-validation response shape.
      if ('errors' in data && data.errors && typeof data.errors === 'object') {
        const firstError = Object.values(data.errors as Record<string, unknown>)[0]
        if (Array.isArray(firstError) && typeof firstError[0] === 'string') {
          return firstError[0]
        }
      }
      if ('title' in data && typeof data.title === 'string') {
        return data.title
      }
    }
  } catch {
    // Bare 401s from the cookie middleware (e.g. Logout() while already
    // signed out) carry no JSON body.
  }
  return response.statusText || 'Request failed'
}
