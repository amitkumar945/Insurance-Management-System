import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useResource, useToast } from '../hooks/useResource'
import { claimApi, documentApi, userApi } from '../services/api'
import { errorMessage } from '../services/client'
import {
  Alert,
  Badge,
  Button,
  Card,
  Field,
  Input,
  PageHeader,
  Select,
  Spinner,
  Table,
  Td,
  Textarea,
} from '../components/ui'
import { fileSize, formatDate, formatDateTime, money, titleCase } from '../utils/format'

const TIMELINE_STEPS = ['submitted', 'under_review', 'approved']

export default function ClaimDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { isStaff, isAdmin } = useAuth()
  const toast = useToast()
  const fileInput = useRef(null)

  const { data, loading, error, reload } = useResource(() => claimApi.get(id), [id])
  const [agents, setAgents] = useState([])
  const [review, setReview] = useState({ status: 'under_review', review_notes: '', approved_amount: '' })
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)

  useEffect(() => {
    if (!isAdmin) return
    userApi
      .agents()
      .then((response) => setAgents(response.items || []))
      .catch(() => setAgents([]))
  }, [isAdmin])

  useEffect(() => {
    if (data?.claim) {
      setReview((current) => ({
        ...current,
        approved_amount: current.approved_amount || String(data.claim.claim_amount ?? ''),
      }))
    }
  }, [data])

  if (loading) {
    return (
      <div className="grid place-items-center py-24">
        <Spinner size="lg" label="Loading claim…" />
      </div>
    )
  }
  if (error) return <Alert tone="error">{error}</Alert>
  if (!data) return null

  const { claim, documents } = data
  const isOpen = ['submitted', 'under_review'].includes(claim.status)

  async function submitReview(event) {
    event.preventDefault()
    setSaving(true)
    try {
      const payload = { status: review.status, review_notes: review.review_notes || undefined }
      if (review.status === 'approved') payload.approved_amount = Number(review.approved_amount)
      await claimApi.review(claim.id, payload)
      toast.success(`Claim marked as ${review.status.replace('_', ' ')}`)
      reload()
    } catch (err) {
      toast.error(errorMessage(err, 'Could not update this claim'))
    } finally {
      setSaving(false)
    }
  }

  async function assign(agentId) {
    try {
      await claimApi.assign(claim.id, { assigned_to_id: agentId ? Number(agentId) : null })
      toast.success('Assignment updated')
      reload()
    } catch (err) {
      toast.error(errorMessage(err, 'Could not assign this claim'))
    }
  }

  async function uploadDocument(event) {
    const file = event.target.files?.[0]
    if (!file) return
    setUploading(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      formData.append('customer_id', String(claim.customer_id))
      formData.append('doc_type', 'claim')
      formData.append('claim_id', String(claim.id))
      await documentApi.upload(formData)
      toast.success('Document attached to the claim')
      reload()
    } catch (err) {
      toast.error(errorMessage(err, 'Upload failed'))
    } finally {
      setUploading(false)
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  async function toggleVerify(document) {
    try {
      await documentApi.verify(document.id, !document.is_verified)
      toast.success(document.is_verified ? 'Verification withdrawn' : 'Document verified')
      reload()
    } catch (err) {
      toast.error(errorMessage(err, 'Could not update verification'))
    }
  }

  const stepIndex = claim.status === 'rejected' ? 2 : TIMELINE_STEPS.indexOf(claim.status)

  return (
    <div>
      <PageHeader
        title={claim.claim_number}
        subtitle={`${titleCase(claim.policy_type)} policy ${claim.policy_number} · ${claim.customer_name}`}
        actions={
          <Button variant="secondary" onClick={() => navigate(-1)}>
            ← Back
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

      {/* Workflow progress */}
      <Card className="mb-5">
        <ol className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {['Submitted', 'Under review', claim.status === 'rejected' ? 'Rejected' : 'Approved'].map(
            (label, index) => {
              const done = index <= stepIndex
              const isFinal = index === 2
              const tone = isFinal && claim.status === 'rejected' ? 'bg-rose-600' : 'bg-emerald-600'
              return (
                <li key={label} className="flex items-center gap-3">
                  <span
                    className={`grid size-7 place-items-center rounded-full text-xs font-semibold text-white
                      ${done ? tone : 'bg-slate-300'}`}
                  >
                    {index + 1}
                  </span>
                  <span
                    className={`text-sm font-medium ${done ? 'text-slate-800' : 'text-slate-400'}`}
                  >
                    {label}
                  </span>
                  {index < 2 && <span className="mx-1 hidden h-px w-10 bg-slate-200 sm:block" />}
                </li>
              )
            },
          )}
        </ol>
      </Card>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Claim details" className="lg:col-span-2">
          <dl className="grid gap-4 sm:grid-cols-2">
            {[
              ['Claim number', claim.claim_number],
              ['Filed on', formatDateTime(claim.submission_date)],
              ['Claim amount', money(claim.claim_amount)],
              ['Approved amount', claim.approved_amount ? money(claim.approved_amount) : '—'],
              ['Policy', claim.policy_number],
              ['Reviewed by', claim.reviewed_by_name || '—'],
              ['Reviewed on', claim.reviewed_at ? formatDateTime(claim.reviewed_at) : '—'],
              ['Assigned to', claim.assigned_to_name || 'Unassigned'],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs uppercase tracking-wide text-slate-500">{label}</dt>
                <dd className="mt-0.5 font-medium text-slate-800">{value}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-5">
            <p className="text-xs uppercase tracking-wide text-slate-500">Reason given</p>
            <p className="mt-1 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{claim.reason}</p>
          </div>

          {claim.review_notes && (
            <div className="mt-4">
              <p className="text-xs uppercase tracking-wide text-slate-500">Reviewer notes</p>
              <p
                className={`mt-1 rounded-lg p-3 text-sm ${
                  claim.status === 'rejected'
                    ? 'bg-rose-50 text-rose-800'
                    : 'bg-emerald-50 text-emerald-800'
                }`}
              >
                {claim.review_notes}
              </p>
            </div>
          )}

          <div className="mt-5 flex items-center gap-3">
            <Badge value={claim.status} />
            <Link
              to={`/policies/${claim.policy_id}`}
              className="text-sm font-medium text-brand-600 hover:text-brand-700"
            >
              View policy →
            </Link>
          </div>
        </Card>

        <div className="space-y-5">
          {isAdmin && (
            <Card title="Assign to an agent">
              <Select
                value={claim.assigned_to_id || ''}
                onChange={(event) => assign(event.target.value)}
              >
                <option value="">Unassigned</option>
                {agents.map((agent) => (
                  <option key={agent.id} value={agent.id}>
                    {agent.name} ({agent.role})
                  </option>
                ))}
              </Select>
            </Card>
          )}

          {isStaff && isOpen && (
            <Card title="Review decision">
              <form onSubmit={submitReview} className="space-y-4">
                <Field label="Decision" required>
                  <Select
                    value={review.status}
                    onChange={(event) => setReview({ ...review, status: event.target.value })}
                  >
                    <option value="under_review">Mark under review</option>
                    <option value="approved">Approve claim</option>
                    <option value="rejected">Reject claim</option>
                  </Select>
                </Field>

                {review.status === 'approved' && (
                  <Field
                    label="Approved amount (₹)"
                    required
                    hint={`Cannot exceed ${money(claim.claim_amount)}`}
                  >
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      max={claim.claim_amount}
                      value={review.approved_amount}
                      onChange={(event) =>
                        setReview({ ...review, approved_amount: event.target.value })
                      }
                      required
                    />
                  </Field>
                )}

                <Field
                  label="Notes"
                  required={review.status === 'rejected'}
                  hint={
                    review.status === 'rejected'
                      ? 'A reason is required when rejecting.'
                      : 'Optional context for the audit trail.'
                  }
                >
                  <Textarea
                    rows={3}
                    value={review.review_notes}
                    onChange={(event) => setReview({ ...review, review_notes: event.target.value })}
                    required={review.status === 'rejected'}
                  />
                </Field>

                <Button
                  type="submit"
                  loading={saving}
                  variant={review.status === 'rejected' ? 'danger' : 'success'}
                  className="w-full"
                >
                  Save decision
                </Button>
              </form>
            </Card>
          )}

          {!isOpen && (
            <Alert tone={claim.status === 'approved' ? 'success' : 'error'}>
              This claim was {claim.status} on {formatDate(claim.reviewed_at)} and can no longer be
              changed.
            </Alert>
          )}
        </div>
      </div>

      <div className="mt-5">
        <Card
          title="Supporting documents"
          subtitle="Bills, reports, photographs or an FIR copy"
          bodyClass=""
          actions={
            <>
              <input
                ref={fileInput}
                type="file"
                onChange={uploadDocument}
                accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx"
                className="hidden"
                id="claim-file"
              />
              <Button
                size="sm"
                loading={uploading}
                onClick={() => fileInput.current?.click()}
                disabled={!isOpen && !isStaff}
              >
                Upload document
              </Button>
            </>
          }
        >
          <Table
            columns={['File', 'Size', 'Uploaded', 'By', 'Verified', '']}
            rows={documents}
            empty="No documents attached yet. Upload the paperwork that supports this claim."
            renderRow={(document) => (
              <tr key={document.id} className="hover:bg-slate-50">
                <Td className="max-w-[18rem] truncate font-medium text-slate-800">
                  {document.file_name}
                </Td>
                <Td className="text-slate-600">{fileSize(document.file_size)}</Td>
                <Td className="text-slate-600">{formatDate(document.uploaded_at)}</Td>
                <Td className="text-slate-600">{document.uploaded_by_name || '—'}</Td>
                <Td>
                  <Badge value={document.is_verified ? 'verified' : 'pending'}>
                    {document.is_verified ? 'Verified' : 'Pending'}
                  </Badge>
                </Td>
                <Td className="text-right">
                  <div className="flex justify-end gap-1.5">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => documentApi.download(document.id, document.file_name)}
                    >
                      Download
                    </Button>
                    {isStaff && (
                      <Button
                        size="sm"
                        variant={document.is_verified ? 'ghost' : 'success'}
                        onClick={() => toggleVerify(document)}
                      >
                        {document.is_verified ? 'Unverify' : 'Verify'}
                      </Button>
                    )}
                  </div>
                </Td>
              </tr>
            )}
          />
        </Card>
      </div>
    </div>
  )
}
