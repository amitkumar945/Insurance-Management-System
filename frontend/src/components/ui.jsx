import { useEffect } from 'react'

/* ------------------------------------------------------------------ buttons */

const VARIANTS = {
  primary: 'bg-brand-600 text-white hover:bg-brand-700 focus:ring-brand-500',
  secondary:
    'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 focus:ring-slate-400',
  danger: 'bg-rose-600 text-white hover:bg-rose-700 focus:ring-rose-500',
  success: 'bg-emerald-600 text-white hover:bg-emerald-700 focus:ring-emerald-500',
  ghost: 'text-slate-600 hover:bg-slate-100 focus:ring-slate-300',
}

const SIZES = {
  sm: 'px-2.5 py-1.5 text-xs',
  md: 'px-4 py-2 text-sm',
  lg: 'px-5 py-2.5 text-base',
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  className = '',
  children,
  ...props
}) {
  return (
    <button
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-lg font-medium
        transition focus:outline-none focus:ring-2 focus:ring-offset-1
        disabled:cursor-not-allowed disabled:opacity-60
        ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...props}
    >
      {loading && <Spinner size="sm" />}
      {children}
    </button>
  )
}

/* -------------------------------------------------------------------- cards */

export function Card({ title, subtitle, actions, className = '', bodyClass = '', children }) {
  return (
    <section
      className={`rounded-xl border border-slate-200 bg-white shadow-sm ${className}`}
    >
      {(title || actions) && (
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div>
            {title && <h2 className="font-semibold text-slate-800">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={bodyClass || 'p-5'}>{children}</div>
    </section>
  )
}

export function StatCard({ label, value, hint, tone = 'brand', icon }) {
  const tones = {
    brand: 'bg-brand-50 text-brand-700',
    emerald: 'bg-emerald-50 text-emerald-700',
    amber: 'bg-amber-50 text-amber-700',
    rose: 'bg-rose-50 text-rose-700',
    slate: 'bg-slate-100 text-slate-700',
  }
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            {label}
          </p>
          <p className="mt-2 truncate text-2xl font-semibold text-slate-900">{value}</p>
          {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
        </div>
        {icon && (
          <span className={`grid size-10 shrink-0 place-items-center rounded-lg ${tones[tone]}`}>
            {icon}
          </span>
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------- badges */

const BADGE_TONES = {
  active: 'bg-emerald-100 text-emerald-800 ring-emerald-600/20',
  approved: 'bg-emerald-100 text-emerald-800 ring-emerald-600/20',
  paid: 'bg-emerald-100 text-emerald-800 ring-emerald-600/20',
  verified: 'bg-emerald-100 text-emerald-800 ring-emerald-600/20',
  pending: 'bg-amber-100 text-amber-800 ring-amber-600/20',
  submitted: 'bg-sky-100 text-sky-800 ring-sky-600/20',
  under_review: 'bg-indigo-100 text-indigo-800 ring-indigo-600/20',
  expired: 'bg-slate-200 text-slate-700 ring-slate-500/20',
  cancelled: 'bg-slate-200 text-slate-700 ring-slate-500/20',
  rejected: 'bg-rose-100 text-rose-800 ring-rose-600/20',
  overdue: 'bg-rose-100 text-rose-800 ring-rose-600/20',
  failed: 'bg-rose-100 text-rose-800 ring-rose-600/20',
  admin: 'bg-purple-100 text-purple-800 ring-purple-600/20',
  agent: 'bg-brand-100 text-brand-800 ring-brand-600/20',
  customer: 'bg-slate-100 text-slate-700 ring-slate-500/20',
}

export function Badge({ value, children, className = '' }) {
  const key = String(value || '').toLowerCase()
  const tone = BADGE_TONES[key] || 'bg-slate-100 text-slate-700 ring-slate-500/20'
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium
        capitalize ring-1 ring-inset ${tone} ${className}`}
    >
      {children ?? String(value || '').replace(/_/g, ' ')}
    </span>
  )
}

/* ------------------------------------------------------------------- inputs */

const FIELD_BASE = `w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-800
  placeholder:text-slate-400 focus:outline-none focus:ring-2 disabled:bg-slate-50`

export function Field({ label, error, hint, required, children, className = '' }) {
  return (
    <label className={`block ${className}`}>
      {label && (
        <span className="mb-1.5 block text-sm font-medium text-slate-700">
          {label}
          {required && <span className="ml-0.5 text-rose-500">*</span>}
        </span>
      )}
      {children}
      {error ? (
        <span className="mt-1 block text-xs text-rose-600">{error}</span>
      ) : (
        hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>
      )}
    </label>
  )
}

export function Input({ error, className = '', ...props }) {
  return (
    <input
      className={`${FIELD_BASE} ${
        error
          ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-200'
          : 'border-slate-300 focus:border-brand-500 focus:ring-brand-200'
      } ${className}`}
      {...props}
    />
  )
}

export function Textarea({ error, className = '', rows = 4, ...props }) {
  return (
    <textarea
      rows={rows}
      className={`${FIELD_BASE} ${
        error
          ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-200'
          : 'border-slate-300 focus:border-brand-500 focus:ring-brand-200'
      } ${className}`}
      {...props}
    />
  )
}

export function Select({ error, className = '', children, ...props }) {
  return (
    <select
      className={`${FIELD_BASE} ${
        error
          ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-200'
          : 'border-slate-300 focus:border-brand-500 focus:ring-brand-200'
      } ${className}`}
      {...props}
    >
      {children}
    </select>
  )
}

/* ------------------------------------------------------------------- tables */

export function Table({ columns, rows, renderRow, empty = 'Nothing to show yet.', loading }) {
  return (
    <div className="scroll-thin overflow-x-auto">
      <table className="min-w-full divide-y divide-slate-200 text-sm">
        <thead className="bg-slate-50">
          <tr>
            {columns.map((column) => (
              <th
                key={column.key || column}
                scope="col"
                className={`whitespace-nowrap px-4 py-3 text-left text-xs font-semibold
                  uppercase tracking-wide text-slate-500 ${column.className || ''}`}
              >
                {column.label ?? column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white">
          {loading && (
            <tr>
              <td colSpan={columns.length} className="px-4 py-12 text-center">
                <Spinner label="Loading…" />
              </td>
            </tr>
          )}
          {!loading && rows.length === 0 && (
            <tr>
              <td colSpan={columns.length} className="px-4 py-12 text-center text-slate-500">
                {empty}
              </td>
            </tr>
          )}
          {!loading && rows.map(renderRow)}
        </tbody>
      </table>
    </div>
  )
}

export const Td = ({ className = '', children, ...props }) => (
  <td className={`whitespace-nowrap px-4 py-3 text-slate-700 ${className}`} {...props}>
    {children}
  </td>
)

export function Pagination({ meta, onPage }) {
  if (!meta || meta.pages <= 1) return null
  const { page, pages, total, per_page: perPage } = meta
  const from = (page - 1) * perPage + 1
  const to = Math.min(page * perPage, total)

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3">
      <p className="text-xs text-slate-500">
        Showing <span className="font-medium text-slate-700">{from}</span>–
        <span className="font-medium text-slate-700">{to}</span> of{' '}
        <span className="font-medium text-slate-700">{total}</span>
      </p>
      <div className="flex items-center gap-1">
        <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Previous
        </Button>
        <span className="px-3 text-xs text-slate-600">
          Page {page} of {pages}
        </span>
        <Button
          size="sm"
          variant="secondary"
          disabled={page >= pages}
          onClick={() => onPage(page + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------ modal & alerts */

export function Modal({ open, title, onClose, children, footer, size = 'md' }) {
  useEffect(() => {
    if (!open) return undefined
    const onKey = (event) => event.key === 'Escape' && onClose?.()
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open, onClose])

  if (!open) return null
  const widths = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl' }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 sm:items-center">
      <div
        className={`w-full ${widths[size]} rounded-xl bg-white shadow-xl`}
        role="dialog"
        aria-modal="true"
      >
        <header className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <h3 className="font-semibold text-slate-800">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            <svg className="size-5" viewBox="0 0 20 20" fill="currentColor">
              <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
            </svg>
          </button>
        </header>
        <div className="scroll-thin max-h-[70vh] overflow-y-auto px-5 py-4">{children}</div>
        {footer && (
          <footer className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3.5">
            {footer}
          </footer>
        )}
      </div>
    </div>
  )
}

export function Alert({ tone = 'info', title, children, onDismiss }) {
  const tones = {
    info: 'bg-sky-50 text-sky-800 border-sky-200',
    success: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    warning: 'bg-amber-50 text-amber-800 border-amber-200',
    error: 'bg-rose-50 text-rose-800 border-rose-200',
  }
  return (
    <div className={`flex items-start gap-3 rounded-lg border px-4 py-3 text-sm ${tones[tone]}`}>
      <div className="flex-1">
        {title && <p className="font-medium">{title}</p>}
        {children && <div className={title ? 'mt-0.5' : ''}>{children}</div>}
      </div>
      {onDismiss && (
        <button type="button" onClick={onDismiss} className="opacity-60 hover:opacity-100">
          ✕
        </button>
      )}
    </div>
  )
}

export function Spinner({ size = 'md', label }) {
  const sizes = { sm: 'size-4 border-2', md: 'size-6 border-2', lg: 'size-10 border-[3px]' }
  return (
    <span className="inline-flex items-center gap-2">
      <span
        className={`inline-block animate-spin rounded-full border-current border-t-transparent
          text-brand-600 ${sizes[size]}`}
        role="status"
        aria-label={label || 'Loading'}
      />
      {label && <span className="text-sm text-slate-500">{label}</span>}
    </span>
  )
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function EmptyState({ title, message, action }) {
  return (
    <div className="px-4 py-14 text-center">
      <p className="font-medium text-slate-700">{title}</p>
      {message && <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">{message}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  )
}
