import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { Button } from '@/components/ui/button'
import { APP_NAME } from '@/lib/constants/app'

const NAV = [
  { href: '#platform', label: 'Platform' },
  { href: '#assistant', label: 'Assistant' },
  { href: '#operations', label: 'Operations' },
  { href: '#workflows', label: 'Workflows' },
  { href: '#faq', label: 'FAQ' },
]

const MODULES = [
  ['AI assistant', 'Ask questions against records stored in the workspace.'],
  ['Companies, leads, and prospects', 'Keep the people and organizations you already track.'],
  ['Proposals', 'Draft, send, and review proposals, including a public review link.'],
  ['Tasks', 'Assign and follow work without treating a finished task as a closed delivery.'],
  ['Workflows', 'Start from a manual run, a schedule, or a business event.'],
  ['Approvals', 'Hold sensitive actions until a person decides.'],
  ['Exceptions', 'Surface stored operational problems for review.'],
  ['Analytics and planning', 'Read stored counts, strategic notes, and improvement records.'],
  ['Retention and growth', 'Work from stored relationship and opportunity records.'],
  ['Client delivery', 'Track onboarding, milestones, and scope drafts for an accepted proposal.'],
  ['Client portal', 'Publish selected delivery information to an invited client.'],
  ['Communication hub', 'Prepare messages. Sending still needs a configured provider and the existing rules.'],
]

const STEPS = [
  ['Connect your records', 'Create a workspace and add companies, leads, proposals, and tasks.'],
  ['Read what is stored', 'The assistant and monitoring screens use those records. A model runs only when one is configured.'],
  ['Review recommendations', 'Follow-ups, workflow drafts, and delivery notes stay available for the team.'],
  ['Approve sensitive actions', 'Customer-visible sends and scope changes can wait for the approval flow.'],
  ['Carry out the work', 'Approved tasks and workflows proceed, and later screens count what was stored.'],
]

const LIFECYCLE = [
  ['Monitor', 'Exceptions, tasks, and delivery records show what is open.'],
  ['Analyze', 'Analytics and planning read stored rows. They do not invent revenue.'],
  ['Recommend', 'The assistant and workflow drafts suggest a next step from those records.'],
  ['Approve', 'A person can be required before a sensitive action continues.'],
  ['Execute', 'Tasks and allowed workflow actions run inside the tenant.'],
  ['Improve', 'Improvement and outcome notes are stored for the team to review.'],
]

const FAQ = [
  [
    'What is this platform?',
    `${APP_NAME} is a workspace for business operations. It keeps CRM records, proposals, tasks, workflows, delivery, and an assistant together. It does not run every process on its own.`,
  ],
  [
    'How does the assistant work?',
    'You ask about work stored for your tenant. Answers use those records. If no model is configured, routes that need one say so or use a stored-record answer. An answer is not a contractual commitment.',
  ],
  [
    'Can AI automatically execute business tasks?',
    'No. Some workflow actions can create tasks or drafts. Sending email, SMS, or WhatsApp still depends on a configured provider and the approval rules already in the app.',
  ],
  [
    'How do approvals work?',
    'Sensitive actions, including customer-visible messages and delivery scope changes, can be held in the approval center until a person accepts or rejects them.',
  ],
  [
    'Which processes can the workspace manage?',
    'Companies, leads, prospects, proposals, tasks, communication drafts, workflows, exceptions, planning notes, retention records, growth records, client delivery, and the client portal.',
  ],
  [
    'Can I manage clients and proposals?',
    'Yes. Proposals can be prepared and shared with a public link. Client delivery starts from an accepted proposal. The client portal shows only what a manager publishes.',
  ],
  [
    'Can I automate workflows?',
    'Workflows support a manual run, a schedule, and business-event triggers. Workflow analytics count stored executions. They do not prove a business outcome.',
  ],
  [
    'Does it support client collaboration?',
    'An invited client can open the portal, see published delivery information, respond to requests, and submit files. That session is separate from staff login.',
  ],
  [
    'How is business data isolated?',
    'Staff access uses a tenant on the signed-in session, and permissions differ for owner, admin, and member. The client portal is limited to that client’s company and published records.',
  ],
  [
    'Can a team use it together?',
    'Yes. Registration creates the first admin for a new tenant. Additional people can be added inside the workspace, with the existing role permissions.',
  ],
]

function usePageMeta(title: string, description: string) {
  useEffect(() => {
    const previousTitle = document.title
    document.title = title
    const ensure = (selector: string, attributes: Record<string, string>) => {
      let node = document.head.querySelector(selector)
      if (!node) {
        node = document.createElement('meta')
        for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value)
        document.head.appendChild(node)
      }
      const previous = node.getAttribute('content')
      node.setAttribute('content', description)
      return () => {
        if (previous === null) node?.remove()
        else node?.setAttribute('content', previous)
      }
    }
    const restoreDescription = ensure('meta[name="description"]', { name: 'description' })
    const restoreOg = ensure('meta[property="og:description"]', { property: 'og:description' })
    return () => {
      document.title = previousTitle
      restoreDescription()
      restoreOg()
    }
  }, [title, description])
}

export function MarketingPage() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [openQuestion, setOpenQuestion] = useState<string | null>(FAQ[0][0])
  usePageMeta(
    `${APP_NAME} — AI business operations`,
    'A workspace for clients, proposals, workflows, delivery, and an assistant that answers from stored records. Sensitive actions can wait for a person.',
  )

  return (
    <div className="min-h-svh bg-background text-foreground" id="top">
      <header className="sticky top-0 z-20 border-b border-border/80 bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <a href="#top" className="flex items-center gap-2 font-semibold tracking-tight">
            <img src="/favicon.svg" alt="" width={28} height={28} className="size-7" />
            {APP_NAME}
          </a>
          <nav className="ml-6 hidden items-center gap-4 text-sm text-muted-foreground md:flex" aria-label="Page">
            {NAV.map((item) => (
              <a key={item.href} href={item.href} className="hover:text-foreground">
                {item.label}
              </a>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              className="md:hidden"
              aria-expanded={menuOpen}
              aria-controls="mobile-nav"
              onClick={() => setMenuOpen((open) => !open)}
            >
              Menu
            </Button>
            <Button asChild variant="ghost" className="hidden sm:inline-flex">
              <Link to="/login">Sign in</Link>
            </Button>
            <Button asChild>
              <Link to="/register">Get started</Link>
            </Button>
          </div>
        </div>
        {menuOpen ? (
          <nav id="mobile-nav" aria-label="Mobile" className="border-t border-border px-4 py-3 md:hidden">
            <div className="flex flex-col gap-3 text-sm">
              {NAV.map((item) => (
                <a key={item.href} href={item.href} onClick={() => setMenuOpen(false)}>
                  {item.label}
                </a>
              ))}
              <Link to="/login" onClick={() => setMenuOpen(false)}>
                Sign in
              </Link>
            </div>
          </nav>
        ) : null}
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl gap-10 px-4 py-16 md:grid-cols-[1.1fr_0.9fr] md:py-24">
          <div className="space-y-6">
            <p className="text-sm font-medium text-primary">AI business operations platform</p>
            <h1 className="max-w-xl text-4xl font-semibold tracking-tight text-balance md:text-6xl">
              Run the work. Keep the decisions.
            </h1>
            <p className="max-w-xl text-lg text-muted-foreground">
              {APP_NAME} brings clients, proposals, tasks, workflows, delivery, and business records into one workspace.
              The assistant reads what you have stored, and sensitive actions can wait for a person.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link to="/register">Get started</Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <a href="#platform">Explore the platform</a>
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">
              Get started creates a new workspace and an admin user. There is no separate demo form.
            </p>
          </div>
          <figure className="rounded-2xl border border-border bg-card p-4 shadow-sm" aria-label="Illustration of the workspace">
            <figcaption className="mb-4 text-xs text-muted-foreground">
              Illustration of the workspace. These labels are not live records.
            </figcaption>
            <div className="space-y-3">
              {[
                ['Tasks', 'Waiting for review'],
                ['Proposals', 'Follow-up draft'],
                ['Approvals', 'A person still needs to decide'],
                ['Delivery', 'Milestone hidden from the client'],
              ].map(([label, state]) => (
                <div key={label} className="flex items-center justify-between rounded-xl bg-muted/70 px-3 py-3">
                  <span className="text-sm font-medium">{label}</span>
                  <span className="text-xs text-muted-foreground">{state}</span>
                </div>
              ))}
            </div>
          </figure>
        </section>

        <section id="platform" className="scroll-mt-20 border-t border-border bg-muted/30">
          <div className="mx-auto max-w-6xl space-y-8 px-4 py-16">
            <div className="max-w-2xl space-y-3">
              <h2 className="text-3xl font-semibold tracking-tight">One workspace for the work you already track</h2>
              <p className="text-muted-foreground">
                Each area below exists in the signed-in app. Insight screens count stored records. They do not forecast revenue or claim a conversion rate.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {MODULES.map(([title, body]) => (
                <article key={title} className="rounded-xl border border-border bg-card p-4">
                  <h3 className="font-medium">{title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">{body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="assistant" className="mx-auto grid max-w-6xl scroll-mt-20 gap-8 px-4 py-16 md:grid-cols-2">
          <div className="space-y-3">
            <h2 className="text-3xl font-semibold tracking-tight">Ask about the work that is stored</h2>
            <p className="text-muted-foreground">
              The assistant can be asked about attention items, overdue tasks, proposal follow-up, growth records, clients that need attention, delivery blockers, and a next focus. It answers from the records it is allowed to see.
            </p>
            <p className="text-sm text-muted-foreground">
              This page does not call the assistant. A model is used only when the workspace has one configured.
            </p>
          </div>
          <ul className="space-y-2">
            {[
              'What needs attention today?',
              'Which tasks are overdue?',
              'Which proposals need follow-up?',
              'Which stored growth records are open?',
              'Which clients need attention?',
              'What is blocking delivery?',
            ].map((question) => (
              <li key={question} className="rounded-xl border border-border px-4 py-3 text-sm">
                {question}
              </li>
            ))}
          </ul>
        </section>

        <section id="operations" className="scroll-mt-20 border-t border-border">
          <div className="mx-auto max-w-6xl space-y-8 px-4 py-16">
            <h2 className="text-3xl font-semibold tracking-tight">From a stored signal to a reviewed action</h2>
            <ol className="grid gap-3 md:grid-cols-3">
              {LIFECYCLE.map(([title, body], index) => (
                <li key={title} className="rounded-xl border border-border p-4">
                  <p className="text-xs text-muted-foreground">0{index + 1}</p>
                  <h3 className="mt-2 font-medium">{title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">{body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="sales" className="scroll-mt-20 border-t border-border bg-muted/30">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-16 md:grid-cols-2">
            <div className="space-y-3">
              <h2 className="text-3xl font-semibold tracking-tight">Clients, proposals, and follow-up</h2>
              <p className="text-muted-foreground">
                Companies, leads, and prospects stay on their own records. Proposals can be shared with a tokenized public link. Growth and retention screens list stored opportunities and relationship notes. They do not calculate a win rate or customer lifetime value.
              </p>
            </div>
            <div className="grid gap-3">
              {['Company and contact records', 'Proposal drafts and public review', 'Stored growth opportunities', 'Stored retention follow-up'].map((item) => (
                <p key={item} className="rounded-xl border border-border bg-card px-4 py-3 text-sm">{item}</p>
              ))}
            </div>
          </div>
        </section>

        <section id="workflows" className="mx-auto max-w-6xl scroll-mt-20 space-y-6 px-4 py-16">
          <h2 className="text-3xl font-semibold tracking-tight">Workflows with a person in the loop</h2>
          <p className="max-w-2xl text-muted-foreground">
            A workflow can start manually, on a schedule, or from a business event. The path below is an illustration of that control, not a promise that every event sends a message.
          </p>
          <ol className="grid gap-2 text-sm sm:grid-cols-3 lg:grid-cols-6">
            {['Business event', 'Stored analysis', 'Workflow', 'Approval when required', 'Allowed action', 'Monitoring'].map((step) => (
              <li key={step} className="rounded-xl bg-primary/10 px-3 py-4 font-medium">{step}</li>
            ))}
          </ol>
          <p className="text-sm text-muted-foreground">
            Email, SMS, and WhatsApp are not sent from this page. A send still needs a configured provider and the approval rules in the app.
          </p>
        </section>

        <section id="insights" className="scroll-mt-20 border-t border-border bg-muted/30">
          <div className="mx-auto max-w-6xl space-y-6 px-4 py-16">
            <h2 className="text-3xl font-semibold tracking-tight">Insights from stored records</h2>
            <p className="max-w-2xl text-muted-foreground">
              Analytics, business intelligence, strategic notes, exceptions, continuous improvement, delivery, retention, and growth each read rows the workspace has saved. Sample figures are not shown here, because a sample number would look like a customer result.
            </p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {['Analytics', 'Exceptions', 'Strategic planning', 'Continuous improvement'].map((item) => (
                <article key={item} className="rounded-xl border border-border bg-card p-4">
                  <h3 className="font-medium">{item}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">Open this area after you sign in. Counts come from your tenant.</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="delivery" className="mx-auto grid max-w-6xl scroll-mt-20 gap-8 px-4 py-16 md:grid-cols-2">
          <article className="space-y-3">
            <h2 className="text-3xl font-semibold tracking-tight">Delivery stays inside the team</h2>
            <p className="text-muted-foreground">
              Client delivery covers onboarding, milestones, tasks, progress, client requests, and scope drafts. A scope change does not edit the accepted proposal until the existing approval path says so.
            </p>
          </article>
          <article className="space-y-3 rounded-2xl border border-border p-5">
            <h2 className="text-2xl font-semibold tracking-tight">The client sees a separate portal</h2>
            <p className="text-muted-foreground">
              Invited clients open `/portal`, not the staff workspace. They see published milestones, requests, and files. Internal notes, risks, and other clients stay out of that view.
            </p>
          </article>
        </section>

        <section id="how" className="scroll-mt-20 border-t border-border">
          <div className="mx-auto max-w-6xl space-y-6 px-4 py-16">
            <h2 className="text-3xl font-semibold tracking-tight">How a workspace is used</h2>
            <ol className="space-y-3">
              {STEPS.map(([title, body], index) => (
                <li key={title} className="grid gap-2 rounded-xl border border-border p-4 sm:grid-cols-[auto_1fr]">
                  <span className="text-sm font-medium text-primary">{index + 1}</span>
                  <div>
                    <h3 className="font-medium">{title}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">{body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="trust" className="scroll-mt-20 border-t border-border bg-muted/30">
          <div className="mx-auto max-w-6xl space-y-4 px-4 py-16">
            <h2 className="text-3xl font-semibold tracking-tight">AI assistance with business control</h2>
            <p className="max-w-2xl text-muted-foreground">
              Staff sign-in uses the existing roles. Records are tenant-scoped. The approval center can hold a sensitive action. AI monitoring can list provider runs when a model is used. This site does not claim a security certification.
            </p>
          </div>
        </section>

        <section id="faq" className="mx-auto max-w-6xl scroll-mt-20 space-y-6 px-4 py-16">
          <h2 className="text-3xl font-semibold tracking-tight">Questions</h2>
          <div className="space-y-2">
            {FAQ.map(([question, answer]) => {
              const open = openQuestion === question
              return (
                <div key={question} className="rounded-xl border border-border">
                  <button
                    type="button"
                    className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-medium"
                    aria-expanded={open}
                    onClick={() => setOpenQuestion(open ? null : question)}
                  >
                    {question}
                  </button>
                  {open ? <p className="px-4 pb-4 text-sm text-muted-foreground">{answer}</p> : null}
                </div>
              )
            })}
          </div>
        </section>

        <section className="border-t border-border">
          <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-16 md:flex-row md:items-end md:justify-between">
            <div className="max-w-xl space-y-3">
              <h2 className="text-3xl font-semibold tracking-tight">Bring the records into one workspace</h2>
              <p className="text-muted-foreground">
                Create a tenant to start, or sign in if you already have one. A contact form is not part of this site.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button asChild>
                <Link to="/register">Get started</Link>
              </Button>
              <Button asChild variant="outline">
                <Link to="/login">Sign in</Link>
              </Button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 text-sm md:grid-cols-4">
          <div className="space-y-2">
            <p className="font-medium">{APP_NAME}</p>
            <p className="text-muted-foreground">A workspace for business operations, with human approval where the app already requires it.</p>
          </div>
          <div className="space-y-2">
            <p className="font-medium">Product</p>
            <a className="block text-muted-foreground" href="#platform">Platform</a>
            <a className="block text-muted-foreground" href="#assistant">Assistant</a>
            <a className="block text-muted-foreground" href="#sales">CRM and proposals</a>
            <a className="block text-muted-foreground" href="#workflows">Workflows</a>
            <a className="block text-muted-foreground" href="#insights">Insights</a>
            <a className="block text-muted-foreground" href="#delivery">Client delivery</a>
          </div>
          <div className="space-y-2">
            <p className="font-medium">Access</p>
            <Link className="block text-muted-foreground" to="/register">Create a workspace</Link>
            <Link className="block text-muted-foreground" to="/login">Sign in</Link>
            <a className="block text-muted-foreground" href="#faq">FAQ</a>
          </div>
          <div className="space-y-2">
            <p className="font-medium">Legal</p>
            <p className="text-muted-foreground">A privacy policy and terms of service are not published on this site.</p>
          </div>
        </div>
      </footer>
    </div>
  )
}
