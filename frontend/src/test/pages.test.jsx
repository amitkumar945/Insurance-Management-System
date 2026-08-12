import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Every page talks to the API through this module, so mocking it here covers
// the whole data layer without touching the network.
vi.mock('../services/api', () => {
  const fn = () => vi.fn()
  return {
    authApi: { login: fn(), register: fn(), me: fn(), updateProfile: fn(), changePassword: fn() },
    customerApi: {
      list: fn(), get: fn(), create: fn(), update: fn(), deactivate: fn(), history: fn(),
    },
    policyApi: {
      list: fn(), get: fn(), create: fn(), update: fn(), renew: fn(), cancel: fn(),
      expiring: fn(), downloadDocument: fn(),
    },
    claimApi: { list: fn(), get: fn(), submit: fn(), review: fn(), assign: fn() },
    paymentApi: { list: fn(), get: fn(), create: fn(), pay: fn(), remove: fn(), due: fn() },
    documentApi: { list: fn(), upload: fn(), verify: fn(), remove: fn(), download: fn() },
    reportApi: { dashboard: fn(), summary: fn(), monthly: fn(), mySummary: fn(), exportPdf: fn() },
    userApi: { list: fn(), agents: fn(), create: fn(), update: fn(), deactivate: fn() },
  }
})

const {
  authApi, claimApi, customerApi, documentApi, paymentApi, policyApi, reportApi, userApi,
} = await import('../services/api')

const { renderPage } = await import('./render')
const fixtures = await import('./fixtures')

const Login = (await import('../pages/Login')).default
const Dashboard = (await import('../pages/Dashboard')).default
const Customers = (await import('../pages/Customers')).default
const Policies = (await import('../pages/Policies')).default
const Claims = (await import('../pages/Claims')).default
const ClaimDetail = (await import('../pages/ClaimDetail')).default
const Payments = (await import('../pages/Payments')).default
const Documents = (await import('../pages/Documents')).default
const Reports = (await import('../pages/Reports')).default
const Users = (await import('../pages/Users')).default

const { adminUser, customerUser, page, dashboardData, mySummary, duePayments } = fixtures

beforeEach(() => {
  policyApi.expiring.mockResolvedValue({ window_days: 30, count: 0, items: [] })
  paymentApi.due.mockResolvedValue(duePayments)
  reportApi.dashboard.mockResolvedValue(dashboardData)
  reportApi.monthly.mockResolvedValue({
    rows: [
      {
        month: 'Aug 2026',
        new_customers: 2,
        policies_sold: 3,
        premium_written: 60000,
        premium_collected: 45000,
        claims_filed: 1,
        claim_payout: 12000,
      },
    ],
  })
  reportApi.mySummary.mockResolvedValue(mySummary)
  customerApi.list.mockResolvedValue(page([fixtures.customer]))
  policyApi.list.mockResolvedValue(page([fixtures.policy]))
  claimApi.list.mockResolvedValue(page([fixtures.claim]))
  paymentApi.list.mockResolvedValue(page([fixtures.payment]))
  documentApi.list.mockResolvedValue(page([fixtures.document]))
  userApi.list.mockResolvedValue(page([adminUser]))
  userApi.agents.mockResolvedValue({ items: [adminUser] })
})

describe('Login', () => {
  it('renders the sign-in form', async () => {
    await renderPage(<Login />)
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.getByLabelText(/email address/i)).toBeInTheDocument()
  })

  it('fills the form from a demo account shortcut', async () => {
    const user = userEvent.setup()
    await renderPage(<Login />)
    await user.click(screen.getByText('Administrator'))
    expect(screen.getByLabelText(/email address/i)).toHaveValue('admin@insurance.com')
  })

  it('shows the server error when credentials are wrong', async () => {
    const user = userEvent.setup()
    authApi.login.mockRejectedValue({
      response: { status: 401, data: { error: 'Invalid email or password' } },
    })
    await renderPage(<Login />)
    await user.type(screen.getByLabelText(/email address/i), 'a@b.com')
    await user.type(screen.getByLabelText(/password/i), 'wrongpass')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByText('Invalid email or password')).toBeInTheDocument()
  })
})

describe('Dashboard', () => {
  it('shows business KPIs for staff', async () => {
    await renderPage(<Dashboard />, { user: adminUser })
    expect(await screen.findByText(/Welcome back, Admin/)).toBeInTheDocument()
    expect(screen.getByText('Premium collected')).toBeInTheDocument()
    // 12 active policies out of 18 issued.
    expect(screen.getByText('Active policies')).toBeInTheDocument()
    expect(screen.getByText('18 issued in total')).toBeInTheDocument()
    expect(screen.getByText(/4 overdue premium/)).toBeInTheDocument()
  })

  it('shows the customer view for a customer login', async () => {
    await renderPage(<Dashboard />, { user: customerUser })
    expect(await screen.findByText(/Hello, Amit/)).toBeInTheDocument()
    expect(screen.getByText('You have overdue premiums')).toBeInTheDocument()
    // Staff-only tiles must not leak into the customer dashboard.
    expect(screen.queryByText('Premium collected')).not.toBeInTheDocument()
    expect(reportApi.dashboard).not.toHaveBeenCalled()
  })
})

describe('Customers', () => {
  it('lists customers and opens the registration form', async () => {
    const user = userEvent.setup()
    await renderPage(<Customers />, { user: adminUser })
    expect(await screen.findByRole('link', { name: 'Amit Kumar' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '+ Register customer' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('Register a new customer')
  })

  it('sends the search term to the API', async () => {
    const user = userEvent.setup()
    await renderPage(<Customers />, { user: adminUser })
    await user.type(screen.getByPlaceholderText(/search by name/i), 'Sneha')
    await waitFor(() =>
      expect(customerApi.list).toHaveBeenCalledWith(expect.objectContaining({ search: 'Sneha' })),
    )
  })
})

describe('Policies', () => {
  it('shows the issue-policy action for staff', async () => {
    await renderPage(<Policies />, { user: adminUser })
    expect(await screen.findByRole('link', { name: 'POL-2026-A1B2C3' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '+ New policy' })).toBeInTheDocument()
    expect(screen.getByText('Amit Kumar')).toBeInTheDocument()
  })

  it('hides staff-only actions from customers', async () => {
    await renderPage(<Policies />, { user: customerUser })
    expect(await screen.findByRole('link', { name: 'POL-2026-A1B2C3' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '+ New policy' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument()
  })
})

describe('Claims', () => {
  it('lists claims with their status', async () => {
    await renderPage(<Claims />, { user: adminUser })
    expect(await screen.findByRole('link', { name: 'CLM-2026-X9Y8Z7' })).toBeInTheDocument()
    expect(screen.getByText('submitted')).toBeInTheDocument()
  })

  it('validates the claim form through the API error', async () => {
    const user = userEvent.setup()
    claimApi.submit.mockRejectedValue({
      response: { status: 422, data: { error: 'Validation failed', fields: { reason: ['Too short'] } } },
    })
    await renderPage(<Claims />, { user: customerUser })
    await user.click(screen.getByRole('button', { name: '+ File a claim' }))
    await waitFor(() => expect(policyApi.list).toHaveBeenCalled())

    const dialog = within(screen.getByRole('dialog'))
    await user.selectOptions(dialog.getByRole('combobox'), '7')
    await user.type(dialog.getByLabelText(/claim amount/i), '5000')
    await user.type(dialog.getByLabelText(/reason for the claim/i), 'A detailed reason here.')
    await user.click(screen.getByRole('button', { name: 'Submit claim' }))

    expect(await screen.findByText('reason: Too short')).toBeInTheDocument()
  })
})

describe('ClaimDetail', () => {
  beforeEach(() => {
    claimApi.get.mockResolvedValue({
      claim: fixtures.claim,
      documents: [{ ...fixtures.document, claim_id: 3, doc_type: 'claim' }],
    })
  })

  it('offers the review panel to an agent', async () => {
    await renderPage(<ClaimDetail />, {
      user: { ...adminUser, role: 'agent' },
      route: '/claims/3',
      path: '/claims/:id',
    })
    expect(await screen.findByText('Review decision')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save decision' })).toBeInTheDocument()
  })

  it('hides the review panel from the claimant', async () => {
    await renderPage(<ClaimDetail />, {
      user: customerUser,
      route: '/claims/3',
      path: '/claims/:id',
    })
    expect(await screen.findByText('Claim details')).toBeInTheDocument()
    expect(screen.queryByText('Review decision')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Verify' })).not.toBeInTheDocument()
  })

  it('submits an approval decision', async () => {
    const user = userEvent.setup()
    claimApi.review.mockResolvedValue({ claim: { ...fixtures.claim, status: 'approved' } })
    await renderPage(<ClaimDetail />, {
      user: { ...adminUser, role: 'agent' },
      route: '/claims/3',
      path: '/claims/:id',
    })

    await user.selectOptions(await screen.findByLabelText(/decision/i), 'approved')
    await user.click(screen.getByRole('button', { name: 'Save decision' }))

    await waitFor(() =>
      expect(claimApi.review).toHaveBeenCalledWith(
        3,
        expect.objectContaining({ status: 'approved', approved_amount: 45000 }),
      ),
    )
  })
})

describe('Payments', () => {
  it('surfaces overdue totals and the pay action', async () => {
    await renderPage(<Payments />, { user: customerUser })
    expect(await screen.findByText('Due in 15 days')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pay' })).toBeInTheDocument()
  })

  it('records a payment', async () => {
    const user = userEvent.setup()
    paymentApi.pay.mockResolvedValue({ payment: { ...fixtures.payment, payment_status: 'paid' } })
    await renderPage(<Payments />, { user: customerUser })

    await user.click(await screen.findByRole('button', { name: 'Pay' }))
    await user.click(screen.getByRole('button', { name: 'Confirm payment' }))

    await waitFor(() =>
      expect(paymentApi.pay).toHaveBeenCalledWith(11, expect.objectContaining({ payment_method: 'upi' })),
    )
  })
})

describe('Documents', () => {
  it('lets staff verify a document', async () => {
    const user = userEvent.setup()
    documentApi.verify.mockResolvedValue({ document: { ...fixtures.document, is_verified: true } })
    await renderPage(<Documents />, { user: adminUser })

    await user.click(await screen.findByRole('button', { name: 'Verify' }))
    await waitFor(() => expect(documentApi.verify).toHaveBeenCalledWith(21, true))
  })

  it('hides the verify action from customers', async () => {
    await renderPage(<Documents />, { user: customerUser })
    expect(await screen.findByText('aadhaar.pdf')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Verify' })).not.toBeInTheDocument()
  })
})

describe('Reports', () => {
  it('renders charts and the monthly table', async () => {
    await renderPage(<Reports />, { user: adminUser })
    expect(await screen.findByText('Reports & analytics')).toBeInTheDocument()
    expect(screen.getByText('Premium collection')).toBeInTheDocument()
    expect(screen.getByText('Monthly business summary')).toBeInTheDocument()
    expect(screen.getByText('Aug 2026')).toBeInTheDocument()
  })

  it('reloads when the period changes', async () => {
    const user = userEvent.setup()
    await renderPage(<Reports />, { user: adminUser })
    await screen.findByText('Reports & analytics')
    await user.selectOptions(screen.getByDisplayValue('Last 6 months'), '12')
    await waitFor(() => expect(reportApi.dashboard).toHaveBeenCalledWith(12))
  })
})

describe('Users', () => {
  it('marks the signed-in admin and blocks self-deactivation', async () => {
    await renderPage(<Users />, { user: adminUser })
    expect(await screen.findByText('(you)')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Deactivate' })).not.toBeInTheDocument()
  })
})
