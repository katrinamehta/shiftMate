import { useAuth } from '../auth/useAuth'

export function HomePage() {
  const { user } = useAuth()

  return (
    <section id="center">
      <h1>Welcome, {user?.name}</h1>
    </section>
  )
}
