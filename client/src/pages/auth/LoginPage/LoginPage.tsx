import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import * as z from 'zod'
import { useAuth } from '../../../auth/useAuth'
import { ApiError, userFacingErrorMessage } from '../../../api/client'
import './LoginPage.css'

const LOGIN_FAILED_MESSAGE = 'Something went wrong. Please try again.'

const timeFormatter = new Intl.DateTimeFormat('en-US', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

const loginSchema = z.object({
  email: z.email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
})

type LoginFormValues = z.infer<typeof loginSchema>

function useClock() {
  const [time, setTime] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setTime(new Date()), 1000)
    return () => clearInterval(id)
  }, [])
  return time
}

export function LoginPage() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const clock = useClock()

  const [serverError, setServerError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })

  if (user) {
    return <Navigate to="/" replace />
  }

  async function onSubmit(values: LoginFormValues) {
    setServerError(null)
    try {
      await login(values.email, values.password)
      navigate('/', { replace: true })
    } catch (err) {
      setServerError(
        err instanceof ApiError ? userFacingErrorMessage(err, LOGIN_FAILED_MESSAGE) : 'Could not reach the server.',
      )
    }
  }

  return (
    <div className="login">
      <div className="login__card">
        <div className="login__header">
          <span className="login__brand">ShiftMate</span>
          <time className="login__clock" dateTime={clock.toISOString()}>
            {timeFormatter.format(clock)}
          </time>
        </div>

        <form className="login__form" onSubmit={handleSubmit(onSubmit)} noValidate>
          <label className="login__field">
            <span>Email</span>
            <input type="email" autoComplete="username" {...register('email')} />
            {errors.email && (
              <span className="login__error" role="alert">
                {errors.email.message}
              </span>
            )}
          </label>

          <label className="login__field">
            <span>Password</span>
            <input type="password" autoComplete="current-password" {...register('password')} />
            {errors.password && (
              <span className="login__error" role="alert">
                {errors.password.message}
              </span>
            )}
          </label>

          {serverError && (
            <p className="login__error" role="alert">
              {serverError}
            </p>
          )}

          <button type="submit" className="login__submit" disabled={isSubmitting}>
            {isSubmitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  )
}
