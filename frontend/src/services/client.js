import axios from 'axios'

const TOKEN_KEY = 'ims.access_token'
const REFRESH_KEY = 'ims.refresh_token'

export const tokenStore = {
  get access() {
    return localStorage.getItem(TOKEN_KEY)
  },
  get refresh() {
    return localStorage.getItem(REFRESH_KEY)
  },
  save(access, refresh) {
    if (access) localStorage.setItem(TOKEN_KEY, access)
    if (refresh) localStorage.setItem(REFRESH_KEY, refresh)
  },
  clear() {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(REFRESH_KEY)
  },
}

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.request.use((config) => {
  const token = tokenStore.access
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// On a 401 caused by expiry, swap in a fresh access token and retry once.
let refreshing = null

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const { config, response } = error
    const canRetry =
      response?.status === 401 &&
      !config?._retried &&
      tokenStore.refresh &&
      !config?.url?.includes('/auth/refresh') &&
      !config?.url?.includes('/auth/login')

    if (canRetry) {
      config._retried = true
      try {
        refreshing =
          refreshing ||
          axios.post(
            `${api.defaults.baseURL}/auth/refresh`,
            {},
            { headers: { Authorization: `Bearer ${tokenStore.refresh}` } },
          )
        const { data } = await refreshing
        refreshing = null
        tokenStore.save(data.access_token, null)
        config.headers.Authorization = `Bearer ${data.access_token}`
        return api(config)
      } catch {
        refreshing = null
        tokenStore.clear()
        if (!window.location.pathname.startsWith('/login')) {
          window.location.href = '/login'
        }
      }
    }
    return Promise.reject(error)
  },
)

/** Pull a readable message out of any API error shape. */
export function errorMessage(error, fallback = 'Something went wrong') {
  const data = error?.response?.data
  if (!data) return error?.message || fallback
  if (data.fields) {
    const first = Object.entries(data.fields)[0]
    if (first) {
      const [field, messages] = first
      return `${field}: ${Array.isArray(messages) ? messages[0] : messages}`
    }
  }
  return data.error || data.msg || fallback
}

/** Field-level errors from a 422, keyed by field name. */
export function fieldErrors(error) {
  const fields = error?.response?.data?.fields || {}
  return Object.fromEntries(
    Object.entries(fields).map(([key, value]) => [
      key,
      Array.isArray(value) ? value[0] : String(value),
    ]),
  )
}

export default api
