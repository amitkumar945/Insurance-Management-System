import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { Alert, Button, Field, Input } from '../components/ui'
import { errorMessage } from '../services/client'

const DEMO_LOGINS = [
  { role: 'Administrator', email: 'admin@insurance.com', password: 'Admin@123' },
  { role: 'Insurance Agent', email: 'priya.agent@insurance.com', password: 'Agent@123' },
  { role: 'Customer', email: 'amit.kumar@example.com', password: 'Customer@123' },
]

export default function Login() {
  const { login, isAuthenticated, loading: booting } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const [form, setForm] = useState({ email: '', password: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  if (!booting && isAuthenticated) {
    return <Navigate to={location.state?.from || '/dashboard'} replace />
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setLoading(true)
    setError('')
    try {
      await login(form)
      navigate(location.state?.from || '/dashboard', { replace: true })
    } catch (err) {
      setError(errorMessage(err, 'Unable to sign in'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Brand panel */}
      <div className="hidden flex-col justify-between bg-slate-900 p-12 text-white lg:flex">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-lg bg-brand-600">
            <svg className="size-6" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2 4 5v6c0 5 3.4 9.7 8 11 4.6-1.3 8-6 8-11V5l-8-3Z" />
            </svg>
          </span>
          <div>
            <p className="text-lg font-semibold">InsureHub</p>
            <p className="text-xs text-slate-400">Insurance Management Platform</p>
          </div>
        </div>

        <div>
          <h1 className="text-3xl font-semibold leading-tight">
            Policies, claims and premiums —<br />all in one place.
          </h1>
          <p className="mt-4 max-w-md text-slate-300">
            Register customers, issue policies, track premium collections and settle claims
            through a single secure workflow.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-slate-300">
            {[
              'Role-based access for admins, agents and customers',
              'Complete claim lifecycle with document verification',
              'Premium schedules with overdue alerts',
              'Business dashboards and PDF reports',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <svg className="mt-0.5 size-4 shrink-0 text-brand-400" viewBox="0 0 20 20" fill="currentColor">
                  <path
                    fillRule="evenodd"
                    d="M16.7 5.3a1 1 0 0 1 0 1.4l-8 8a1 1 0 0 1-1.4 0l-4-4a1 1 0 1 1 1.4-1.4L8 12.58l7.3-7.3a1 1 0 0 1 1.4 0Z"
                    clipRule="evenodd"
                  />
                </svg>
                {item}
              </li>
            ))}
          </ul>
        </div>

        <p className="text-xs text-slate-500">Internship project — Flask · React · PostgreSQL</p>
      </div>

      {/* Form panel */}
      <div className="flex items-center justify-center bg-slate-100 p-6">
        <div className="w-full max-w-md">
          <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
            <h2 className="text-xl font-semibold text-slate-900">Sign in</h2>
            <p className="mt-1 text-sm text-slate-500">
              Enter your credentials to open your dashboard.
            </p>

            {error && (
              <div className="mt-4">
                <Alert tone="error">{error}</Alert>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <Field label="Email address" required>
                <Input
                  type="email"
                  autoComplete="email"
                  required
                  placeholder="you@example.com"
                  value={form.email}
                  onChange={(event) => setForm({ ...form, email: event.target.value })}
                />
              </Field>

              <Field label="Password" required>
                <Input
                  type="password"
                  autoComplete="current-password"
                  required
                  placeholder="••••••••"
                  value={form.password}
                  onChange={(event) => setForm({ ...form, password: event.target.value })}
                />
              </Field>

              <Button type="submit" loading={loading} className="w-full" size="lg">
                Sign in
              </Button>
            </form>

            <p className="mt-5 text-center text-sm text-slate-500">
              New customer?{' '}
              <Link to="/register" className="font-medium text-brand-600 hover:text-brand-700">
                Create an account
              </Link>
            </p>
          </div>

          <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Demo accounts
            </p>
            <div className="mt-2 space-y-1.5">
              {DEMO_LOGINS.map((demo) => (
                <button
                  key={demo.email}
                  type="button"
                  onClick={() => setForm({ email: demo.email, password: demo.password })}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5
                    text-left text-xs transition hover:bg-slate-50"
                >
                  <span className="font-medium text-slate-700">{demo.role}</span>
                  <span className="text-slate-500">{demo.email}</span>
                </button>
              ))}
            </div>
            <p className="mt-2 px-2.5 text-[11px] text-slate-400">
              Click any row to fill the form, then sign in.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
