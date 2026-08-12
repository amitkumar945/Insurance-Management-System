import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { Spinner } from './ui'

/**
 * Gate a route on authentication and, optionally, on role.
 * Unauthenticated users are sent to /login; the wrong role gets a clear
 * "not allowed" screen rather than a silent redirect.
 */
export default function ProtectedRoute({ roles, children }) {
  const { isAuthenticated, loading, user } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center">
        <Spinner size="lg" label="Checking your session…" />
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  if (roles && !roles.includes(user.role)) {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <p className="text-4xl">🔒</p>
        <h2 className="mt-3 text-lg font-semibold text-slate-800">Access restricted</h2>
        <p className="mt-1 text-sm text-slate-500">
          Your role ({user.role}) does not have permission to open this page.
        </p>
        <a
          href="/dashboard"
          className="mt-5 inline-block rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
        >
          Back to dashboard
        </a>
      </div>
    )
  }

  return children
}
