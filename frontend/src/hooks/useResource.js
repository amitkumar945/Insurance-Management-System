import { useCallback, useEffect, useRef, useState } from 'react'
import { errorMessage } from '../services/client'

/**
 * Fetch a paginated list endpoint with filters that live in component state.
 *
 *   const list = usePaginatedList(customerApi.list, { search: '' })
 *   list.items, list.meta, list.filters, list.setFilter, list.reload
 */
export function usePaginatedList(fetcher, initialFilters = {}, options = {}) {
  const { perPage = 10, debounceKeys = ['search'], enabled = true } = options

  const [items, setItems] = useState([])
  const [meta, setMeta] = useState(null)
  const [filters, setFilters] = useState({ ...initialFilters, page: 1, per_page: perPage })
  const [loading, setLoading] = useState(enabled)
  const [error, setError] = useState(null)
  const requestId = useRef(0)

  const load = useCallback(async () => {
    if (!enabled) return
    const id = ++requestId.current
    setLoading(true)
    setError(null)
    try {
      const params = Object.fromEntries(
        Object.entries(filters).filter(([, value]) => value !== '' && value != null),
      )
      const data = await fetcher(params)
      if (id !== requestId.current) return // a newer request already won
      setItems(data.items || [])
      setMeta(data.meta || null)
    } catch (err) {
      if (id !== requestId.current) return
      setError(errorMessage(err, 'Could not load this list'))
      setItems([])
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }, [fetcher, filters, enabled])

  // Debounce text filters so typing does not fire a request per keystroke.
  const debounced = debounceKeys.some((key) => filters[key])
  useEffect(() => {
    if (!debounced) {
      load()
      return undefined
    }
    const timer = setTimeout(load, 350)
    return () => clearTimeout(timer)
  }, [load, debounced])

  const setFilter = useCallback((key, value) => {
    // Any filter change resets to the first page; paging keeps the filters.
    setFilters((current) => ({
      ...current,
      [key]: value,
      page: key === 'page' ? value : 1,
    }))
  }, [])

  const setPage = useCallback((page) => setFilter('page', page), [setFilter])

  const resetFilters = useCallback(
    () => setFilters({ ...initialFilters, page: 1, per_page: perPage }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [perPage],
  )

  return {
    items,
    meta,
    filters,
    loading,
    error,
    setFilter,
    setPage,
    resetFilters,
    reload: load,
  }
}

/** Fetch a single resource once (and on demand). */
export function useResource(fetcher, deps = [], { enabled = true } = {}) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(enabled)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    if (!enabled) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      setData(await fetcher())
    } catch (err) {
      setError(errorMessage(err, 'Could not load this record'))
    } finally {
      setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, enabled])

  useEffect(() => {
    load()
  }, [load])

  return { data, loading, error, reload: load, setData }
}

/** Toast-style feedback shared by the pages. */
export function useToast() {
  const [toast, setToast] = useState(null)

  const show = useCallback((tone, message) => {
    setToast({ tone, message, id: Date.now() })
  }, [])

  useEffect(() => {
    if (!toast) return undefined
    const timer = setTimeout(() => setToast(null), 4000)
    return () => clearTimeout(timer)
  }, [toast])

  return {
    toast,
    success: (message) => show('success', message),
    error: (message) => show('error', message),
    info: (message) => show('info', message),
    dismiss: () => setToast(null),
  }
}
