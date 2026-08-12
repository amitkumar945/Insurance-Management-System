import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { usePaginatedList, useToast } from '../hooks/useResource'
import { customerApi, documentApi } from '../services/api'
import { errorMessage } from '../services/client'
import {
  Alert,
  Badge,
  Button,
  Card,
  Field,
  Modal,
  PageHeader,
  Pagination,
  Select,
  Table,
  Td,
} from '../components/ui'
import { fileSize, formatDateTime, titleCase } from '../utils/format'

const DOC_TYPES = ['identity', 'address_proof', 'policy', 'claim', 'other']

export default function Documents() {
  const { user, isStaff } = useAuth()
  const toast = useToast()
  const fileInput = useRef(null)

  const list = usePaginatedList(documentApi.list, { doc_type: '', verified: '' }, { perPage: 15 })

  const [customers, setCustomers] = useState([])
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ customer_id: '', doc_type: 'identity' })
  const [file, setFile] = useState(null)
  const [uploading, setUploading] = useState(false)

  useEffect(() => {
    if (!isStaff || !open) return
    customerApi
      .list({ per_page: 100, status: 'active' })
      .then((data) => setCustomers(data.items || []))
      .catch(() => setCustomers([]))
  }, [isStaff, open])

  function openUpload() {
    setForm({
      customer_id: isStaff ? '' : String(user.customer_id || ''),
      doc_type: 'identity',
    })
    setFile(null)
    setOpen(true)
  }

  async function handleUpload(event) {
    event.preventDefault()
    if (!file) {
      toast.error('Choose a file to upload')
      return
    }
    setUploading(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      formData.append('customer_id', String(form.customer_id))
      formData.append('doc_type', form.doc_type)
      await documentApi.upload(formData)
      toast.success('Document uploaded successfully')
      setOpen(false)
      setFile(null)
      list.reload()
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
      list.reload()
    } catch (err) {
      toast.error(errorMessage(err, 'Could not update verification'))
    }
  }

  async function handleDelete(document) {
    if (!window.confirm(`Delete "${document.file_name}"? This cannot be undone.`)) return
    try {
      await documentApi.remove(document.id)
      toast.success('Document deleted')
      list.reload()
    } catch (err) {
      toast.error(errorMessage(err, 'Could not delete this document'))
    }
  }

  async function handleDownload(document) {
    try {
      await documentApi.download(document.id, document.file_name)
    } catch (err) {
      toast.error(errorMessage(err, 'Could not download this file'))
    }
  }

  return (
    <div>
      <PageHeader
        title="Documents"
        subtitle={
          isStaff
            ? 'Verify identity paperwork and claim evidence.'
            : 'Upload your KYC documents and download what you have shared.'
        }
        actions={<Button onClick={openUpload}>+ Upload document</Button>}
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
          <Select
            value={list.filters.doc_type}
            onChange={(event) => list.setFilter('doc_type', event.target.value)}
            className="max-w-[12rem]"
          >
            <option value="">All document types</option>
            {DOC_TYPES.map((type) => (
              <option key={type} value={type}>
                {titleCase(type)}
              </option>
            ))}
          </Select>
          <Select
            value={list.filters.verified}
            onChange={(event) => list.setFilter('verified', event.target.value)}
            className="max-w-[11rem]"
          >
            <option value="">Verified and pending</option>
            <option value="true">Verified only</option>
            <option value="false">Pending only</option>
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
          columns={[
            'File',
            ...(isStaff ? ['Customer'] : []),
            'Type',
            'Size',
            'Uploaded',
            'Status',
            '',
          ]}
          rows={list.items}
          empty="No documents here yet."
          renderRow={(document) => (
            <tr key={document.id} className="hover:bg-slate-50">
              <Td className="max-w-[18rem] truncate font-medium text-slate-800">
                {document.file_name}
                {document.claim_id && (
                  <Link
                    to={`/claims/${document.claim_id}`}
                    className="ml-2 text-xs font-normal text-brand-600 hover:underline"
                  >
                    (claim)
                  </Link>
                )}
              </Td>
              {isStaff && (
                <Td>
                  <Link
                    to={`/customers/${document.customer_id}`}
                    className="text-slate-700 hover:underline"
                  >
                    {document.customer_name}
                  </Link>
                </Td>
              )}
              <Td>{titleCase(document.doc_type)}</Td>
              <Td className="text-slate-600">{fileSize(document.file_size)}</Td>
              <Td className="text-slate-600">{formatDateTime(document.uploaded_at)}</Td>
              <Td>
                <Badge value={document.is_verified ? 'verified' : 'pending'}>
                  {document.is_verified ? 'Verified' : 'Pending'}
                </Badge>
              </Td>
              <Td className="text-right">
                <div className="flex justify-end gap-1.5">
                  <Button size="sm" variant="secondary" onClick={() => handleDownload(document)}>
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
                  <Button size="sm" variant="danger" onClick={() => handleDelete(document)}>
                    Delete
                  </Button>
                </div>
              </Td>
            </tr>
          )}
        />
        <Pagination meta={list.meta} onPage={list.setPage} />
      </Card>

      <Modal
        open={open}
        title="Upload a document"
        onClose={() => setOpen(false)}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="upload-form" loading={uploading}>
              Upload
            </Button>
          </>
        }
      >
        <form id="upload-form" onSubmit={handleUpload} className="space-y-4">
          {isStaff && (
            <Field label="Customer" required>
              <Select
                value={form.customer_id}
                onChange={(event) => setForm({ ...form, customer_id: event.target.value })}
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
          )}

          <Field label="Document type" required>
            <Select
              value={form.doc_type}
              onChange={(event) => setForm({ ...form, doc_type: event.target.value })}
              required
            >
              {DOC_TYPES.map((type) => (
                <option key={type} value={type}>
                  {titleCase(type)}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="File" required hint="PDF, PNG, JPG, WEBP or DOC — up to 10 MB">
            <input
              ref={fileInput}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx"
              onChange={(event) => setFile(event.target.files?.[0] || null)}
              required
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm
                file:mr-3 file:rounded-md file:border-0 file:bg-brand-50 file:px-3 file:py-1.5
                file:text-sm file:font-medium file:text-brand-700 hover:file:bg-brand-100"
            />
          </Field>

          {file && (
            <p className="text-xs text-slate-500">
              Selected: <span className="font-medium text-slate-700">{file.name}</span> (
              {fileSize(file.size)})
            </p>
          )}
        </form>
      </Modal>
    </div>
  )
}
