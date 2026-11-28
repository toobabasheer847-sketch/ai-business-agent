import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AppRouter } from '@/app/router'

vi.mock('@/features/auth/hooks/use-auth', () => ({
  useAuth: () => ({ isAuthenticated: false, isBootstrapping: false, user: null }),
}))

vi.mock('@/features/auth/hooks/use-auth-mutations', () => ({
  useLoginMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useRegisterMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))

function renderAt(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <AppRouter />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('public routes', () => {
  afterEach(() => cleanup())

  it('keeps the homepage public', () => {
    renderAt('/')
    expect(screen.getByRole('heading', { level: 1, name: /Keep the decisions/ })).toBeTruthy()
  })

  it('keeps login, registration, and the client portal available', () => {
    renderAt('/login')
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy()
    expect(screen.getByText('Sign in to your tenant workspace')).toBeTruthy()
    cleanup()
    renderAt('/register')
    expect(screen.getByRole('button', { name: 'Create account' })).toBeTruthy()
    expect(screen.getByLabelText('Organization')).toBeTruthy()
    cleanup()
    renderAt('/portal')
    expect(screen.getByLabelText('Invitation token')).toBeTruthy()
  })

  it('still sends an unsigned visitor from the dashboard to sign in', () => {
    renderAt('/dashboard')
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy()
    expect(screen.queryByRole('heading', { level: 1, name: /Keep the decisions/ })).toBeNull()
  })
})