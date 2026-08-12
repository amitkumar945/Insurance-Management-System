import { Link, useNavigate, useParams } from 'react-router-dom'
import { useResource } from '../hooks/useResource'
import { customerApi } from '../services/api'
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
import { formatDate, formatDateTime, money, titleCase } from '../utils/format'

export default function CustomerDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { data, loading, error } = useResource(() => customerApi.history(id), [id])

  if (loading) {
    return (
      <div className="grid place-items-center py-24">
        <Spinner size="lg" label="Loading customer…" />
      </div>
    )
  }
  if (error) return <Alert tone="error">{error}</Alert>
  if (!data) return null

  const { customer, policies, claims, payments, documents, summary } = data

  return (
    <div>
      <PageHeader
        title={customer.name}
        subtitle={`${customer.email} · ${customer.phone}`}
        actions={
          <Button variant="secondary" onClick={() => navigate(-1)}>
            ← Back
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Policies" value={summary.total_policies} hint={`${summary.active_policies} active`} />
        <StatCard label="Claims" value={summary.total_claims} hint={`${summary.approved_claims} approved`} tone="amber" />
        <StatCard label="Premium paid" value={money(summary.total_paid)} tone="emerald" />
        <StatCard
          label="Outstanding"
          value={money(summary.outstanding)}
          tone={summary.outstanding > 0 ? 'rose' : 'slate'}
        />
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-3">
        <Card title="Profile" className="lg:col-span-1">
          <dl className="space-y-3 text-sm">
            {[
              ['Full name', customer.name],
              ['Email', customer.email],
              ['Phone', customer.phone],
              ['Date of birth', formatDate(customer.dob)],
              ['City', customer.city || '—'],
              ['Address', customer.address || '—'],
              ['Registered', formatDate(customer.created_at)],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 border-b border-slate-100 pb-2">
                <dt className="text-slate-500">{label}</dt>
                <dd className="text-right font-medium text-slate-800">{value}</dd>
              </div>
            ))}
            <div className="flex items-center justify-between gap-4 pt-1">
              <dt className="text-slate-500">Status</dt>
              <dd>
                <Badge value={customer.is_active ? 'active' : 'cancelled'}>
                  {customer.is_active ? 'Active' : 'Inactive'}
                </Badge>
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-slate-500">Login account</dt>
              <dd className="font-medium text-slate-800">
                {customer.user_id ? 'Yes' : 'Not created'}
              </dd>
            </div>
          </dl>
        </Card>

        <Card title="Policies" className="lg:col-span-2" bodyClass="">
          <Table
            columns={['Policy', 'Type', 'Premium', 'Cover period', 'Status']}
            rows={policies}
            empty="No policies issued for this customer yet."
            renderRow={(policy) => (
              <tr key={policy.id} className="hover:bg-slate-50">
                <Td>
                  <Link
                    to={`/policies/${policy.id}`}
                    className="font-medium text-brand-700 hover:underline"
                  >
                    {policy.policy_number}
                  </Link>
                </Td>
                <Td>{titleCase(policy.policy_type)}</Td>
                <Td>{money(policy.premium_amount)}</Td>
                <Td className="text-slate-600">
                  {formatDate(policy.start_date)} – {formatDate(policy.end_date)}
                </Td>
                <Td>
                  <Badge value={policy.status} />
                </Td>
              </tr>
            )}
          />
        </Card>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <Card title="Claim history" bodyClass="">
          <Table
            columns={['Claim', 'Filed', 'Amount', 'Status']}
            rows={claims}
            empty="No claims filed."
            renderRow={(claim) => (
              <tr key={claim.id} className="hover:bg-slate-50">
                <Td>
                  <Link to={`/claims/${claim.id}`} className="font-medium text-brand-700 hover:underline">
                    {claim.claim_number}
                  </Link>
                </Td>
                <Td className="text-slate-600">{formatDate(claim.submission_date)}</Td>
                <Td>{money(claim.claim_amount)}</Td>
                <Td>
                  <Badge value={claim.status} />
                </Td>
              </tr>
            )}
          />
        </Card>

        <Card title="Documents" bodyClass="">
          <Table
            columns={['File', 'Type', 'Uploaded', 'Verified']}
            rows={documents}
            empty="No documents uploaded."
            renderRow={(document) => (
              <tr key={document.id} className="hover:bg-slate-50">
                <Td className="max-w-[16rem] truncate">{document.file_name}</Td>
                <Td>{titleCase(document.doc_type)}</Td>
                <Td className="text-slate-600">{formatDate(document.uploaded_at)}</Td>
                <Td>
                  <Badge value={document.is_verified ? 'verified' : 'pending'}>
                    {document.is_verified ? 'Verified' : 'Pending'}
                  </Badge>
                </Td>
              </tr>
            )}
          />
        </Card>
      </div>

      <div className="mt-5">
        <Card title="Premium payment history" bodyClass="">
          <div className="scroll-thin max-h-96 overflow-y-auto">
            <Table
              columns={['Policy', 'Due date', 'Amount', 'Paid on', 'Method', 'Reference', 'Status']}
              rows={payments}
              empty="No premium records."
              renderRow={(payment) => (
                <tr key={payment.id} className="hover:bg-slate-50">
                  <Td className="text-slate-600">{payment.policy_number}</Td>
                  <Td className="text-slate-600">{formatDate(payment.due_date)}</Td>
                  <Td className="font-medium">{money(payment.amount)}</Td>
                  <Td className="text-slate-600">{formatDateTime(payment.payment_date)}</Td>
                  <Td>{payment.payment_method ? titleCase(payment.payment_method) : '—'}</Td>
                  <Td className="text-slate-500">{payment.reference_number || '—'}</Td>
                  <Td>
                    <Badge value={payment.payment_status} />
                  </Td>
                </tr>
              )}
            />
          </div>
        </Card>
      </div>
    </div>
  )
}
