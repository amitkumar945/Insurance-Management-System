import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { usePaginatedList, useResource, useToast } from '../hooks/useResource'
import { claimApi, paymentApi, policyApi } from '../services/api'
import { errorMessage } from '../services/client'
import {
  Alert,
  Badge,
  Button,
  Card,
  PageHeader,
  Spinner,
  StatCard,
  Table,
  Td,
} from '../components/ui'
import { formatDate, money, titleCase } from '../utils/format'

export default function PolicyDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { isStaff } = useAuth()
  const toast = useToast()

  const { data, loading, error, reload } = useResource(() => policyApi.get(id), [id])
  const payments = usePaginatedList(paymentApi.list, { policy_id: id }, { perPage: 50 })
  const claims = usePaginatedList(claimApi.list, { policy_id: id }, { perPage: 20 })

  const [busy, setBusy] = useState(null)

  if (loading) {
    return (
      <div className="grid place-items-center py-24">
        <Spinner size="lg" label="Loading policy…" />
      </div>
    )
  }
  if (error) return <Alert tone="error">{error}</Alert>
  if (!data) return null

  const policy = data.policy

  async function payInstalment(payment) {
    const method = window.prompt('Payment method (upi, card, netbanking, cash, cheque, bank_transfer)', 'upi')
    if (!method) return
    setBusy(payment.id)
    try {
      await paymentApi.pay(payment.id, { payment_method: method.trim().toLowerCase() })
      toast.success('Payment recorded')
      payments.reload()
      reload()
    } catch (err) {
      toast.error(errorMessage(err, 'Could not record this payment'))
    } finally {
      setBusy(null)
    }
  }

  async function downloadPdf() {
    try {
      await policyApi.downloadDocument(policy.id, policy.policy_number)
    } catch (err) {
      toast.error(errorMessage(err, 'Could not download the document'))
    }
  }

  const paid = payments.items.filter((item) => item.payment_status === 'paid')
  const collected = paid.reduce((total, item) => total + Number(item.amount), 0)
  const outstanding = payments.items
    .filter((item) => item.payment_status !== 'paid')
    .reduce((total, item) => total + Number(item.amount), 0)

  return (
    <div>
      <PageHeader
        title={policy.policy_number}
        subtitle={`${titleCase(policy.policy_type)} insurance · ${policy.customer_name}`}
        actions={
          <>
            <Button variant="secondary" onClick={() => navigate(-1)}>
              ← Back
            </Button>
            <Button onClick={downloadPdf}>Download policy PDF</Button>
          </>
        }
      />

      {toast.toast && (
        <div className="mb-4">
          <Alert tone={toast.toast.tone} onDismiss={toast.dismiss}>
            {toast.toast.message}
          </Alert>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Status" value={titleCase(policy.status)} tone="brand" />
        <StatCard label="Annual premium" value={money(policy.premium_amount)} tone="amber" />
        <StatCard label="Collected" value={money(collected)} hint={`${paid.length} instalments`} tone="emerald" />
        <StatCard
          label="Outstanding"
          value={money(outstanding)}
          tone={outstanding > 0 ? 'rose' : 'slate'}
        />
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-3">
        <Card title="Cover details">
          <dl className="space-y-3 text-sm">
            {[
              ['Policy number', policy.policy_number],
              ['Type', titleCase(policy.policy_type)],
              ['Sum assured', money(policy.sum_assured)],
              ['Start date', formatDate(policy.start_date)],
              ['End date', formatDate(policy.end_date)],
              [
                'Days to expiry',
                policy.status === 'active' ? `${policy.days_to_expiry} days` : '—',
              ],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 border-b border-slate-100 pb-2">
                <dt className="text-slate-500">{label}</dt>
                <dd className="text-right font-medium text-slate-800">{value}</dd>
              </div>
            ))}
            <div className="flex items-center justify-between gap-4">
              <dt className="text-slate-500">Policyholder</dt>
              <dd>
                {isStaff ? (
                  <Link
                    to={`/customers/${policy.customer_id}`}
                    className="font-medium text-brand-700 hover:underline"
                  >
                    {policy.customer_name}
                  </Link>
                ) : (
                  <span className="font-medium text-slate-800">{policy.customer_name}</span>
                )}
              </dd>
            </div>
          </dl>
          {policy.notes && (
            <div className="mt-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
              {policy.notes}
            </div>
          )}
        </Card>

        <Card title="Premium schedule" className="lg:col-span-2" bodyClass="">
          <div className="scroll-thin max-h-[26rem] overflow-y-auto">
            <Table
              loading={payments.loading}
              columns={['Due date', 'Amount', 'Status', 'Paid on', 'Reference', '']}
              rows={payments.items}
              empty="No premium instalments scheduled."
              renderRow={(payment) => (
                <tr key={payment.id} className="hover:bg-slate-50">
                  <Td className="text-slate-600">{formatDate(payment.due_date)}</Td>
                  <Td className="font-medium">{money(payment.amount)}</Td>
                  <Td>
                    <Badge value={payment.payment_status} />
                  </Td>
                  <Td className="text-slate-600">{formatDate(payment.payment_date)}</Td>
                  <Td className="text-slate-500">{payment.reference_number || '—'}</Td>
                  <Td className="text-right">
                    {payment.payment_status !== 'paid' && (
                      <Button
                        size="sm"
                        variant="success"
                        loading={busy === payment.id}
                        onClick={() => payInstalment(payment)}
                      >
                        Pay
                      </Button>
                    )}
                  </Td>
                </tr>
              )}
            />
          </div>
        </Card>
      </div>

      <div className="mt-5">
        <Card title="Claims against this policy" bodyClass="">
          <Table
            loading={claims.loading}
            columns={['Claim', 'Filed on', 'Claimed', 'Approved', 'Status']}
            rows={claims.items}
            empty="No claims filed against this policy."
            renderRow={(claim) => (
              <tr key={claim.id} className="hover:bg-slate-50">
                <Td>
                  <Link to={`/claims/${claim.id}`} className="font-medium text-brand-700 hover:underline">
                    {claim.claim_number}
                  </Link>
                </Td>
                <Td className="text-slate-600">{formatDate(claim.submission_date)}</Td>
                <Td>{money(claim.claim_amount)}</Td>
                <Td>{claim.approved_amount ? money(claim.approved_amount) : '—'}</Td>
                <Td>
                  <Badge value={claim.status} />
                </Td>
              </tr>
            )}
          />
        </Card>
      </div>
    </div>
  )
}
