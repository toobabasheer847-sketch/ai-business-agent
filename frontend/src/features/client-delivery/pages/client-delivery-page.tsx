import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { EmptyState } from '@/components/common/empty-state'
import { PageHeader } from '@/components/layout/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { usePermissions } from '@/features/authorization/use-permissions'
import { deliveryApi, type DeliveryRow } from '@/features/client-delivery/api/delivery.api'

const FILTERS = [
  { id: '', label: 'All' },
  { id: 'awaiting_kickoff', label: 'Awaiting kickoff' },
  { id: 'onboarding', label: 'Onboarding' },
  { id: 'active_delivery', label: 'Active' },
  { id: 'blocked', label: 'Blocked' },
  { id: 'awaiting_client_feedback', label: 'Awaiting feedback' },
  { id: 'ready_for_completion', label: 'Ready' },
  { id: 'completed', label: 'Completed' },
] as const

function label(value: string) {
  return value.replaceAll('_', ' ')
}

export function ClientDeliveryPage() {
  const { canAccess } = usePermissions()
  const allowed = canAccess(['analytics.view'])
  const queryClient = useQueryClient()
  const [status, setStatus] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [outcome, setOutcome] = useState('')
  const [draft, setDraft] = useState('')
  const overview = useQuery({ queryKey: ['client-delivery', 'overview'], queryFn: deliveryApi.overview, enabled: allowed })
  const list = useQuery({ queryKey: ['client-delivery', 'list', status], queryFn: () => deliveryApi.list(status), enabled: allowed })
  const detail = useQuery({ queryKey: ['client-delivery', selectedId], queryFn: () => deliveryApi.detail(selectedId!), enabled: allowed && Boolean(selectedId) })
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['client-delivery'] })
  }
  const onboarding = useMutation({ mutationFn: () => deliveryApi.onboarding(selectedId!), onSuccess: refresh })
  const plan = useMutation({ mutationFn: () => deliveryApi.generatePlan(selectedId!), onSuccess: refresh })
  const message = useMutation({
    mutationFn: () => deliveryApi.draft(selectedId!, 'progress'),
    onSuccess: (result) => setDraft(result.body),
  })
  const complete = useMutation({
    mutationFn: () => deliveryApi.complete(selectedId!, outcome),
    onSuccess: () => {
      setOutcome('')
      refresh()
    },
  })

  if (!allowed) {
    return <EmptyState title="Client delivery is limited to managers" description="Your role cannot view tenant-wide delivery records." />
  }

  const counts = overview.data
  return (
    <div className="space-y-6" data-testid="client-delivery-page">
      <PageHeader
        title="Client delivery"
        description="Onboarding and delivery records for accepted proposals. Proposal price is not revenue, and a completed task does not close a delivery."
      />
      {overview.isLoading ? <Skeleton className="h-24 w-full" data-slot="skeleton" /> : null}
      {overview.isError ? <EmptyState title="Delivery counts could not be loaded" description="Refresh the page and try again." /> : null}
      {counts ? (
        <div className="grid gap-4 md:grid-cols-4">
          <Card><CardHeader><CardTitle>Active</CardTitle></CardHeader><CardContent>{counts.active}</CardContent></Card>
          <Card><CardHeader><CardTitle>Blocked</CardTitle></CardHeader><CardContent>{counts.blocked}</CardContent></Card>
          <Card><CardHeader><CardTitle>Overdue milestones</CardTitle></CardHeader><CardContent>{counts.overdueMilestones}</CardContent></Card>
          <Card><CardHeader><CardTitle>Awaiting client input</CardTitle></CardHeader><CardContent>{counts.awaitingInput}</CardContent></Card>
        </div>
      ) : null}
      {counts ? <p className="text-sm text-muted-foreground">{counts.note}</p> : null}
      {counts ? <p className="text-sm text-muted-foreground">Duration uses only deliveries with both a start and a completion time. Average: {counts.durationDays.average ?? 'insufficient data'}.</p> : null}
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((filter) => (
          <Button key={filter.id || 'all'} variant={status === filter.id ? 'default' : 'outline'} onClick={() => setStatus(filter.id)}>
            {filter.label}
          </Button>
        ))}
      </div>
      {list.isLoading ? <Skeleton className="h-24 w-full" data-slot="skeleton" /> : null}
      {list.isError ? <EmptyState title="Deliveries could not be loaded" description="The list request failed." /> : null}
      {list.data && list.data.length === 0 ? <EmptyState title="No deliveries are stored" description="Open a delivery from an accepted proposal. Nothing is invented here." /> : null}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          {list.data?.map((row) => (
            <DeliveryCard key={row.id} row={row} onOpen={() => setSelectedId(row.id)} />
          ))}
        </div>
        {detail.data ? (
          <Card>
            <CardHeader><CardTitle>{detail.data.delivery.title}</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p>{detail.data.delivery.scopeExcerpt}</p>
              <p>Progress: {detail.data.delivery.progress.percent === null ? 'not calculated' : `${detail.data.delivery.progress.percent}% of stored milestones`}. {detail.data.delivery.progress.method}</p>
              <p>Onboarding</p>
              {detail.data.onboarding.length === 0 ? <p className="text-muted-foreground">No checklist is stored yet.</p> : null}
              {detail.data.onboarding.map((item) => (
                <div key={item.id}>
                  <p>{item.title}</p>
                  <p>{label(item.status)}</p>
                  <p>{item.evidence}</p>
                </div>
              ))}
              <p>Milestones</p>
              {detail.data.milestones.map((item) => (
                <p key={item.id}>{item.title} · {label(item.status)}{item.evidence ? ` · ${item.evidence}` : ''}</p>
              ))}
              <p>Risks</p>
              {detail.data.risks.length === 0 ? <p className="text-muted-foreground">No open risk is stored.</p> : null}
              {detail.data.risks.map((item) => (
                <p key={item.id}>{label(item.severity)}: {item.description} Evidence: {item.evidence} {item.suggestedAction}</p>
              ))}
              <p>Scope changes</p>
              {detail.data.scopeChanges.map((item) => (
                <p key={item.id}>{label(item.status)}: {item.description} {item.evidence}</p>
              ))}
              {detail.data.blockers.length > 0 ? <p>Before completion: {detail.data.blockers.join(' ')}</p> : null}
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => onboarding.mutate()} disabled={onboarding.isPending}>Refresh checklist</Button>
                <Button variant="outline" onClick={() => plan.mutate()} disabled={plan.isPending}>Draft plan from proposal text</Button>
                <Button variant="outline" onClick={() => message.mutate()} disabled={message.isPending}>Draft progress note</Button>
              </div>
              {draft ? <pre className="whitespace-pre-wrap rounded-md bg-muted p-3">{draft}</pre> : null}
              {draft ? <p>This draft has not been sent.</p> : null}
              <Input aria-label="Completion outcome" value={outcome} onChange={(event) => setOutcome(event.target.value)} placeholder="Completion outcome" />
              <Button onClick={() => complete.mutate()} disabled={outcome.trim().length < 3 || complete.isPending}>Record completion</Button>
              {complete.isError ? <p>Completion was not recorded. Resolve the listed blockers first.</p> : null}
            </CardContent>
          </Card>
        ) : null}
      </div>
    </div>
  )
}

function DeliveryCard({ row, onOpen }: { row: DeliveryRow; onOpen: () => void }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">
          <button type="button" onClick={onOpen}>{row.title}</button>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-1 text-sm">
        <p>{row.companyName}</p>
        <p>{row.scopeExcerpt}</p>
        <p>Proposal {row.proposalId}</p>
        <Badge>{label(row.status)}</Badge>
        <p>Owner: {row.ownerId ?? 'Unassigned'}</p>
        <p>Progress: {row.progress.percent === null ? 'not calculated' : `${row.progress.percent}%`}</p>
        <p>Risk: {row.risk ? label(row.risk) : 'none stored'}</p>
      </CardContent>
    </Card>
  )
}
