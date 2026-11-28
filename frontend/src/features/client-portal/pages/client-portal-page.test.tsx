import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { clientPortalApi } from '@/features/client-portal/api/client-portal.api'
import { ClientPortalPage } from '@/features/client-portal/pages/client-portal-page'

const auth = vi.hoisted(() => ({ role: 'admin' as string | undefined }))

vi.mock('@/features/auth/hooks/use-auth', () => ({
  useAuth: () => ({ user: { id: 'user-1', role: auth.role }, isBootstrapping: false }),
}))

vi.mock('@/features/client-portal/api/client-portal.api', () => ({
  clientPortalApi: {
    overview: vi.fn(),
    clients: vi.fn(),
    invite: vi.fn(),
    revoke: vi.fn(),
    publish: vi.fn(),
    createRequest: vi.fn(),
    createUpdate: vi.fn(),
  },
}))

const overview = {
  invited: 1,
  active: 0,
  revoked: 0,
  invitationsSent: 1,
  invitationsAccepted: 0,
  activeSessions: 0,
  pendingActions: 0,
  submissions: 0,
  feedbackSubmitted: 0,
  clientRequests: 0,
  reviews: 0,
  outstandingInformation: 0,
  satisfaction: null,
  retentionImpact: null,
  note: 'Counts are stored portal rows. No engagement rate or satisfaction is calculated.',
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <ClientPortalPage />
    </QueryClientProvider>,
  )
}

describe('client portal management page', () => {
  beforeEach(() => {
    auth.role = 'admin'
    vi.mocked(clientPortalApi.overview).mockResolvedValue(overview)
    vi.mocked(clientPortalApi.clients).mockResolvedValue([])
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('blocks a member', async () => {
    auth.role = 'member'
    renderPage()
    expect(await screen.findByText('Client portal management is limited to managers')).toBeTruthy()
  })

  it('shows stored counts and an empty client list', async () => {
    renderPage()
    expect(await screen.findByText(/No engagement rate or satisfaction/)).toBeTruthy()
    expect(await screen.findByText('No portal clients')).toBeTruthy()
  })
})
