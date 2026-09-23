import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiUrl, server } from '../test/server'
import { ApiError, apiRequest, setUnauthorizedHandler } from './client'

function respondWith(status: number) {
  server.use(http.get(apiUrl('/api/ping'), () => HttpResponse.json({ error: 'Nope' }, { status })))
}

afterEach(() => setUnauthorizedHandler(null))

describe('apiRequest', () => {
  it('calls the unauthorized handler, then rejects, when a request comes back 401', async () => {
    const onUnauthorized = vi.fn()
    setUnauthorizedHandler(onUnauthorized)
    respondWith(401)

    await expect(apiRequest('/api/ping')).rejects.toEqual(new ApiError(401, 'Nope'))
    expect(onUnauthorized).toHaveBeenCalledTimes(1)
  })

  it('skips the handler when the caller expects 401 as an ordinary answer', async () => {
    const onUnauthorized = vi.fn()
    setUnauthorizedHandler(onUnauthorized)
    respondWith(401)

    await expect(apiRequest('/api/ping', undefined, { ignoreUnauthorized: true })).rejects.toBeInstanceOf(
      ApiError,
    )
    expect(onUnauthorized).not.toHaveBeenCalled()
  })

  it.each([403, 404, 500])('does not call the handler for a %i', async (status) => {
    const onUnauthorized = vi.fn()
    setUnauthorizedHandler(onUnauthorized)
    respondWith(status)

    await expect(apiRequest('/api/ping')).rejects.toBeInstanceOf(ApiError)
    expect(onUnauthorized).not.toHaveBeenCalled()
  })
})
