import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterAll, afterEach, beforeAll } from 'vitest'
import { server } from './server'

// jsdom implements <dialog> but not its modal API. This covers what components
// rely on (open state plus the close event); focus trapping isn't emulated.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true
}
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  if (!this.open) return
  this.open = false
  this.dispatchEvent(new Event('close'))
}

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))

afterEach(() => {
  // Vitest globals are off, so Testing Library can't register its own auto-cleanup.
  cleanup()
  server.resetHandlers()
})

afterAll(() => server.close())
