import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { usePaginatedList, useToast } from '../hooks/useResource'
import { customerApi, policyApi } from '../services/api'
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
  Textarea,
} from '../components/ui'
import { clean, daysBetween, formatDate, money, titleCase } from '../utils/format'

const POLICY_TYPES = ['life', 'health', 'motor', 'home', 'travel']

const BLANK = {
  customer_id: '',
  policy_type: 'health',
  premium_amount: '',
  sum_assured: '',
  start_date: '',
  end_date: '',
  notes: '',
  generate_schedule: true,
  installments: 12,
}

export default function Policies() {
  const { isStaff } = useAuth()
  const [searchParams] = useSearchParams()
  const toast = useToast()

  const list = usePaginatedList(policyApi.list, {
    search: '',
    status: '',
    policy_type: '',
    expiring: searchParams.get('expiring') || '',
  })

  const [customers, setCustomers] = useState([])
  const [modal, setModal] = useState(null) // 'create' | { renew: policy }
  const [form, setForm] = useState(BLANK)
  const [renewForm, setRenewForm] = useState({ end_date: '', premium_amount: '' })
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)

  // Staff need the customer list to issue a policy.
  useEffect(() => {
    if (!isStaff) return
    customerApi
      .list({ per_page: 100, status: 'active' })
      .then((data) => setCustomers(data.items || []))
      .catch(() => setCustomers([]))
  }, [isStaff])

  const update = (key) => (event) =>
    setForm({
      ...form,
      [key]: event.target.type === 'checkbox' ? event.target.checked : event.target.value,
    })

  async function handleCreate(event) {
    event.preventDefault()
    setSaving(true)
    setErrors({})
    try {
      await policyApi.create({
        ...clean(form),
        customer_id: Number(form.customer_id),
        premium_amount: Number(form.premium_amount),
        sum_assured: Number(form.sum_assured || 0),
        installments: Number(form.installments),
        generate_schedule: form.generate_schedule,
      })
      toast.success('Policy created with its premium schedule')
      setModal(null)
      setForm(BLANK)
      list.reload()
    } catch (err) {
      setErrors(fieldErrors(err))
      toast.error(errorMessage(err, 'Could not create this policy'))
    } finally {
      setSaving(false)
    }
  }

  async function handleRenew(event) {
    event.preventDefault()
    setSaving(true)
    try {
      const payload = clean({
        end_date: renewForm.end_date,
        premium_amount: renewForm.premium_amount ? Number(renewForm.premium_amount) : '',
      })
      await policyApi.renew(modal.renew.id, payload)
      toast.success('Policy renewed')
      setModal(null)
      list.reload()
    } catch (err) {
      toast.error(errorMessage(err, 'Could not renew this policy'))
    } finally {
      setSaving(false)
    }
  }

  async function handleCancel(policy) {
    if (!window.confirm(`Cancel ${policy.policy_number}? Unpaid instalments are removed.`)) return
    try {
      await policyApi.cancel(policy.id)
      toast.success('Policy cancelled')
      list.reload()
    } catch (err) {
      toast.error(errorMessage(err, 'Could not cancel this policy'))
    }
  }

  async function handleDownload(policy) {
    try {
      await policyApi.downloadDocument(policy.id, policy.policy_number)
    } catch (err) {
      toast.error(errorMessage(err, 'Could not download the policy document'))
    }
  }

  return (
    <div>
      <PageHeader
        title="Policies"
        subtitle={
          isStaff
            ? 'Issue, renew and cancel insurance policies.'
            : 'Your insurance policies and cover details.'
        }
        actions={
          isStaff && (
            <Button
              onClick={() => {
                setForm(BLANK)
                setErrors({})
                setModal('create')
              }}
            >
              + New policy
            </Button>
          )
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
            placeholder="Search policy number or customer…"
            value={list.filters.search}
            onChange={(event) => list.setFilter('search', event.target.value)}
            className="max-w-xs"
          />
          <Select
            value={list.filters.status}
            onChange={(event) => list.setFilter('status', event.target.value)}
            className="max-w-[9rem]"
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="expired">Expired</option>
            <option value="cancelled">Cancelled</option>
          </Select>
          <Select
            value={list.filters.policy_type}
            onChange={(event) => list.setFilter('policy_type', event.target.value)}
            className="max-w-[9rem]"
          >
            <option value="">All types</option>
            {POLICY_TYPES.map((type) => (
              <option key={type} value={type}>
                {titleCase(type)}
              </option>
            ))}
          </Select>
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <input
              type="checkbox"
              checked={list.filters.expiring === 'true'}
              onChange={(event) => list.setFilter('expiring', event.target.checked ? 'true' : '')}
              className="size-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            />
            Expiring in 30 days
          </label>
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
          columns={[
            'Policy',
            ...(isStaff ? ['Customer'] : []),
            'Type',
            'Premium',
            'Sum assured',
            'Cover period',
            'Status',
            '',
          ]}
          rows={list.items}
          empty="No policies match these filters."
          renderRow={(policy) => {
            const remaining = daysBetween(policy.end_date)
            return (
              <tr key={policy.id} className="hover:bg-slate-50">
                <Td>
                  <Link
                    to={`/policies/${policy.id}`}
                    className="font-medium text-brand-700 hover:underline"
                  >
                    {policy.policy_number}
                  </Link>
                </Td>
                {isStaff && (
                  <Td>
                    <Link
                      to={`/customers/${policy.customer_id}`}
                      className="text-slate-700 hover:underline"
                    >
                      {policy.customer_name}
                    </Link>
                  </Td>
                )}
                <Td>{titleCase(policy.policy_type)}</Td>
                <Td className="font-medium">{money(policy.premium_amount)}</Td>
                <Td className="text-slate-600">{money(policy.sum_assured)}</Td>
                <Td className="text-slate-600">
                  {formatDate(policy.start_date)} – {formatDate(policy.end_date)}
                  {policy.status === 'active' && remaining !== null && remaining <= 30 && (
                    <span className="ml-1.5 text-xs font-medium text-amber-600">
                      ({remaining}d left)
                    </span>
                  )}
                </Td>
                <Td>
                  <Badge value={policy.status} />
                </Td>
                <Td className="text-right">
                  <div className="flex justify-end gap-1.5">
                    <Button size="sm" variant="secondary" onClick={() => handleDownload(policy)}>
                      PDF
                    </Button>
                    {isStaff && policy.status !== 'cancelled' && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setRenewForm({ end_date: '', premium_amount: '' })
                          setModal({ renew: policy })
                        }}
                      >
                        Renew
                      </Button>
                    )}
                    {isStaff && policy.status === 'active' && (
                      <Button size="sm" variant="danger" onClick={() => handleCancel(policy)}>
                        Cancel
                      </Button>
                    )}
                  </div>
                </Td>
              </tr>
            )
          }}
        />
        <Pagination meta={list.meta} onPage={list.setPage} />
      </Card>

      {/* Create policy */}
      <Modal
        open={modal === 'create'}
        title="Issue a new policy"
        onClose={() => setModal(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModal(null)}>
              Cancel
            </Button>
            <Button type="submit" form="policy-form" loading={saving}>
              Create policy
            </Button>
          </>
        }
      >
        <form id="policy-form" onSubmit={handleCreate} className="grid gap-4 sm:grid-cols-2">
          <Field label="Customer" required error={errors.customer_id} className="sm:col-span-2">
            <Select
              value={form.customer_id}
              onChange={update('customer_id')}
              error={errors.customer_id}
              required
            >
              <option value="">Select a customer…</option>
              {customers.map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.name} — {customer.email}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Policy type" required error={errors.policy_type}>
            <Select value={form.policy_type} onChange={update('policy_type')} required>
              {POLICY_TYPES.map((type) => (
                <option key={type} value={type}>
                  {titleCase(type)}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Annual premium (₹)" required error={errors.premium_amount}>
            <Input
              type="number"
              min="1"
              step="0.01"
              value={form.premium_amount}
              onChange={update('premium_amount')}
              error={errors.premium_amount}
              required
            />
          </Field>

          <Field label="Sum assured (₹)" error={errors.sum_assured}>
            <Input
              type="number"
              min="0"
              step="0.01"
              value={form.sum_assured}
              onChange={update('sum_assured')}
              error={errors.sum_assured}
            />
          </Field>

          <Field label="Instalments" error={errors.installments} hint="Monthly splits of the premium">
            <Input
              type="number"
              min="1"
              max="60"
              value={form.installments}
              onChange={update('installments')}
              disabled={!form.generate_schedule}
            />
          </Field>

          <Field label="Start date" required error={errors.start_date}>
            <Input
              type="date"
              value={form.start_date}
              onChange={update('start_date')}
              error={errors.start_date}
              required
            />
          </Field>

          <Field label="End date" required error={errors.end_date}>
            <Input
              type="date"
              value={form.end_date}
              onChange={update('end_date')}
              error={errors.end_date}
              required
            />
          </Field>

          <Field label="Notes" error={errors.notes} className="sm:col-span-2">
            <Textarea rows={3} value={form.notes} onChange={update('notes')} />
          </Field>

          <label className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-2">
            <input
              type="checkbox"
              checked={form.generate_schedule}
              onChange={update('generate_schedule')}
              className="size-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            />
            Generate the premium payment schedule automatically
          </label>
        </form>
      </Modal>

      {/* Renew policy */}
      <Modal
        open={Boolean(modal?.renew)}
        title={`Renew ${modal?.renew?.policy_number || ''}`}
        onClose={() => setModal(null)}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModal(null)}>
              Cancel
            </Button>
            <Button type="submit" form="renew-form" loading={saving}>
              Renew policy
            </Button>
          </>
        }
      >
        <form id="renew-form" onSubmit={handleRenew} className="space-y-4">
          <p className="text-sm text-slate-600">
            Current cover ends on{' '}
            <span className="font-medium text-slate-800">
              {formatDate(modal?.renew?.end_date)}
            </span>
            . New instalments are scheduled from that date.
          </p>
          <Field label="New end date" required>
            <Input
              type="date"
              value={renewForm.end_date}
              onChange={(event) => setRenewForm({ ...renewForm, end_date: event.target.value })}
              required
            />
          </Field>
          <Field label="Revised premium (₹)" hint="Leave blank to keep the current premium">
            <Input
              type="number"
              min="1"
              step="0.01"
              value={renewForm.premium_amount}
              onChange={(event) =>
                setRenewForm({ ...renewForm, premium_amount: event.target.value })
              }
            />
          </Field>
        </form>
      </Modal>
    </div>
  )
}
