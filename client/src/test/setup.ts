import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterAll, afterEach, beforeAll } from 'vitest'
import { server } from './server'

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))

afterEach(() => {
  // Vitest globals are off, so Testing Library can't register its own auto-cleanup.
  cleanup()
  server.resetHandlers()
})

afterAll(() => server.close())
