import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { usePaginatedList, useToast } from '../hooks/useResource'
import { userApi } from '../services/api'
import { errorMessage, fieldErrors } from '../services/client'
import {
  Alert,
  Badge,
  Button,
  Card,
  Field,
  Input,
  Modal,
  PageHeader,
  Pagination,
  Select,
  Table,
  Td,
} from '../components/ui'
import { formatDate } from '../utils/format'

const BLANK = { name: '', email: '', phone: '', password: '', role: 'agent' }

export default function Users() {
  const { user: me } = useAuth()
  const toast = useToast()
  const list = usePaginatedList(userApi.list, { search: '', role: '', status: '' })

  const [modal, setModal] = useState(null)
  const [form, setForm] = useState(BLANK)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)

  const update = (key) => (event) => setForm({ ...form, [key]: event.target.value })

  async function handleSave(event) {
    event.preventDefault()
    setSaving(true)
    setErrors({})
    try {
      if (modal.mode === 'create') {
        await userApi.create(form)
        toast.success('Employee account created')
      } else {
        await userApi.update(modal.user.id, {
          name: form.name,
          phone: form.phone,
          role: form.role,
        })
        toast.success('Account updated')
      }
      setModal(null)
      list.reload()
    } catch (err) {
      setErrors(fieldErrors(err))
      toast.error(errorMessage(err, 'Could not save this account'))
    } finally {
      setSaving(false)
    }
  }

  async function toggleActive(account) {
    if (account.is_active) {
      if (!window.confirm(`Deactivate ${account.name}? They will not be able to sign in.`)) return
      try {
        await userApi.deactivate(account.id)
        toast.success(`${account.name} deactivated`)
        list.reload()
      } catch (err) {
        toast.error(errorMessage(err, 'Could not deactivate this account'))
      }
    } else {
      try {
        await userApi.update(account.id, { is_active: true })
        toast.success(`${account.name} reactivated`)
        list.reload()
      } catch (err) {
        toast.error(errorMessage(err, 'Could not reactivate this account'))
      }
    }
  }

  return (
    <div>
      <PageHeader
        title="Employees & users"
        subtitle="Manage administrator, agent and customer accounts."
        actions={
          <Button
            onClick={() => {
              setForm(BLANK)
              setErrors({})
              setModal({ mode: 'create' })
            }}
          >
            + Add employee
          </Button>
        }
      />

      {toast.toast && (
        <div className="mb-4">
          <Alert tone={toast.toast.tone} onDismiss={toast.dismiss}>
            {toast.toast.message}
          </Alert>
        </div>
      )}

      <Card bodyClass="">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 px-4 py-3">
          <Input
            placeholder="Search by name or email…"
            value={list.filters.search}
            onChange={(event) => list.setFilter('search', event.target.value)}
            className="max-w-xs"
          />
          <Select
            value={list.filters.role}
            onChange={(event) => list.setFilter('role', event.target.value)}
            className="max-w-[10rem]"
          >
            <option value="">All roles</option>
            <option value="admin">Administrator</option>
            <option value="agent">Agent</option>
            <option value="customer">Customer</option>
          </Select>
          <Select
            value={list.filters.status}
            onChange={(event) => list.setFilter('status', event.target.value)}
            className="max-w-[10rem]"
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
          <div className="flex-1" />
          <Button variant="ghost" size="sm" onClick={list.resetFilters}>
            Clear filters
          </Button>
        </div>

        {list.error && (
          <div className="p-4">
            <Alert tone="error">{list.error}</Alert>
          </div>
        )}

        <Table
          loading={list.loading}
          columns={['Name', 'Email', 'Phone', 'Role', 'Joined', 'Status', '']}
          rows={list.items}
          empty="No accounts match these filters."
          renderRow={(account) => (
            <tr key={account.id} className="hover:bg-slate-50">
              <Td className="font-medium text-slate-800">
                {account.name}
                {account.id === me.id && (
                  <span className="ml-2 text-xs font-normal text-slate-400">(you)</span>
                )}
              </Td>
              <Td className="text-slate-600">{account.email}</Td>
              <Td className="text-slate-600">{account.phone || '—'}</Td>
              <Td>
                <Badge value={account.role} />
              </Td>
              <Td className="text-slate-600">{formatDate(account.created_at)}</Td>
              <Td>
                <Badge value={account.is_active ? 'active' : 'cancelled'}>
                  {account.is_active ? 'Active' : 'Inactive'}
                </Badge>
              </Td>
              <Td className="text-right">
                <div className="flex justify-end gap-1.5">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setForm({
                        name: account.name,
                        email: account.email,
                        phone: account.phone || '',
                        password: '',
                        role: account.role,
                      })
                      setErrors({})
                      setModal({ mode: 'edit', user: account })
                    }}
                  >
                    Edit
                  </Button>
                  {account.id !== me.id && (
                    <Button
                      size="sm"
                      variant={account.is_active ? 'danger' : 'success'}
                      onClick={() => toggleActive(account)}
                    >
                      {account.is_active ? 'Deactivate' : 'Reactivate'}
                    </Button>
                  )}
                </div>
              </Td>
            </tr>
          )}
        />
        <Pagination meta={list.meta} onPage={list.setPage} />
      </Card>

      <Modal
        open={Boolean(modal)}
        title={modal?.mode === 'create' ? 'Add an employee' : `Edit ${modal?.user?.name || ''}`}
        onClose={() => setModal(null)}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModal(null)}>
              Cancel
            </Button>
            <Button type="submit" form="user-form" loading={saving}>
              {modal?.mode === 'create' ? 'Create account' : 'Save changes'}
            </Button>
          </>
        }
      >
        <form id="user-form" onSubmit={handleSave} className="space-y-4">
          <Field label="Full name" required error={errors.name}>
            <Input value={form.name} onChange={update('name')} error={errors.name} required />
          </Field>

          <Field label="Email address" required error={errors.email}>
            <Input
              type="email"
              value={form.email}
              onChange={update('email')}
              error={errors.email}
              disabled={modal?.mode === 'edit'}
              required
            />
          </Field>

          <Field label="Phone number" error={errors.phone}>
            <Input value={form.phone} onChange={update('phone')} error={errors.phone} />
          </Field>

          <Field label="Role" required error={errors.role}>
            <Select
              value={form.role}
              onChange={update('role')}
              error={errors.role}
              disabled={modal?.mode === 'edit' && modal?.user?.id === me.id}
              required
            >
              <option value="agent">Insurance agent</option>
              <option value="admin">Administrator</option>
              <option value="customer">Customer</option>
            </Select>
          </Field>

          {modal?.mode === 'create' && (
            <Field label="Password" required error={errors.password} hint="Minimum 8 characters">
              <Input
                type="text"
                value={form.password}
                onChange={update('password')}
                error={errors.password}
                required
              />
            </Field>
          )}
        </form>
      </Modal>
    </div>
  )
}
