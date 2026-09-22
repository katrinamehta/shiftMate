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
    const body = data as { error?: unknown; title?: unknown; errors?: Record<string, string[]> }
    if (typeof body.error === 'string') return body.error
    if (typeof body.title === 'string') {
      const firstFieldError = body.errors && Object.values(body.errors)[0]?.[0]
      return firstFieldError ?? body.title
    }
  }
  return statusText || 'Something went wrong.'
}

export async function apiRequest<T>(path: string, config?: AxiosRequestConfig): Promise<T> {
  try {
    const response = await api.request<T>({ url: path, ...config })
    return (response.data === '' ? undefined : response.data) as T
  } catch (err) {
    if (axios.isAxiosError(err) && err.response) {
      const { status, data, statusText } = err.response
      throw new ApiError(status, parseErrorMessage(data, statusText))
    }
    throw err
  }
}
