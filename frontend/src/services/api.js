import api from './client'

/** Trigger a browser download for a blob endpoint. */
async function download(url, filename) {
  const { data } = await api.get(url, { responseType: 'blob' })
  const href = URL.createObjectURL(data)
  const link = document.createElement('a')
  link.href = href
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(href)
}

export const authApi = {
  login: (body) => api.post('/auth/login', body).then((r) => r.data),
  register: (body) => api.post('/auth/register', body).then((r) => r.data),
  me: () => api.get('/auth/me').then((r) => r.data),
  updateProfile: (body) => api.put('/auth/me', body).then((r) => r.data),
  changePassword: (body) => api.post('/auth/change-password', body).then((r) => r.data),
}

export const customerApi = {
  list: (params) => api.get('/customers', { params }).then((r) => r.data),
  get: (id) => api.get(`/customers/${id}`).then((r) => r.data),
  create: (body) => api.post('/customers', body).then((r) => r.data),
  update: (id, body) => api.put(`/customers/${id}`, body).then((r) => r.data),
  deactivate: (id) => api.delete(`/customers/${id}`).then((r) => r.data),
  history: (id) => api.get(`/customers/${id}/history`).then((r) => r.data),
}

export const policyApi = {
  list: (params) => api.get('/policies', { params }).then((r) => r.data),
  get: (id) => api.get(`/policies/${id}`).then((r) => r.data),
  create: (body) => api.post('/policies', body).then((r) => r.data),
  update: (id, body) => api.put(`/policies/${id}`, body).then((r) => r.data),
  renew: (id, body) => api.post(`/policies/${id}/renew`, body).then((r) => r.data),
  cancel: (id) => api.post(`/policies/${id}/cancel`).then((r) => r.data),
  expiring: (days = 30) =>
    api.get('/policies/expiring', { params: { days } }).then((r) => r.data),
  downloadDocument: (id, number) =>
    download(`/policies/${id}/document`, `${number || 'policy'}.pdf`),
}

export const claimApi = {
  list: (params) => api.get('/claims', { params }).then((r) => r.data),
  get: (id) => api.get(`/claims/${id}`).then((r) => r.data),
  submit: (body) => api.post('/claims', body).then((r) => r.data),
  review: (id, body) => api.post(`/claims/${id}/review`, body).then((r) => r.data),
  assign: (id, body) => api.post(`/claims/${id}/assign`, body).then((r) => r.data),
}

export const paymentApi = {
  list: (params) => api.get('/payments', { params }).then((r) => r.data),
  get: (id) => api.get(`/payments/${id}`).then((r) => r.data),
  create: (body) => api.post('/payments', body).then((r) => r.data),
  pay: (id, body) => api.post(`/payments/${id}/pay`, body).then((r) => r.data),
  remove: (id) => api.delete(`/payments/${id}`).then((r) => r.data),
  due: (days = 15) => api.get('/payments/due', { params: { days } }).then((r) => r.data),
}

export const documentApi = {
  list: (params) => api.get('/documents', { params }).then((r) => r.data),
  upload: (formData) =>
    api
      .post('/documents', formData, { headers: { 'Content-Type': 'multipart/form-data' } })
      .then((r) => r.data),
  verify: (id, isVerified) =>
    api.post(`/documents/${id}/verify`, { is_verified: isVerified }).then((r) => r.data),
  remove: (id) => api.delete(`/documents/${id}`).then((r) => r.data),
  download: (id, filename) => download(`/documents/${id}/download`, filename),
}

export const reportApi = {
  dashboard: (months = 6) =>
    api.get('/reports/dashboard', { params: { months } }).then((r) => r.data),
  summary: () => api.get('/reports/summary').then((r) => r.data),
  monthly: (months = 6) =>
    api.get('/reports/monthly', { params: { months } }).then((r) => r.data),
  mySummary: () => api.get('/reports/my-summary').then((r) => r.data),
  exportPdf: (months = 6) =>
    download(`/reports/export/pdf?months=${months}`, 'business-report.pdf'),
}

export const userApi = {
  list: (params) => api.get('/users', { params }).then((r) => r.data),
  agents: () => api.get('/users/agents').then((r) => r.data),
  create: (body) => api.post('/users', body).then((r) => r.data),
  update: (id, body) => api.put(`/users/${id}`, body).then((r) => r.data),
  deactivate: (id) => api.delete(`/users/${id}`).then((r) => r.data),
}
