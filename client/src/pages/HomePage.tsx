import { useAuth } from '../auth/useAuth'
import './HomePage.css'

export function HomePage() {
  const { user } = useAuth()
  const firstName = user?.staffName.split(' ')[0] ?? 'there'

  return (
    <section className="home">
      <p className="home__eyebrow">Front of house</p>
      <h1 className="home__title">Welcome back, {firstName}.</h1>
      <p className="home__subtitle">
        Your schedule will show up here once shifts are posted.
      </p>
    </section>
  )
}
