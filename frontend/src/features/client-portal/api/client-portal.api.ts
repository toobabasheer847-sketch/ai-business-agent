import { apiClient } from '@/lib/api'

export type PortalOverview = {
  invited: number
  active: number
  revoked: number
  invitationsSent: number
  invitationsAccepted: number
  activeSessions: number
  pendingActions: number
  submissions: number
  feedbackSubmitted: number
  clientRequests: number
  reviews: number
  outstandingInformation: number
  satisfaction: null
  retentionImpact: null
  note: string
}

export type PortalClient = {
  id: string
  companyName: string
  email: string
  status: string
}

export const clientPortalApi = {
  async overview() {
    const { data } = await apiClient.get<PortalOverview>('/client-portal/overview')
    return data
  },
  async clients() {
    const { data } = await apiClient.get<PortalClient[]>('/client-portal/clients')
    return data
  },
  async invite(input: { companyId: string; email: string }) {
    const { data } = await apiClient.post<{
      token: string
      emailed: false
      reason: string
    }>('/client-portal/invitations', input)
    return data
  },
  async revoke(id: string) {
    const { data } = await apiClient.post(`/client-portal/access/${id}/revoke`)
    return data
  },
  async publish(deliveryId: string) {
    const { data } = await apiClient.post(`/client-portal/deliveries/${deliveryId}/publish`)
    return data
  },
  async createRequest(input: { clientId: string; title: string; description: string; requestType: string }) {
    const { data } = await apiClient.post('/client-portal/requests', input)
    return data
  },
  async createUpdate(input: { clientId: string; title: string; body: string }) {
    const { data } = await apiClient.post('/client-portal/updates', input)
    return data
  },
}
