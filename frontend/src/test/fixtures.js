/** Shared fake API payloads, shaped exactly like the Flask responses. */

export const adminUser = {
  id: 1,
  name: 'Admin User',
  email: 'admin@insurance.com',
  role: 'admin',
  is_active: true,
  created_at: '2026-01-05T10:00:00',
  customer_id: null,
}

export const customerUser = {
  id: 4,
  name: 'Amit Kumar',
  email: 'amit.kumar@example.com',
  role: 'customer',
  is_active: true,
  created_at: '2026-02-10T10:00:00',
  customer_id: 1,
}

export const page = (items, overrides = {}) => ({
  items,
  meta: {
    page: 1,
    per_page: 10,
    total: items.length,
    pages: 1,
    has_next: false,
    has_prev: false,
    ...overrides,
  },
})

export const customer = {
  id: 1,
  name: 'Amit Kumar',
  email: 'amit.kumar@example.com',
  phone: '9876543210',
  city: 'Indore',
  dob: '1994-04-11',
  address: '12 Lake Road',
  is_active: true,
  created_at: '2026-02-10T10:00:00',
  policy_count: 2,
  active_policy_count: 1,
  document_count: 3,
  user_id: 4,
}

export const policy = {
  id: 7,
  policy_number: 'POL-2026-A1B2C3',
  policy_type: 'health',
  premium_amount: 24000,
  sum_assured: 800000,
  start_date: '2026-01-01',
  end_date: '2026-12-31',
  status: 'active',
  customer_id: 1,
  customer_name: 'Amit Kumar',
  days_to_expiry: 141,
  claim_count: 1,
  paid_amount: 8000,
  pending_amount: 16000,
  notes: null,
  created_at: '2026-01-01T09:00:00',
}

export const claim = {
  id: 3,
  claim_number: 'CLM-2026-X9Y8Z7',
  claim_amount: 45000,
  approved_amount: null,
  reason: 'Hospitalisation for a planned surgical procedure.',
  status: 'submitted',
  submission_date: '2026-07-02T08:30:00',
  policy_id: 7,
  policy_number: 'POL-2026-A1B2C3',
  policy_type: 'health',
  customer_id: 1,
  customer_name: 'Amit Kumar',
  reviewed_by_name: null,
  assigned_to_name: null,
  assigned_to_id: null,
  review_notes: null,
  reviewed_at: null,
  document_count: 1,
}

export const payment = {
  id: 11,
  amount: 2000,
  due_date: '2026-09-01',
  payment_date: null,
  payment_status: 'pending',
  payment_method: null,
  reference_number: null,
  policy_id: 7,
  policy_number: 'POL-2026-A1B2C3',
  customer_id: 1,
  customer_name: 'Amit Kumar',
  is_overdue: false,
  created_at: '2026-01-01T09:00:00',
}

export const document = {
  id: 21,
  file_name: 'aadhaar.pdf',
  doc_type: 'identity',
  mime_type: 'application/pdf',
  file_size: 152000,
  is_verified: false,
  uploaded_at: '2026-06-01T11:00:00',
  customer_id: 1,
  claim_id: null,
  customer_name: 'Amit Kumar',
  uploaded_by_name: 'Amit Kumar',
  download_url: '/api/documents/21/download',
}

const months = ['Mar 2026', 'Apr 2026', 'May 2026', 'Jun 2026', 'Jul 2026', 'Aug 2026']

export const dashboardData = {
  summary: {
    customers: { total: 8, active: 8 },
    policies: { total: 18, active: 12, expired: 5, cancelled: 1, expiring_soon: 2 },
    claims: {
      total: 9,
      submitted: 2,
      under_review: 1,
      approved: 4,
      rejected: 2,
      approved_payout: 320000,
    },
    premiums: {
      collected: 480000,
      outstanding: 120000,
      overdue_amount: 30000,
      overdue_count: 4,
    },
  },
  policies: {
    by_type: [
      { label: 'health', count: 5, premium_value: 120000 },
      { label: 'life', count: 4, premium_value: 180000 },
      { label: 'motor', count: 3, premium_value: 40000 },
    ],
    by_status: [
      { label: 'active', count: 12 },
      { label: 'expired', count: 5 },
      { label: 'cancelled', count: 1 },
    ],
  },
  claims: {
    by_status: [
      { label: 'submitted', count: 2 },
      { label: 'under_review', count: 1 },
      { label: 'approved', count: 4 },
      { label: 'rejected', count: 2 },
    ],
    totals: { total: 9, open: 3, approved: 4, rejected: 2, approval_rate: 66.7 },
    trend: months.map((label, index) => ({ label, filed: index, settled: index - 1 })),
  },
  premiums: {
    series: months.map((label, index) => ({
      label,
      collected: 40000 + index * 5000,
      due: 60000,
    })),
    by_method: [
      { label: 'upi', count: 20, amount: 200000 },
      { label: 'card', count: 10, amount: 150000 },
    ],
  },
  customers: {
    series: months.map((label, index) => ({
      label,
      new_customers: index,
      total_customers: 3 + index,
    })),
  },
}

export const mySummary = {
  policies: { total: 2, active: 1, expiring_soon: 1 },
  claims: { total: 3, open: 1, approved: 1, rejected: 1 },
  premiums: { paid: 18000, outstanding: 6000, overdue_count: 1 },
  documents: { total: 3 },
  by_type: [{ label: 'health', count: 2 }],
}

export const duePayments = {
  window_days: 15,
  overdue_count: 1,
  overdue_amount: 2000,
  upcoming_count: 1,
  items: [payment],
}
