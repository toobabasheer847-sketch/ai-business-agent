import { NotFoundException, UnauthorizedException } from '@nestjs/common';

import { ClientPortalService } from './client-portal.service';

const client = {
  tenantId: 'tenant-1',
  clientId: 'client-1',
  companyId: 'company-1',
  email: 'a@example.com',
};

function service(
  overrides: Record<string, unknown> = {},
  deliveries?: { recordExternalScope: jest.Mock },
) {
  const records = {
    consumeInvitation: jest.fn().mockResolvedValue(null),
    request: jest.fn(),
    sharesForCompany: jest.fn().mockResolvedValue([]),
    visibleMilestones: jest.fn().mockResolvedValue([]),
    insertRequest: jest.fn(),
    client: jest.fn(),
    addEvent: jest.fn().mockResolvedValue(true),
    share: jest.fn(),
    review: jest.fn(),
    file: jest.fn(),
    ...overrides,
  };
  return {
    records,
    portal: new ClientPortalService(
      records as never,
      { save: jest.fn(), read: jest.fn() } as never,
      deliveries as never,
    ),
  };
}

describe('client portal service', () => {
  it('uses one message for an invitation that cannot be used', async () => {
    const { portal } = service();
    await expect(portal.accept('a'.repeat(40))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('does not return another client request', async () => {
    const { portal } = service({
      request: jest.fn().mockResolvedValue({
        id: 'request-1',
        clientId: 'client-2',
        status: 'awaiting_client',
      }),
    });
    await expect(
      portal.respond(client, 'request-1', 'Here is the detail'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('does not show a delivery that was not published to the company', async () => {
    const { portal } = service();
    await expect(
      portal.delivery(client, '11111111-1111-4111-8111-111111111111'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('stores a client scope note as a draft and does not change the proposal', async () => {
    const deliveries = {
      recordExternalScope: jest.fn().mockResolvedValue({ id: 'scope-1' }),
    };
    const { portal, records } = service(
      {
        share: jest.fn().mockResolvedValue({ companyId: 'company-1' }),
        client: jest.fn().mockResolvedValue({ createdBy: 'user-1' }),
        insertRequest: jest.fn().mockResolvedValue({
          id: 'request-1',
          title: 'Change',
          description: 'Add a page',
          requestType: 'scope_change',
          status: 'submitted',
          origin: 'client',
          deliveryId: 'delivery-1',
          dueAt: null,
          response: null,
          createdAt: new Date(),
          respondedAt: new Date(),
          completedAt: null,
        }),
      },
      deliveries,
    );
    const result = await portal.createClientRequest(client, {
      deliveryId: 'delivery-1',
      requestType: 'scope_change',
      title: 'Change',
      description: 'Add a page',
    });
    expect(deliveries.recordExternalScope).toHaveBeenCalled();
    expect(result.proposalChanged).toBe(false);
    expect(result.scopeChangeId).toBe('scope-1');
    expect(records.addEvent).toHaveBeenCalled();
  });

  it('does not let staff mark a review accepted before feedback exists', async () => {
    const { portal } = service({
      review: jest.fn().mockResolvedValue({
        id: 'review-1',
        clientId: 'client-1',
        status: 'awaiting_review',
      }),
    });
    await expect(
      portal.decideReview(
        { tenantId: 'tenant-1', userId: 'user-1' },
        'review-1',
        'accepted',
      ),
    ).rejects.toThrow('That review status is not allowed.');
  });

  it('does not download a file for a different client', async () => {
    const { portal } = service({
      file: jest.fn().mockResolvedValue({
        clientId: 'client-2',
        storageKey: 'x',
        originalName: 'a.txt',
      }),
    });
    await expect(
      portal.readFile({ tenantId: 'tenant-1', clientId: 'client-1' }, 'file-1'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('omits incomplete milestone evidence from the client view', async () => {
    const { portal } = service({
      sharesForCompany: jest.fn().mockResolvedValue([
        {
          deliveryId: 'delivery-1',
          title: 'Website',
          status: 'active_delivery',
        },
      ]),
      visibleMilestones: jest.fn().mockResolvedValue([
        {
          id: 'milestone-1',
          title: 'Design',
          status: 'in_progress',
          dueAt: null,
          evidence: 'Internal working note',
        },
      ]),
      requestsForClient: jest.fn().mockResolvedValue([]),
      updatesForClient: jest.fn().mockResolvedValue([]),
      reviewsForClient: jest.fn().mockResolvedValue([]),
    });
    const view = await portal.dashboard(client);
    expect(view.deliveries[0].milestones[0].evidence).toBeNull();
    expect(JSON.stringify(view)).not.toContain('Internal working note');
  });
});
