import { useEffect, useState } from 'react'
import './App.css'

function App() {
  const [healthStatus, setHealthStatus] = useState('Checking API health...')

  useEffect(() => {
    fetch(`${import.meta.env.VITE_API_URL}/health`)
      .then((res) => res.text())
      .then((text) => setHealthStatus(`API health: ${text}`))
      .catch(() => setHealthStatus('API health: unreachable'))
  }, [])

  return (
    <section id="center">
      <h1>ShiftMate</h1>
      <p>{healthStatus}</p>
    </section>
  )
}

export default App
