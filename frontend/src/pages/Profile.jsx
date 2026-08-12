import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../hooks/useResource'
import { authApi } from '../services/api'
import { errorMessage, fieldErrors } from '../services/client'
import { Alert, Badge, Button, Card, Field, Input, PageHeader } from '../components/ui'
import { formatDate } from '../utils/format'

export default function Profile() {
  const { user, setUser } = useAuth()
  const toast = useToast()

  const [profile, setProfile] = useState({ name: user.name, phone: user.phone || '' })
  const [passwords, setPasswords] = useState({
    current_password: '',
    new_password: '',
    confirm: '',
  })
  const [errors, setErrors] = useState({})
  const [savingProfile, setSavingProfile] = useState(false)
  const [savingPassword, setSavingPassword] = useState(false)

  async function saveProfile(event) {
    event.preventDefault()
    setSavingProfile(true)
    setErrors({})
    try {
      const { user: updated } = await authApi.updateProfile(profile)
      setUser(updated)
      toast.success('Profile updated')
    } catch (err) {
      setErrors(fieldErrors(err))
      toast.error(errorMessage(err, 'Could not update your profile'))
    } finally {
      setSavingProfile(false)
    }
  }

  async function savePassword(event) {
    event.preventDefault()
    if (passwords.new_password !== passwords.confirm) {
      setErrors({ confirm: 'Passwords do not match' })
      return
    }
    setSavingPassword(true)
    setErrors({})
    try {
      await authApi.changePassword({
        current_password: passwords.current_password,
        new_password: passwords.new_password,
      })
      setPasswords({ current_password: '', new_password: '', confirm: '' })
      toast.success('Password changed successfully')
    } catch (err) {
      setErrors(fieldErrors(err))
      toast.error(errorMessage(err, 'Could not change your password'))
    } finally {
      setSavingPassword(false)
    }
  }

  return (
    <div>
      <PageHeader title="My profile" subtitle="Update your details and password." />

      {toast.toast && (
        <div className="mb-4">
          <Alert tone={toast.toast.tone} onDismiss={toast.dismiss}>
            {toast.toast.message}
          </Alert>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Account">
          <div className="flex items-center gap-4">
            <span className="grid size-14 place-items-center rounded-full bg-brand-100 text-xl font-semibold text-brand-700">
              {user.name.charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="truncate font-medium text-slate-900">{user.name}</p>
              <p className="truncate text-sm text-slate-500">{user.email}</p>
            </div>
          </div>

          <dl className="mt-5 space-y-3 text-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <dt className="text-slate-500">Role</dt>
              <dd>
                <Badge value={user.role} />
              </dd>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <dt className="text-slate-500">Member since</dt>
              <dd className="font-medium text-slate-800">{formatDate(user.created_at)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Status</dt>
              <dd>
                <Badge value={user.is_active ? 'active' : 'cancelled'}>
                  {user.is_active ? 'Active' : 'Inactive'}
                </Badge>
              </dd>
            </div>
          </dl>
        </Card>

        <Card title="Personal details" className="lg:col-span-2">
          <form onSubmit={saveProfile} className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" required error={errors.name}>
              <Input
                value={profile.name}
                onChange={(event) => setProfile({ ...profile, name: event.target.value })}
                error={errors.name}
                required
              />
            </Field>

            <Field label="Phone number" error={errors.phone}>
              <Input
                value={profile.phone}
                onChange={(event) => setProfile({ ...profile, phone: event.target.value })}
                error={errors.phone}
              />
            </Field>

            <Field label="Email address" hint="Contact an administrator to change your email">
              <Input value={user.email} disabled />
            </Field>

            <div className="flex items-end">
              <Button type="submit" loading={savingProfile}>
                Save changes
              </Button>
            </div>
          </form>
        </Card>

        <Card title="Change password" className="lg:col-span-3">
          <form onSubmit={savePassword} className="grid gap-4 sm:grid-cols-3">
            <Field label="Current password" required error={errors.current_password}>
              <Input
                type="password"
                autoComplete="current-password"
                value={passwords.current_password}
                onChange={(event) =>
                  setPasswords({ ...passwords, current_password: event.target.value })
                }
                error={errors.current_password}
                required
              />
            </Field>

            <Field
              label="New password"
              required
              error={errors.new_password}
              hint="Minimum 8 characters"
            >
              <Input
                type="password"
                autoComplete="new-password"
                value={passwords.new_password}
                onChange={(event) =>
                  setPasswords({ ...passwords, new_password: event.target.value })
                }
                error={errors.new_password}
                required
              />
            </Field>

            <Field label="Confirm new password" required error={errors.confirm}>
              <Input
                type="password"
                autoComplete="new-password"
                value={passwords.confirm}
                onChange={(event) => setPasswords({ ...passwords, confirm: event.target.value })}
                error={errors.confirm}
                required
              />
            </Field>

            <div className="sm:col-span-3">
              <Button type="submit" loading={savingPassword}>
                Update password
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </div>
  )
}
