export const PORTAL_REQUEST_STATUSES = [
  'open',
  'awaiting_client',
  'submitted',
  'under_review',
  'completed',
  'cancelled',
] as const;

export const STAFF_REQUEST_TYPES = [
  'information',
  'file',
  'review',
  'feedback',
  'clarification',
  'scope_change',
  'other',
] as const;

export const CLIENT_REQUEST_TYPES = [
  'clarification',
  'additional',
  'feedback',
  'scope_change',
  'concern',
  'other',
] as const;

export const REVIEW_STATUSES = [
  'awaiting_review',
  'feedback_submitted',
  'changes_requested',
  'accepted',
  'closed',
] as const;

export const FILE_REVIEW_STATUSES = [
  'reviewed',
  'accepted',
  'rejected',
] as const;

const REQUEST_NEXT: Record<string, readonly string[]> = {
  open: ['awaiting_client', 'cancelled'],
  awaiting_client: ['submitted', 'cancelled'],
  submitted: ['under_review', 'cancelled'],
  under_review: ['completed', 'awaiting_client', 'cancelled'],
  completed: [],
  cancelled: [],
};

const REVIEW_NEXT: Record<string, readonly string[]> = {
  awaiting_review: ['feedback_submitted'],
  feedback_submitted: ['changes_requested', 'accepted', 'closed'],
  changes_requested: ['feedback_submitted'],
  accepted: ['closed'],
  closed: [],
};

const MONEY = /[%$€£]/;

export function moneyInText(value: string) {
  return MONEY.test(value);
}

export function canTransitionRequest(from: string, to: string) {
  return (REQUEST_NEXT[from] ?? []).includes(to);
}

export function canTransitionReview(
  from: string,
  to: string,
  actor: 'client' | 'staff',
) {
  if (!(REVIEW_NEXT[from] ?? []).includes(to)) return false;
  if (actor === 'client') return to === 'feedback_submitted';
  return to !== 'feedback_submitted';
}

export function portalProgress(statuses: string[]) {
  if (!statuses.length) {
    return {
      percent: null as number | null,
      completed: 0,
      total: 0,
      method: 'No client-visible milestones are stored.',
    };
  }
  const completed = statuses.filter((status) => status === 'completed').length;
  return {
    percent: Math.round((completed / statuses.length) * 100),
    completed,
    total: statuses.length,
    method:
      'Completed client-visible milestones divided by client-visible milestones.',
  };
}

export type PortalFacts = {
  deliveries: Array<{
    title: string;
    status: string;
    milestones: Array<{ title: string; status: string }>;
  }>;
  actions: Array<{ title: string; status: string }>;
  files: Array<{ name: string; status: string }>;
  reviews: Array<{ title: string; status: string }>;
  updates: Array<{ title: string }>;
};

const DISCLAIMER =
  'This is not a contractual commitment. It uses only client-visible records.';

export function answerPortal(question: string, facts: PortalFacts) {
  const empty =
    !facts.deliveries.length &&
    !facts.actions.length &&
    !facts.files.length &&
    !facts.reviews.length &&
    !facts.updates.length;
  if (empty) {
    return {
      answer: 'No client-visible records are stored for this question.',
      modelCalled: false as const,
      disclaimer: DISCLAIMER,
    };
  }
  const q = question.toLowerCase();
  if (/next milestone|upcoming/.test(q)) {
    const next = facts.deliveries.flatMap((delivery) =>
      delivery.milestones
        .filter((item) => item.status !== 'completed')
        .map((item) => `${delivery.title}: ${item.title}`),
    );
    return {
      answer: next.length
        ? `The next client-visible milestone is ${next[0]}.`
        : 'No upcoming client-visible milestone is stored.',
      modelCalled: false as const,
      disclaimer: DISCLAIMER,
    };
  }
  if (/file|submitted/.test(q) && /file/.test(q)) {
    return {
      answer: facts.files.length
        ? `Submitted files: ${facts.files.map((file) => file.name).join(', ')}.`
        : 'No submitted files are stored.',
      modelCalled: false as const,
      disclaimer: DISCLAIMER,
    };
  }
  if (/review|awaiting/.test(q) && /review/.test(q)) {
    const waiting = facts.reviews.filter(
      (item) =>
        item.status === 'awaiting_review' ||
        item.status === 'changes_requested',
    );
    return {
      answer: waiting.length
        ? `Awaiting your review: ${waiting.map((item) => item.title).join(', ')}.`
        : 'No review is waiting on you in the stored records.',
      modelCalled: false as const,
      disclaimer: DISCLAIMER,
    };
  }
  if (/latest update|update/.test(q)) {
    return {
      answer: facts.updates.length
        ? `The latest stored update is ${facts.updates[0].title}.`
        : 'No client-visible update is stored.',
      modelCalled: false as const,
      disclaimer: DISCLAIMER,
    };
  }
  if (/outstanding|action|need from me|information/.test(q)) {
    return {
      answer: facts.actions.length
        ? `Outstanding actions: ${facts.actions.map((item) => item.title).join(', ')}.`
        : 'No outstanding client action is stored.',
      modelCalled: false as const,
      disclaimer: DISCLAIMER,
    };
  }
  if (/status|summarize|completed|delivery/.test(q)) {
    const lines = facts.deliveries.map(
      (delivery) =>
        `${delivery.title} is ${delivery.status.replaceAll('_', ' ')}`,
    );
    return {
      answer: lines.length
        ? `${lines.join('. ')}. Completed work is limited to milestones marked visible and completed.`
        : 'No published delivery is stored for this access.',
      modelCalled: false as const,
      disclaimer: DISCLAIMER,
    };
  }
  if (/how do i submit|request/.test(q)) {
    return {
      answer:
        'Use the request form in this portal. A request is reviewed internally and does not change an accepted proposal.',
      modelCalled: false as const,
      disclaimer: DISCLAIMER,
    };
  }
  return {
    answer:
      'The stored client-visible records do not answer that. I cannot use internal notes or other clients.',
    modelCalled: false as const,
    disclaimer: DISCLAIMER,
  };
}
