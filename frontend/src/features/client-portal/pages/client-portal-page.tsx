import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { EmptyState } from '@/components/common/empty-state'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { usePermissions } from '@/features/authorization/use-permissions'
import { clientPortalApi } from '@/features/client-portal/api/client-portal.api'

export function ClientPortalPage() {
  const { canAccess } = usePermissions()
  const allowed = canAccess(['analytics.view'])
  const queryClient = useQueryClient()
  const [companyId, setCompanyId] = useState('')
  const [email, setEmail] = useState('')
  const [deliveryId, setDeliveryId] = useState('')
  const [notice, setNotice] = useState('')
  const overview = useQuery({
    queryKey: ['client-portal', 'overview'],
    queryFn: clientPortalApi.overview,
    enabled: allowed,
  })
  const clients = useQuery({
    queryKey: ['client-portal', 'clients'],
    queryFn: clientPortalApi.clients,
    enabled: allowed,
  })
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['client-portal'] })
  }
  const invite = useMutation({
    mutationFn: () => clientPortalApi.invite({ companyId: companyId.trim(), email: email.trim() }),
    onSuccess: (result) => {
      setNotice(`${result.reason} Token: ${result.token}`)
      setEmail('')
      refresh()
    },
  })
  const revoke = useMutation({
    mutationFn: (id: string) => clientPortalApi.revoke(id),
    onSuccess: refresh,
  })
  const publish = useMutation({
    mutationFn: () => clientPortalApi.publish(deliveryId.trim()),
    onSuccess: () => {
      setDeliveryId('')
      setNotice('The delivery is published. Proposal price and internal notes stay hidden.')
    },
  })

  if (!allowed) {
    return <EmptyState title="Client portal management is limited to managers" description="Your role cannot manage external portal access." />
  }

  return (
    <div className="space-y-6" data-testid="client-portal-page">
      <PageHeader
        title="Client portal"
        description="Invite a company contact and choose what they can see. Invitations are not emailed from this screen."
      />
      {overview.isLoading ? <Skeleton className="h-24 w-full" data-slot="skeleton" /> : null}
      {overview.isError ? <EmptyState title="Portal counts could not be loaded" description="Refresh the page and try again." /> : null}
      {overview.data ? (
        <div className="grid gap-4 md:grid-cols-4">
          <Card><CardHeader><CardTitle>Active clients</CardTitle></CardHeader><CardContent>{overview.data.active}</CardContent></Card>
          <Card><CardHeader><CardTitle>Invitations sent</CardTitle></CardHeader><CardContent>{overview.data.invitationsSent}</CardContent></Card>
          <Card><CardHeader><CardTitle>Invitations accepted</CardTitle></CardHeader><CardContent>{overview.data.invitationsAccepted}</CardContent></Card>
          <Card><CardHeader><CardTitle>Pending actions</CardTitle></CardHeader><CardContent>{overview.data.pendingActions}</CardContent></Card>
        </div>
      ) : null}
      {overview.data ? <p className="text-sm text-muted-foreground">{overview.data.note}</p> : null}
      <Card>
        <CardHeader><CardTitle>Invite</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <Input aria-label="Company id" value={companyId} onChange={(event) => setCompanyId(event.target.value)} />
          <Input aria-label="Client email" value={email} onChange={(event) => setEmail(event.target.value)} />
          <Button type="button" disabled={!companyId.trim() || !email.trim()} onClick={() => invite.mutate()}>
            Create invitation
          </Button>
          {notice ? <p className="text-sm">{notice}</p> : null}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Publish a delivery</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <Input aria-label="Delivery id" value={deliveryId} onChange={(event) => setDeliveryId(event.target.value)} />
          <Button type="button" disabled={!deliveryId.trim()} onClick={() => publish.mutate()}>
            Publish
          </Button>
        </CardContent>
      </Card>
      {clients.data && clients.data.length === 0 ? (
        <EmptyState title="No portal clients" description="An invitation creates the first client access for a company." />
      ) : null}
      {clients.data?.map((client) => (
        <Card key={client.id}>
          <CardHeader><CardTitle>{client.companyName}</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>{client.email}</p>
            <p>Status: {client.status}</p>
            <Button type="button" variant="outline" onClick={() => revoke.mutate(client.id)}>
              Revoke access
            </Button>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
