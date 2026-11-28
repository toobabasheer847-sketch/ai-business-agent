import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { deliveryApi } from '@/features/client-delivery/api/delivery.api'
import { ClientDeliveryPage } from '@/features/client-delivery/pages/client-delivery-page'

const auth = vi.hoisted(() => ({ role: 'admin' as string | undefined }))

vi.mock('@/features/auth/hooks/use-auth', () => ({
  useAuth: () => ({ user: { id: 'user-1', role: auth.role }, isBootstrapping: false }),
}))

vi.mock('@/features/client-delivery/api/delivery.api', () => ({
  deliveryApi: {
    overview: vi.fn(),
    list: vi.fn(),
    detail: vi.fn(),
    onboarding: vi.fn(),
    generatePlan: vi.fn(),
    draft: vi.fn(),
    complete: vi.fn(),
  },
}))

const summary = {
  total: 1,
  active: 1,
  completed: 0,
  paused: 0,
  blocked: 0,
  awaitingKickoff: 1,
  byStatus: { awaiting_kickoff: 1 },
  overdueMilestones: 0,
  completedMilestones: 0,
  openMilestones: 0,
  byRisk: {},
  pendingOnboarding: 1,
  awaitingInput: 0,
  scopeOpen: 0,
  durationDays: { count: 0, average: null, method: 'No completed delivery has both dates.' },
  revenue: null,
  profit: null,
  satisfaction: null,
  successRate: null,
  capacity: null,
  predictiveModel: false as const,
  note: 'Counts are stored delivery rows. Proposal price is not revenue.',
}

const row = {
  id: 'delivery-1',
  companyId: 'company-1',
  companyName: 'Northwind',
  proposalId: 'proposal-1',
  title: 'Website care',
  status: 'awaiting_kickoff',
  ownerId: null,
  startAt: null,
  expectedCompletionAt: null,
  scopeExcerpt: 'Confirm the homepage copy',
  progress: { percent: null, completed: 0, total: 0, method: 'No milestones are stored, so a percentage is not calculated.' },
  risk: null,
  revenue: null,
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <ClientDeliveryPage />
    </QueryClientProvider>,
  )
}

describe('ClientDeliveryPage', () => {
  beforeEach(() => {
    auth.role = 'admin'
    vi.mocked(deliveryApi.overview).mockResolvedValue(summary)
    vi.mocked(deliveryApi.list).mockResolvedValue([row])
    vi.mocked(deliveryApi.detail).mockResolvedValue({
      delivery: row,
      onboarding: [{ id: 'item-1', title: 'Confirm scope of work', status: 'pending', evidence: 'Proposal title: Website care', required: true }],
      milestones: [],
      tasks: [],
      risks: [],
      scopeChanges: [],
      reviews: [],
      blockers: ['1 required onboarding item is pending.'],
      revenue: null,
      satisfaction: null,
    })
    vi.mocked(deliveryApi.draft).mockResolvedValue({
      body: 'Hello,\n\nThis draft was prepared for an internal reviewer and has not been sent.',
      sent: false,
    })
    vi.mocked(deliveryApi.complete).mockRejectedValue(new Error('blocked'))
  })

  afterEach(() => cleanup())

  it('shows stored counts and does not present revenue', async () => {
    renderPage()
    expect(await screen.findByText('Confirm the homepage copy')).toBeTruthy()
    expect(screen.getByText('Counts are stored delivery rows. Proposal price is not revenue.')).toBeTruthy()
    expect(screen.getByText(/not calculated/)).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/\$|satisfaction score/)
  })

  it('shows an empty state when no delivery is stored', async () => {
    vi.mocked(deliveryApi.list).mockResolvedValue([])
    renderPage()
    expect(await screen.findByText('No deliveries are stored')).toBeTruthy()
  })

  it('blocks a member and shows an error when counts fail', async () => {
    auth.role = 'member'
    renderPage()
    expect(await screen.findByText('Client delivery is limited to managers')).toBeTruthy()
    cleanup()
    auth.role = 'admin'
    vi.mocked(deliveryApi.overview).mockRejectedValue(new Error('down'))
    renderPage()
    expect(await screen.findByText('Delivery counts could not be loaded')).toBeTruthy()
  })

  it('shows a loading state while counts are pending', () => {
    vi.mocked(deliveryApi.overview).mockReturnValue(new Promise(() => undefined))
    renderPage()
    expect(document.querySelector('[data-slot="skeleton"]')).toBeTruthy()
  })

  it('opens evidence, drafts an unsent note, and keeps completion blocked', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Website care' }))
    expect(await screen.findByText('Proposal title: Website care')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Draft progress note' }))
    expect(await screen.findByText('This draft has not been sent.')).toBeTruthy()
    await user.type(screen.getByLabelText('Completion outcome'), 'Reviewed')
    await user.click(screen.getByRole('button', { name: 'Record completion' }))
    expect(await screen.findByText('Completion was not recorded. Resolve the listed blockers first.')).toBeTruthy()
  })
})
