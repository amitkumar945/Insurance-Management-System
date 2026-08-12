import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { Alert, Button, Field, Input } from '../components/ui'
import { errorMessage, fieldErrors } from '../services/client'
import { clean } from '../utils/format'

export default function Register() {
  const { register, isAuthenticated, loading: booting } = useAuth()
  const navigate = useNavigate()

  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    confirm: '',
    dob: '',
    city: '',
    address: '',
  })
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  if (!booting && isAuthenticated) return <Navigate to="/dashboard" replace />

  const update = (key) => (event) => setForm({ ...form, [key]: event.target.value })

  function validate() {
    const found = {}
    if (form.name.trim().length < 2) found.name = 'Enter your full name'
    if (!/^\S+@\S+\.\S+$/.test(form.email)) found.email = 'Enter a valid email address'
    if (!/^\d{7,15}$/.test(form.phone.replace(/\s/g, ''))) {
      found.phone = 'Enter a valid phone number'
    }
    if (form.password.length < 8) found.password = 'Use at least 8 characters'
    if (form.password !== form.confirm) found.confirm = 'Passwords do not match'
    setErrors(found)
    return Object.keys(found).length === 0
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    if (!validate()) return

    setLoading(true)
    try {
      const { confirm: _confirm, ...payload } = form
      await register(clean(payload))
      navigate('/dashboard', { replace: true })
    } catch (err) {
      setError(errorMessage(err, 'Registration failed'))
      setErrors(fieldErrors(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-6">
      <div className="w-full max-w-2xl">
        <div className="mb-6 flex items-center justify-center gap-3">
          <span className="grid size-10 place-items-center rounded-lg bg-brand-600 text-white">
            <svg className="size-6" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2 4 5v6c0 5 3.4 9.7 8 11 4.6-1.3 8-6 8-11V5l-8-3Z" />
            </svg>
          </span>
          <div>
            <p className="text-lg font-semibold text-slate-900">InsureHub</p>
            <p className="text-xs text-slate-500">Insurance Management Platform</p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
          <h1 className="text-xl font-semibold text-slate-900">Create your account</h1>
          <p className="mt-1 text-sm text-slate-500">
            Register as a customer to view policies, pay premiums and file claims.
          </p>

          {error && (
            <div className="mt-4">
              <Alert tone="error">{error}</Alert>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 grid gap-4 sm:grid-cols-2">
            <Field label="Full name" required error={errors.name}>
              <Input
                value={form.name}
                onChange={update('name')}
                error={errors.name}
                placeholder="Amit Kumar"
                required
              />
            </Field>

            <Field label="Email address" required error={errors.email}>
              <Input
                type="email"
                value={form.email}
                onChange={update('email')}
                error={errors.email}
                placeholder="you@example.com"
                required
              />
            </Field>

            <Field label="Phone number" required error={errors.phone}>
              <Input
                value={form.phone}
                onChange={update('phone')}
                error={errors.phone}
                placeholder="9876543210"
                required
              />
            </Field>

            <Field label="Date of birth" error={errors.dob}>
              <Input type="date" value={form.dob} onChange={update('dob')} error={errors.dob} />
            </Field>

            <Field label="Password" required error={errors.password} hint="Minimum 8 characters">
              <Input
                type="password"
                value={form.password}
                onChange={update('password')}
                error={errors.password}
                required
              />
            </Field>

            <Field label="Confirm password" required error={errors.confirm}>
              <Input
                type="password"
                value={form.confirm}
                onChange={update('confirm')}
                error={errors.confirm}
                required
              />
            </Field>

            <Field label="City" error={errors.city}>
              <Input value={form.city} onChange={update('city')} placeholder="Indore" />
            </Field>

            <Field label="Address" error={errors.address}>
              <Input value={form.address} onChange={update('address')} placeholder="Street, area" />
            </Field>

            <div className="sm:col-span-2">
              <Button type="submit" loading={loading} size="lg" className="w-full">
                Create account
              </Button>
            </div>
          </form>

          <p className="mt-5 text-center text-sm text-slate-500">
            Already registered?{' '}
            <Link to="/login" className="font-medium text-brand-600 hover:text-brand-700">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
