import { render, screen, waitForElementToBeRemoved } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from '../context/AuthContext'
import ProtectedRoute from '../components/ProtectedRoute'
import { authApi } from '../services/api'

/**
 * Render a page the way App.jsx does: inside AuthProvider, a router, and —
 * when a user is given — the same ProtectedRoute guard, which is what holds
 * a page back until the session has been restored.
 *
 * The session itself is established exactly as in the real app: a token in
 * localStorage plus a /auth/me response.
 */
export async function renderPage(ui, { route = '/', path, user, roles } = {}) {
  if (user) {
    localStorage.setItem('ims.access_token', 'test-token')
    localStorage.setItem('ims.refresh_token', 'test-refresh')
    authApi.me.mockResolvedValue({ user })
  }

  const guarded = user ? <ProtectedRoute roles={roles}>{ui}</ProtectedRoute> : ui

  const result = render(
    <AuthProvider>
      <MemoryRouter initialEntries={[route]}>
        {path ? (
          <Routes>
            <Route path={path} element={guarded} />
          </Routes>
        ) : (
          guarded
        )}
      </MemoryRouter>
    </AuthProvider>,
  )

  // Wait out the session-restore spinner so assertions see the real page.
  const booting = screen.queryByLabelText('Checking your session…')
  if (booting) await waitForElementToBeRemoved(booting)

  return result
}
