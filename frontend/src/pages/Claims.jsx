import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { usePaginatedList, useToast } from '../hooks/useResource'
import { claimApi, policyApi } from '../services/api'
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
import { formatDate, money, titleCase } from '../utils/format'

export default function Claims() {
  const { isStaff, isAdmin } = useAuth()
  const toast = useToast()
  const list = usePaginatedList(claimApi.list, { search: '', status: '' })

  const [policies, setPolicies] = useState([])
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ policy_id: '', claim_amount: '', reason: '' })
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)

  // Only active policies can be claimed against.
  useEffect(() => {
    if (!open) return
    policyApi
      .list({ status: 'active', per_page: 100 })
      .then((data) => setPolicies(data.items || []))
      .catch(() => setPolicies([]))
  }, [open])

  async function handleSubmit(event) {
    event.preventDefault()
    setSaving(true)
    setErrors({})
    try {
      await claimApi.submit({
        policy_id: Number(form.policy_id),
        claim_amount: Number(form.claim_amount),
        reason: form.reason,
      })
      toast.success('Claim submitted. You can now attach supporting documents.')
      setOpen(false)
      setForm({ policy_id: '', claim_amount: '', reason: '' })
      list.reload()
    } catch (err) {
      setErrors(fieldErrors(err))
      toast.error(errorMessage(err, 'Could not submit this claim'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <PageHeader
        title="Claims"
        subtitle={
          isStaff
            ? 'Verify supporting documents and settle claims.'
            : 'File claims and track their progress.'
        }
        actions={<Button onClick={() => setOpen(true)}>+ File a claim</Button>}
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
            placeholder="Search claim, policy or customer…"
            value={list.filters.search}
            onChange={(event) => list.setFilter('search', event.target.value)}
            className="max-w-xs"
          />
          <Select
            value={list.filters.status}
            onChange={(event) => list.setFilter('status', event.target.value)}
            className="max-w-[11rem]"
          >
            <option value="">All statuses</option>
            <option value="submitted">Submitted</option>
            <option value="under_review">Under review</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </Select>
          {isStaff && (
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <input
                type="checkbox"
                checked={list.filters.assigned_to_me === 'true'}
                onChange={(event) =>
                  list.setFilter('assigned_to_me', event.target.checked ? 'true' : '')
                }
                className="size-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
              Assigned to me
            </label>
          )}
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
            'Claim',
            ...(isStaff ? ['Customer'] : []),
            'Policy',
            'Claimed',
            'Approved',
            'Filed on',
            'Docs',
            ...(isAdmin ? ['Assigned to'] : []),
            'Status',
            '',
          ]}
          rows={list.items}
          empty="No claims match these filters."
          renderRow={(claim) => (
            <tr key={claim.id} className="hover:bg-slate-50">
              <Td>
                <Link to={`/claims/${claim.id}`} className="font-medium text-brand-700 hover:underline">
                  {claim.claim_number}
                </Link>
              </Td>
              {isStaff && (
                <Td>
                  <Link
                    to={`/customers/${claim.customer_id}`}
                    className="text-slate-700 hover:underline"
                  >
                    {claim.customer_name}
                  </Link>
                </Td>
              )}
              <Td className="text-slate-600">{claim.policy_number}</Td>
              <Td className="font-medium">{money(claim.claim_amount)}</Td>
              <Td className={claim.approved_amount ? 'font-medium text-emerald-700' : 'text-slate-400'}>
                {claim.approved_amount ? money(claim.approved_amount) : '—'}
              </Td>
              <Td className="text-slate-600">{formatDate(claim.submission_date)}</Td>
              <Td className="text-center text-slate-600">{claim.document_count}</Td>
              {isAdmin && <Td className="text-slate-600">{claim.assigned_to_name || '—'}</Td>}
              <Td>
                <Badge value={claim.status} />
              </Td>
              <Td className="text-right">
                <Link
                  to={`/claims/${claim.id}`}
                  className="text-sm font-medium text-brand-600 hover:text-brand-700"
                >
                  {isStaff && ['submitted', 'under_review'].includes(claim.status)
                    ? 'Review'
                    : 'View'}
                </Link>
              </Td>
            </tr>
          )}
        />
        <Pagination meta={list.meta} onPage={list.setPage} />
      </Card>

      <Modal
        open={open}
        title="File an insurance claim"
        onClose={() => setOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="claim-form" loading={saving}>
              Submit claim
            </Button>
          </>
        }
      >
        <form id="claim-form" onSubmit={handleSubmit} className="space-y-4">
          <Field label="Policy" required error={errors.policy_id}>
            <Select
              value={form.policy_id}
              onChange={(event) => setForm({ ...form, policy_id: event.target.value })}
              error={errors.policy_id}
              required
            >
              <option value="">Select an active policy…</option>
              {policies.map((policy) => (
                <option key={policy.id} value={policy.id}>
                  {policy.policy_number} — {titleCase(policy.policy_type)}
                  {isStaff ? ` — ${policy.customer_name}` : ''} (cover{' '}
                  {money(policy.sum_assured)})
                </option>
              ))}
            </Select>
          </Field>

          <Field
            label="Claim amount (₹)"
            required
            error={errors.claim_amount}
            hint="Cannot exceed the sum assured on the policy."
          >
            <Input
              type="number"
              min="1"
              step="0.01"
              value={form.claim_amount}
              onChange={(event) => setForm({ ...form, claim_amount: event.target.value })}
              error={errors.claim_amount}
              required
            />
          </Field>

          <Field
            label="Reason for the claim"
            required
            error={errors.reason}
            hint="Describe what happened — at least 10 characters."
          >
            <Textarea
              rows={4}
              value={form.reason}
              onChange={(event) => setForm({ ...form, reason: event.target.value })}
              error={errors.reason}
              required
            />
          </Field>

          <Alert tone="info">
            After submitting, open the claim to upload supporting documents such as bills,
            reports or an FIR copy.
          </Alert>
        </form>
      </Modal>
    </div>
  )
}
