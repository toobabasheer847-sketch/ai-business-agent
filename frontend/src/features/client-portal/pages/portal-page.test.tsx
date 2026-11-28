import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { portalApi, portalSession } from '@/features/client-portal/api/portal.api'
import { PortalPage } from '@/features/client-portal/pages/portal-page'

vi.mock('@/features/client-portal/api/portal.api', () => ({
  portalApi: {
    dashboard: vi.fn(),
    accept: vi.fn(),
    logout: vi.fn(),
    respond: vi.fn(),
    createRequest: vi.fn(),
    ask: vi.fn(),
  },
  portalSession: vi.fn(),
  storePortalSession: vi.fn(),
  clearPortalSession: vi.fn(),
}))

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <PortalPage />
    </QueryClientProvider>,
  )
}

describe('portal page', () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('asks for an invitation before showing records', () => {
    vi.mocked(portalSession).mockReturnValue(null)
    renderPage()
    expect(screen.getByLabelText('Invitation token')).toBeTruthy()
  })

  it('shows a published delivery and an empty action list', async () => {
    vi.mocked(portalSession).mockReturnValue('session')
    vi.mocked(portalApi.dashboard).mockResolvedValue({
      email: 'a@example.com',
      deliveries: [
        {
          id: 'delivery-1',
          title: 'Website',
          status: 'active_delivery',
          progress: { percent: null, completed: 0, total: 0, method: 'No client-visible milestones are stored.' },
          milestones: [],
        },
      ],
      actions: [],
      updates: [],
      pendingReviews: [],
      outstandingRequests: [],
    })
    renderPage()
    expect(await screen.findByText('Website')).toBeTruthy()
    expect(screen.getByText('No action is waiting on you.')).toBeTruthy()
    expect(screen.getByText(/not calculated/)).toBeTruthy()
  })

  it('submits a request without treating it as a proposal change', async () => {
    vi.mocked(portalSession).mockReturnValue('session')
    vi.mocked(portalApi.dashboard).mockResolvedValue({
      email: 'a@example.com',
      deliveries: [],
      actions: [],
      updates: [],
      pendingReviews: [],
      outstandingRequests: [],
    })
    vi.mocked(portalApi.createRequest).mockResolvedValue({})
    const user = userEvent.setup()
    renderPage()
    await user.type(await screen.findByLabelText('Request title'), 'Need a call')
    await user.click(screen.getByRole('button', { name: 'Submit request' }))
    expect(portalApi.createRequest).toHaveBeenCalledWith({
      title: 'Need a call',
      description: 'Need a call',
      requestType: 'clarification',
    })
  })
})
