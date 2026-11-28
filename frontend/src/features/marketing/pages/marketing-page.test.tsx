import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'

import { MarketingPage } from '@/features/marketing/pages/marketing-page'

function renderPage() {
  return render(
    <MemoryRouter>
      <MarketingPage />
    </MemoryRouter>,
  )
}

describe('marketing page', () => {
  afterEach(() => {
    cleanup()
    document.title = 'AI Business Agent'
  })

  it('renders the public landing page and its calls to action', () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1, name: /Keep the decisions/ })).toBeTruthy()
    expect(screen.getAllByRole('link', { name: 'Get started' }).length).toBeGreaterThan(0)
    expect(screen.getAllByRole('link', { name: 'Get started' })[0].getAttribute('href')).toBe('/register')
    expect(screen.getByRole('link', { name: 'Explore the platform' }).getAttribute('href')).toBe('#platform')
    expect(screen.getAllByRole('link', { name: 'Sign in' })[0].getAttribute('href')).toBe('/login')
    expect(screen.getByText(/not live records/)).toBeTruthy()
    expect(screen.getByText(/not published on this site/)).toBeTruthy()
    expect(document.title).toMatch(/AI business operations/)
  })

  it('opens the mobile menu and a second question', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByRole('button', { name: 'Menu' }))
    expect(screen.getByRole('navigation', { name: 'Mobile' })).toBeTruthy()
    const question = screen.getByRole('button', { name: 'Can AI automatically execute business tasks?' })
    expect(question.getAttribute('aria-expanded')).toBe('false')
    await user.click(question)
    expect(question.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByText(/Sending email, SMS, or WhatsApp/)).toBeTruthy()
  })

  it('keeps the same heading when the dark theme class is present', () => {
    render(
      <div className="dark">
        <MemoryRouter>
          <MarketingPage />
        </MemoryRouter>
      </div>,
    )
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy()
  })
})
