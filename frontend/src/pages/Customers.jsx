import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { usePaginatedList, useToast } from '../hooks/useResource'
import { customerApi } from '../services/api'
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
import { clean, formatDate } from '../utils/format'

const BLANK = {
  name: '',
  email: '',
  phone: '',
  dob: '',
  city: '',
  address: '',
  create_login: false,
  password: '',
}

export default function Customers() {
  const { isAdmin } = useAuth()
  const list = usePaginatedList(customerApi.list, { search: '', status: '' })
  const toast = useToast()

  const [modal, setModal] = useState(null) // { mode: 'create' | 'edit', customer }
  const [form, setForm] = useState(BLANK)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)

  function openCreate() {
    setForm(BLANK)
    setErrors({})
    setModal({ mode: 'create' })
  }

  function openEdit(customer) {
    setForm({
      name: customer.name,
      email: customer.email,
      phone: customer.phone,
      dob: customer.dob || '',
      city: customer.city || '',
      address: customer.address || '',
      create_login: false,
      password: '',
    })
    setErrors({})
    setModal({ mode: 'edit', customer })
  }

  async function handleSave(event) {
    event.preventDefault()
    setSaving(true)
    setErrors({})
    try {
      if (modal.mode === 'create') {
        const payload = clean({ ...form })
        if (!payload.create_login) delete payload.password
        await customerApi.create(payload)
        toast.success('Customer registered successfully')
      } else {
        const { create_login: _login, password: _password, ...rest } = form
        await customerApi.update(modal.customer.id, clean(rest))
        toast.success('Customer updated')
      }
      setModal(null)
      list.reload()
    } catch (err) {
      setErrors(fieldErrors(err))
      toast.error(errorMessage(err, 'Could not save this customer'))
    } finally {
      setSaving(false)
    }
  }

  async function handleDeactivate(customer) {
    if (!window.confirm(`Deactivate ${customer.name}? Their history is kept.`)) return
    try {
      await customerApi.deactivate(customer.id)
      toast.success(`${customer.name} deactivated`)
      list.reload()
    } catch (err) {
      toast.error(errorMessage(err, 'Could not deactivate this customer'))
    }
  }

  const update = (key) => (event) =>
    setForm({
      ...form,
      [key]: event.target.type === 'checkbox' ? event.target.checked : event.target.value,
    })

  return (
    <div>
      <PageHeader
        title="Customers"
        subtitle="Register customers and manage their profiles."
        actions={<Button onClick={openCreate}>+ Register customer</Button>}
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
            placeholder="Search by name, email, phone or city…"
            value={list.filters.search}
            onChange={(event) => list.setFilter('search', event.target.value)}
            className="max-w-xs"
          />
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
          columns={['Customer', 'Contact', 'City', 'Policies', 'Registered', 'Status', '']}
          rows={list.items}
          empty="No customers match these filters."
          renderRow={(customer) => (
            <tr key={customer.id} className="hover:bg-slate-50">
              <Td>
                <Link
                  to={`/customers/${customer.id}`}
                  className="font-medium text-brand-700 hover:underline"
                >
                  {customer.name}
                </Link>
                <p className="text-xs text-slate-500">{customer.email}</p>
              </Td>
              <Td className="text-slate-600">{customer.phone}</Td>
              <Td className="text-slate-600">{customer.city || '—'}</Td>
              <Td>
                <span className="font-medium">{customer.active_policy_count}</span>
                <span className="text-slate-400"> / {customer.policy_count}</span>
              </Td>
              <Td className="text-slate-600">{formatDate(customer.created_at)}</Td>
              <Td>
                <Badge value={customer.is_active ? 'active' : 'cancelled'}>
                  {customer.is_active ? 'Active' : 'Inactive'}
                </Badge>
              </Td>
              <Td className="text-right">
                <div className="flex justify-end gap-1.5">
                  <Button size="sm" variant="secondary" onClick={() => openEdit(customer)}>
                    Edit
                  </Button>
                  {isAdmin && customer.is_active && (
                    <Button size="sm" variant="danger" onClick={() => handleDeactivate(customer)}>
                      Deactivate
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
        title={modal?.mode === 'create' ? 'Register a new customer' : 'Edit customer'}
        onClose={() => setModal(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModal(null)}>
              Cancel
            </Button>
            <Button type="submit" form="customer-form" loading={saving}>
              {modal?.mode === 'create' ? 'Register customer' : 'Save changes'}
            </Button>
          </>
        }
      >
        <form id="customer-form" onSubmit={handleSave} className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" required error={errors.name}>
            <Input value={form.name} onChange={update('name')} error={errors.name} required />
          </Field>
          <Field label="Email address" required error={errors.email}>
            <Input
              type="email"
              value={form.email}
              onChange={update('email')}
              error={errors.email}
              required
            />
          </Field>
          <Field label="Phone number" required error={errors.phone}>
            <Input value={form.phone} onChange={update('phone')} error={errors.phone} required />
          </Field>
          <Field label="Date of birth" error={errors.dob}>
            <Input type="date" value={form.dob} onChange={update('dob')} error={errors.dob} />
          </Field>
          <Field label="City" error={errors.city}>
            <Input value={form.city} onChange={update('city')} error={errors.city} />
          </Field>
          <Field label="Address" error={errors.address}>
            <Input value={form.address} onChange={update('address')} error={errors.address} />
          </Field>

          {modal?.mode === 'create' && (
            <div className="sm:col-span-2">
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={form.create_login}
                  onChange={update('create_login')}
                  className="size-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                />
                Also create a login so this customer can sign in
              </label>
              {form.create_login && (
                <div className="mt-3">
                  <Field
                    label="Temporary password"
                    required
                    error={errors.password}
                    hint="Minimum 8 characters. Ask the customer to change it after first login."
                  >
                    <Input
                      type="text"
                      value={form.password}
                      onChange={update('password')}
                      error={errors.password}
                      required
                    />
                  </Field>
                </div>
              )}
            </div>
          )}
        </form>
      </Modal>
    </div>
  )
}
