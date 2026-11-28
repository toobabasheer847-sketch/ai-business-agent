import { apiClient } from '@/lib/api'

export type DeliverySummary = {
  total: number
  active: number
  completed: number
  paused: number
  blocked: number
  awaitingKickoff: number
  byStatus: Record<string, number>
  overdueMilestones: number
  completedMilestones: number
  openMilestones: number
  byRisk: Record<string, number>
  pendingOnboarding: number
  awaitingInput: number
  scopeOpen: number
  durationDays: { count: number; average: number | null; method: string }
  revenue: null
  profit: null
  satisfaction: null
  successRate: null
  capacity: null
  predictiveModel: false
  note: string
}

export type DeliveryRow = {
  id: string
  companyId: string
  companyName: string
  proposalId: string
  title: string
  status: string
  ownerId: string | null
  startAt: string | null
  expectedCompletionAt: string | null
  scopeExcerpt: string
  progress: { percent: number | null; completed: number; total: number; method: string }
  risk: string | null
  revenue: null
}

export type DeliveryDetail = {
  delivery: DeliveryRow
  onboarding: Array<{ id: string; title: string; status: string; evidence: string; required: boolean }>
  milestones: Array<{ id: string; title: string; status: string; phase: string; evidence: string | null }>
  tasks: Array<{ id: string; title: string; status: string }>
  risks: Array<{ id: string; severity: string; description: string; evidence: string; suggestedAction: string; status: string }>
  scopeChanges: Array<{ id: string; description: string; status: string; evidence: string }>
  reviews: Array<{ id: string; kind: string; body: string }>
  blockers: string[]
  revenue: null
  satisfaction: null
}

export const deliveryApi = {
  overview: () => apiClient.get<DeliverySummary>('/client-delivery/overview').then((response) => response.data),
  list: (status?: string) => apiClient.get<DeliveryRow[]>('/client-delivery', { params: { status: status || undefined } }).then((response) => response.data),
  detail: (id: string) => apiClient.get<DeliveryDetail>(`/client-delivery/${id}`).then((response) => response.data),
  onboarding: (id: string) => apiClient.post(`/client-delivery/${id}/onboarding`).then((response) => response.data),
  generatePlan: (id: string) => apiClient.post(`/client-delivery/${id}/plan/generate`).then((response) => response.data),
  draft: (id: string, kind: string) => apiClient.post<{ body: string; sent: false }>(`/client-delivery/${id}/communication/draft`, { kind }).then((response) => response.data),
  complete: (id: string, outcome: string) => apiClient.post(`/client-delivery/${id}/complete`, { outcome }).then((response) => response.data),
}
