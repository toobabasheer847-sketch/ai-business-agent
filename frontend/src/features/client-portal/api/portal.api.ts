import { API_URL } from '@/lib/constants/app'

const SESSION_KEY = 'portal-session'

export type PortalDelivery = {
  id: string
  title: string
  status: string
  progress: { percent: number | null; completed: number; total: number; method: string }
  milestones: Array<{ id: string; title: string; status: string; dueAt: string | null; evidence: string | null }>
}

export type PortalDashboard = {
  email: string
  deliveries: PortalDelivery[]
  actions: Array<{ id: string; title: string; status: string }>
  updates: Array<{ id: string; title: string; body: string }>
  pendingReviews: Array<{ id: string; title: string; status: string }>
  outstandingRequests: Array<{ id: string; title: string; status: string }>
}

export function portalSession() {
  try {
    return sessionStorage.getItem(SESSION_KEY)
  } catch {
    return null
  }
}

export function storePortalSession(token: string) {
  sessionStorage.setItem(SESSION_KEY, token)
}

export function clearPortalSession() {
  sessionStorage.removeItem(SESSION_KEY)
}

async function portalFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const token = portalSession()
  const headers = new Headers(init?.headers)
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (init?.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  const response = await fetch(`${API_URL}/portal${path}`, { ...init, headers })
  if (!response.ok) {
    throw new Error('The portal request could not be completed.')
  }
  return response.json() as Promise<T>
}

export const portalApi = {
  accept(token: string) {
    return portalFetch<{ sessionToken: string; emailed: false }>('/accept', {
      method: 'POST',
      body: JSON.stringify({ token }),
    })
  },
  dashboard() {
    return portalFetch<PortalDashboard>('/dashboard')
  },
  respond(id: string, response: string) {
    return portalFetch(`/actions/${id}/respond`, {
      method: 'POST',
      body: JSON.stringify({ response }),
    })
  },
  createRequest(input: { title: string; description: string; requestType: string }) {
    return portalFetch('/requests', { method: 'POST', body: JSON.stringify(input) })
  },
  feedback(id: string, feedback: string) {
    return portalFetch(`/reviews/${id}/feedback`, {
      method: 'POST',
      body: JSON.stringify({ feedback }),
    })
  },
  ask(question: string) {
    return portalFetch<{ answer: string; disclaimer: string; modelCalled: false }>('/assistant', {
      method: 'POST',
      body: JSON.stringify({ question }),
    })
  },
  logout() {
    return portalFetch('/logout', { method: 'POST' })
  },
}
