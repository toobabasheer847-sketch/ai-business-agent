import {
  assessDelivery,
  buildOnboarding,
  canTransitionDelivery,
  completionBlockers,
  deliveryDraft,
  deliveryProgress,
  draftDeliveryPlan,
  scopeMentions,
  summarizeDeliveries,
} from './delivery-rules';

const now = new Date('2026-11-28T00:00:00.000Z');

describe('delivery rules', () => {
  it('does not invent requirements or copy a valid-until date into a deadline', () => {
    const result = buildOnboarding({
      title: 'Website care',
      requirements: null,
      content: null,
      validUntil: new Date('2026-12-01T00:00:00.000Z'),
      hasContact: false,
      hasKickoffTask: false,
      hasOwner: false,
      milestoneCount: 0,
    });
    expect(result.gaps.join(' ')).toContain('requirements are not stored');
    expect(
      result.items.find((item) => item.itemKey === 'confirm_valid_until')
        ?.detail,
    ).toContain('not a delivery deadline');
    expect(JSON.stringify(result)).not.toMatch(/\$|discount|catalog/);
  });

  it('copies only stored proposal lines and leaves dates empty', () => {
    const plan = draftDeliveryPlan({
      requirements: 'Confirm the homepage copy\nOffer 20% off the next phase',
      content: null,
      hasOwner: false,
    });
    expect(plan.modelCalled).toBe(false);
    expect(plan.milestones).toHaveLength(1);
    expect(plan.milestones[0]?.dueAt).toBeNull();
    expect(plan.milestones[0]?.title).toBe('Confirm the homepage copy');
    expect(JSON.stringify(plan.milestones)).not.toMatch(/20%|\$/);
    expect(plan.tasks.every((task) => task.created === false)).toBe(true);
  });

  it('does not calculate progress without milestones and does not treat tasks as the percentage', () => {
    expect(deliveryProgress([]).percent).toBeNull();
    const progress = deliveryProgress([
      { status: 'completed' },
      { status: 'not_started' },
    ]);
    expect(progress.percent).toBe(50);
    expect(progress.method).toContain('Tasks are not included');
  });

  it('flags an overdue milestone from its stored date and ignores an ordinary message', () => {
    const risks = assessDelivery({
      deliveryId: 'delivery-1',
      status: 'active_delivery',
      ownerId: 'user-1',
      planConfirmed: true,
      now,
      milestones: [
        {
          id: 'mile-1',
          title: 'Homepage',
          status: 'in_progress',
          dueAt: new Date('2026-11-01T00:00:00.000Z'),
        },
      ],
      tasks: [],
      onboarding: [],
      scopeChanges: [],
    });
    expect(
      risks.some(
        (risk) =>
          risk.signalKey === 'overdue:mile-1' && risk.severity === 'high',
      ),
    ).toBe(true);
    expect(
      scopeMentions([
        { id: 'm-1', content: 'Thanks for the update.', origin: 'message' },
      ]),
    ).toEqual([]);
    const hit = scopeMentions([
      {
        id: 'm-2',
        content: 'This change the scope request was not in the proposal.',
        origin: 'message',
      },
    ]);
    expect(hit).toHaveLength(1);
    expect(hit[0]?.quote).toContain('change the scope');
  });

  it('blocks completion while work is open and keeps a draft unsent', () => {
    expect(canTransitionDelivery('awaiting_kickoff', 'completed')).toBe(false);
    expect(
      completionBlockers({
        milestones: [{ status: 'in_progress' }],
        onboarding: [],
        scopeChanges: [],
        risks: [],
        tasks: [],
      }).join(' '),
    ).toContain('1 milestone');
    const draft = deliveryDraft('Northwind 20%', 'kickoff');
    expect(draft.body.startsWith('Hello,')).toBe(true);
    expect(draft.body).not.toContain('20%');
    expect(draft.sent).toBe(false);
    const summary = summarizeDeliveries({
      statuses: ['active_delivery'],
      overdueMilestones: 0,
      completedMilestones: 0,
      openMilestones: 1,
      risks: [],
      pendingOnboarding: 0,
      awaitingInput: 0,
      scopeOpen: 0,
      durations: [],
    });
    expect(summary.revenue).toBeNull();
    expect(summary.satisfaction).toBeNull();
    expect(summary.successRate).toBeNull();
    expect(summary.durationDays.average).toBeNull();
  });
});
