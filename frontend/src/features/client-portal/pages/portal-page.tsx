import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'

import { EmptyState } from '@/components/common/empty-state'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import {
  clearPortalSession,
  portalApi,
  portalSession,
  storePortalSession,
} from '@/features/client-portal/api/portal.api'

export function PortalPage() {
  const [token, setToken] = useState('')
  const [signedIn, setSignedIn] = useState(() => Boolean(portalSession()))
  const [response, setResponse] = useState('')
  const [requestTitle, setRequestTitle] = useState('')
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState('')
  const dashboard = useQuery({
    queryKey: ['portal', 'dashboard'],
    queryFn: portalApi.dashboard,
    enabled: signedIn,
    retry: false,
  })
  const accept = useMutation({
    mutationFn: () => portalApi.accept(token.trim()),
    onSuccess: (result) => {
      storePortalSession(result.sessionToken)
      setToken('')
      setSignedIn(true)
    },
  })
  const respond = useMutation({
    mutationFn: (id: string) => portalApi.respond(id, response),
    onSuccess: () => {
      setResponse('')
      void dashboard.refetch()
    },
  })
  const createRequest = useMutation({
    mutationFn: () =>
      portalApi.createRequest({
        title: requestTitle,
        description: requestTitle,
        requestType: 'clarification',
      }),
    onSuccess: () => {
      setRequestTitle('')
      void dashboard.refetch()
    },
  })
  const ask = useMutation({
    mutationFn: () => portalApi.ask(question),
    onSuccess: (result) => setAnswer(`${result.answer} ${result.disclaimer}`),
  })

  if (!signedIn) {
    return (
      <main className="mx-auto min-h-screen max-w-lg bg-background p-6 text-foreground">
        <Card>
          <CardHeader>
            <CardTitle>Client portal</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Use the invitation from your project team. This page does not open the internal workspace.
            </p>
            <Input
              aria-label="Invitation token"
              value={token}
              onChange={(event) => setToken(event.target.value)}
            />
            <Button type="button" disabled={token.trim().length < 20 || accept.isPending} onClick={() => accept.mutate()}>
              Continue
            </Button>
            {accept.isError ? <p className="text-sm">This link is not valid.</p> : null}
          </CardContent>
        </Card>
      </main>
    )
  }

  return (
    <main className="mx-auto min-h-screen max-w-5xl space-y-6 bg-background p-6 text-foreground" data-testid="portal-page">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Your deliveries</h1>
          <p className="text-sm text-muted-foreground">
            Only information published for you is shown. A response here is not a change to a proposal.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            void portalApi.logout().finally(() => {
              clearPortalSession()
              setSignedIn(false)
            })
          }}
        >
          Sign out
        </Button>
      </div>
      {dashboard.isLoading ? <Skeleton className="h-24 w-full" data-slot="skeleton" /> : null}
      {dashboard.isError ? <EmptyState title="Portal records could not be loaded" description="Sign in again with a current invitation." /> : null}
      {dashboard.data && dashboard.data.deliveries.length === 0 ? (
        <EmptyState title="No published delivery" description="Nothing has been published for this access yet." />
      ) : null}
      {dashboard.data?.deliveries.map((delivery) => (
        <Card key={delivery.id}>
          <CardHeader>
            <CardTitle>{delivery.title}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>Status: {delivery.status.replaceAll('_', ' ')}</p>
            <p>
              Progress: {delivery.progress.percent === null ? 'not calculated' : `${delivery.progress.percent}%`}
            </p>
            <p>{delivery.progress.method}</p>
            {delivery.milestones.map((milestone) => (
              <p key={milestone.id}>
                {milestone.title}: {milestone.status.replaceAll('_', ' ')}
              </p>
            ))}
          </CardContent>
        </Card>
      ))}
      <Card>
        <CardHeader><CardTitle>Actions</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {dashboard.data && dashboard.data.actions.length === 0 ? <p className="text-sm">No action is waiting on you.</p> : null}
          {dashboard.data?.actions.map((action) => (
            <p key={action.id} className="text-sm">{action.title}</p>
          ))}
          <Input aria-label="Response" value={response} onChange={(event) => setResponse(event.target.value)} />
          <Button
            type="button"
            disabled={!dashboard.data?.actions[0] || response.trim().length < 2}
            onClick={() => respond.mutate(dashboard.data!.actions[0].id)}
          >
            Submit response
          </Button>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Request</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <Input aria-label="Request title" value={requestTitle} onChange={(event) => setRequestTitle(event.target.value)} />
          <Button type="button" disabled={requestTitle.trim().length < 2} onClick={() => createRequest.mutate()}>
            Submit request
          </Button>
          <p className="text-sm text-muted-foreground">A request does not change an accepted proposal.</p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Updates</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {dashboard.data && dashboard.data.updates.length === 0 ? <p className="text-sm">No client-visible update is stored.</p> : null}
          {dashboard.data?.updates.map((update) => (
            <p key={update.id} className="text-sm">{update.title}</p>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Assistant</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <Input aria-label="Question" value={question} onChange={(event) => setQuestion(event.target.value)} />
          <Button type="button" disabled={question.trim().length < 2} onClick={() => ask.mutate()}>
            Ask
          </Button>
          {answer ? <p className="text-sm">{answer}</p> : null}
        </CardContent>
      </Card>
    </main>
  )
}
