import { setupServer } from 'msw/node'

// No default handlers: each test declares the responses it depends on with
// server.use(), and any request it didn't anticipate fails the test.
export const server = setupServer()

// Handlers must use full URLs so they match what axios sends via its baseURL.
export const apiUrl = (path: string) => `${import.meta.env.VITE_API_URL}${path}`
