import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { usePaginatedList, useResource, useToast } from '../hooks/useResource'
import { paymentApi, policyApi } from '../services/api'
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
  StatCard,
  Table,
  Td,
} from '../components/ui'
import { compactMoney, formatDate, money, titleCase, today } from '../utils/format'

const METHODS = ['upi', 'card', 'netbanking', 'bank_transfer', 'cash', 'cheque']

export default function Payments() {
  const { isStaff } = useAuth()
  const [searchParams] = useSearchParams()
  const toast = useToast()

  const list = usePaginatedList(
    paymentApi.list,
    { search: '', status: '', overdue: searchParams.get('overdue') || '' },
    { perPage: 15 },
  )
  const due = useResource(() => paymentApi.due(15), [])

  const [payModal, setPayModal] = useState(null)
  const [payForm, setPayForm] = useState({ payment_method: 'upi', reference_number: '', payment_date: today() })
  const [createOpen, setCreateOpen] = useState(false)
  const [createForm, setCreateForm] = useState({
    policy_id: '',
    amount: '',
    due_date: '',
    payment_status: 'pending',
  })
  const [policies, setPolicies] = useState([])
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!createOpen || !isStaff) return
    policyApi
      .list({ status: 'active', per_page: 100 })
      .then((data) => setPolicies(data.items || []))
      .catch(() => setPolicies([]))
  }, [createOpen, isStaff])

  async function handlePay(event) {
    event.preventDefault()
    setSaving(true)
    try {
      await paymentApi.pay(payModal.id, {
        payment_method: payForm.payment_method,
        reference_number: payForm.reference_number || undefined,
        payment_date: payForm.payment_date || undefined,
      })
      toast.success('Payment recorded successfully')
      setPayModal(null)
      list.reload()
      due.reload()
    } catch (err) {
      toast.error(errorMessage(err, 'Could not record this payment'))
    } finally {
      setSaving(false)
    }
  }

  async function handleCreate(event) {
    event.preventDefault()
    setSaving(true)
    setErrors({})
    try {
      await paymentApi.create({
        policy_id: Number(createForm.policy_id),
        amount: Number(createForm.amount),
        due_date: createForm.due_date,
        payment_status: createForm.payment_status,
      })
      toast.success('Premium instalment added')
      setCreateOpen(false)
      setCreateForm({ policy_id: '', amount: '', due_date: '', payment_status: 'pending' })
      list.reload()
    } catch (err) {
      setErrors(fieldErrors(err))
      toast.error(errorMessage(err, 'Could not add this instalment'))
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(payment) {
    if (!window.confirm('Remove this scheduled instalment?')) return
    try {
      await paymentApi.remove(payment.id)
      toast.success('Instalment removed')
      list.reload()
    } catch (err) {
      toast.error(errorMessage(err, 'Could not remove this instalment'))
    }
  }

  const summary = due.data

  return (
    <div>
      <PageHeader
        title="Premium tracking"
        subtitle={
          isStaff
            ? 'Record collections, monitor due dates and chase overdue premiums.'
            : 'Pay your premiums and review your payment history.'
        }
        actions={isStaff && <Button onClick={() => setCreateOpen(true)}>+ Add instalment</Button>}
      />

      {toast.toast && (
        <div className="mb-4">
          <Alert tone={toast.toast.tone} onDismiss={toast.dismiss}>
            {toast.toast.message}
          </Alert>
        </div>
      )}

      {summary && (
        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          <StatCard
            label="Overdue"
            value={summary.overdue_count}
            hint={`${compactMoney(summary.overdue_amount)} past due`}
            tone={summary.overdue_count ? 'rose' : 'slate'}
          />
          <StatCard label="Due in 15 days" value={summary.upcoming_count} tone="amber" />
          <StatCard
            label="Total flagged"
            value={compactMoney(summary.overdue_amount)}
            hint="Needs collection"
            tone="brand"
          />
        </div>
      )}

      <Card bodyClass="">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 px-4 py-3">
          <Input
            placeholder="Search policy, customer or reference…"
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
            <option value="pending">Pending</option>
            <option value="paid">Paid</option>
            <option value="overdue">Overdue</option>
          </Select>
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <input
              type="checkbox"
              checked={list.filters.overdue === 'true'}
              onChange={(event) => list.setFilter('overdue', event.target.checked ? 'true' : '')}
              className="size-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            />
            Overdue only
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
            'Amount',
            'Due date',
            'Paid on',
            'Method',
            'Reference',
            'Status',
            '',
          ]}
          rows={list.items}
          empty="No premium records match these filters."
          renderRow={(payment) => (
            <tr key={payment.id} className="hover:bg-slate-50">
              <Td>
                <Link
                  to={`/policies/${payment.policy_id}`}
                  className="font-medium text-brand-700 hover:underline"
                >
                  {payment.policy_number}
                </Link>
              </Td>
              {isStaff && <Td className="text-slate-700">{payment.customer_name}</Td>}
              <Td className="font-medium">{money(payment.amount)}</Td>
              <Td className={payment.is_overdue ? 'font-medium text-rose-600' : 'text-slate-600'}>
                {formatDate(payment.due_date)}
              </Td>
              <Td className="text-slate-600">{formatDate(payment.payment_date)}</Td>
              <Td className="text-slate-600">
                {payment.payment_method ? titleCase(payment.payment_method) : '—'}
              </Td>
              <Td className="text-slate-500">{payment.reference_number || '—'}</Td>
              <Td>
                <Badge value={payment.payment_status} />
              </Td>
              <Td className="text-right">
                <div className="flex justify-end gap-1.5">
                  {payment.payment_status !== 'paid' && (
                    <Button
                      size="sm"
                      variant="success"
                      onClick={() => {
                        setPayForm({
                          payment_method: 'upi',
                          reference_number: '',
                          payment_date: today(),
                        })
                        setPayModal(payment)
                      }}
                    >
                      Pay
                    </Button>
                  )}
                  {isStaff && payment.payment_status !== 'paid' && (
                    <Button size="sm" variant="ghost" onClick={() => handleDelete(payment)}>
                      Remove
                    </Button>
                  )}
                </div>
              </Td>
            </tr>
          )}
        />
        <Pagination meta={list.meta} onPage={list.setPage} />
      </Card>

      {/* Pay instalment */}
      <Modal
        open={Boolean(payModal)}
        title="Record premium payment"
        onClose={() => setPayModal(null)}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPayModal(null)}>
              Cancel
            </Button>
            <Button type="submit" form="pay-form" variant="success" loading={saving}>
              Confirm payment
            </Button>
          </>
        }
      >
        <form id="pay-form" onSubmit={handlePay} className="space-y-4">
          <div className="rounded-lg bg-slate-50 p-3 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">Policy</span>
              <span className="font-medium">{payModal?.policy_number}</span>
            </div>
            <div className="mt-1 flex justify-between">
              <span className="text-slate-500">Amount</span>
              <span className="font-semibold text-slate-900">{money(payModal?.amount)}</span>
            </div>
            <div className="mt-1 flex justify-between">
              <span className="text-slate-500">Due date</span>
              <span className="font-medium">{formatDate(payModal?.due_date)}</span>
            </div>
          </div>

          <Field label="Payment method" required>
            <Select
              value={payForm.payment_method}
              onChange={(event) => setPayForm({ ...payForm, payment_method: event.target.value })}
              required
            >
              {METHODS.map((method) => (
                <option key={method} value={method}>
                  {titleCase(method)}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Reference number" hint="Transaction or cheque number">
            <Input
              value={payForm.reference_number}
              onChange={(event) =>
                setPayForm({ ...payForm, reference_number: event.target.value })
              }
              placeholder="TXN12345678"
            />
          </Field>

          <Field label="Payment date">
            <Input
              type="date"
              value={payForm.payment_date}
              onChange={(event) => setPayForm({ ...payForm, payment_date: event.target.value })}
            />
          </Field>
        </form>
      </Modal>

      {/* Add instalment (staff) */}
      <Modal
        open={createOpen}
        title="Add a premium instalment"
        onClose={() => setCreateOpen(false)}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="add-payment-form" loading={saving}>
              Add instalment
            </Button>
          </>
        }
      >
        <form id="add-payment-form" onSubmit={handleCreate} className="space-y-4">
          <Field label="Policy" required error={errors.policy_id}>
            <Select
              value={createForm.policy_id}
              onChange={(event) => setCreateForm({ ...createForm, policy_id: event.target.value })}
              required
            >
              <option value="">Select a policy…</option>
              {policies.map((policy) => (
                <option key={policy.id} value={policy.id}>
                  {policy.policy_number} — {policy.customer_name}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Amount (₹)" required error={errors.amount}>
            <Input
              type="number"
              min="1"
              step="0.01"
              value={createForm.amount}
              onChange={(event) => setCreateForm({ ...createForm, amount: event.target.value })}
              required
            />
          </Field>

          <Field label="Due date" required error={errors.due_date}>
            <Input
              type="date"
              value={createForm.due_date}
              onChange={(event) => setCreateForm({ ...createForm, due_date: event.target.value })}
              required
            />
          </Field>

          <Field label="Status">
            <Select
              value={createForm.payment_status}
              onChange={(event) =>
                setCreateForm({ ...createForm, payment_status: event.target.value })
              }
            >
              <option value="pending">Pending</option>
              <option value="paid">Already paid</option>
            </Select>
          </Field>
        </form>
      </Modal>
    </div>
  )
}
