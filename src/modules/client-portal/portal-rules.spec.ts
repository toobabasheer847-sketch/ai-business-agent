import {
  answerPortal,
  canTransitionRequest,
  canTransitionReview,
  portalProgress,
} from './portal-rules';

describe('portal rules', () => {
  it('rejects skipped request statuses', () => {
    expect(canTransitionRequest('open', 'completed')).toBe(false);
    expect(canTransitionRequest('awaiting_client', 'submitted')).toBe(true);
  });

  it('does not treat silence or a client as acceptance', () => {
    expect(canTransitionReview('awaiting_review', 'accepted', 'client')).toBe(
      false,
    );
    expect(canTransitionReview('awaiting_review', 'accepted', 'staff')).toBe(
      false,
    );
    expect(canTransitionReview('feedback_submitted', 'accepted', 'staff')).toBe(
      true,
    );
  });

  it('leaves progress empty when no visible milestone is stored', () => {
    expect(portalProgress([]).percent).toBeNull();
  });

  it('answers only from supplied client-visible facts', () => {
    const empty = answerPortal('What is the status?', {
      deliveries: [],
      actions: [],
      files: [],
      reviews: [],
      updates: [],
    });
    expect(empty.answer).toMatch(/No client-visible records/);
    expect(empty.modelCalled).toBe(false);
    const answer = answerPortal('What is the next milestone?', {
      deliveries: [
        {
          title: 'Website',
          status: 'active_delivery',
          milestones: [{ title: 'Design', status: 'in_progress' }],
        },
      ],
      actions: [],
      files: [],
      reviews: [],
      updates: [],
    });
    expect(answer.answer).toMatch(/Design/);
    expect(answer.disclaimer).toMatch(/not a contractual commitment/);
  });
});
