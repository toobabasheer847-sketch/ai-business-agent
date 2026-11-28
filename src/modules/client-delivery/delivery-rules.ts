export const DELIVERY_STATUSES = [
  'awaiting_kickoff',
  'onboarding',
  'active_delivery',
  'paused',
  'blocked',
  'awaiting_client_feedback',
  'ready_for_completion',
  'completed',
  'cancelled',
] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

export const MILESTONE_STATUSES = [
  'not_started',
  'in_progress',
  'blocked',
  'awaiting_review',
  'completed',
] as const;
export type MilestoneStatus = (typeof MILESTONE_STATUSES)[number];

export const SCOPE_STATUSES = [
  'draft',
  'submitted',
  'under_review',
  'approved',
  'rejected',
  'deferred',
  'completed',
] as const;
export type ScopeStatus = (typeof SCOPE_STATUSES)[number];

export const RISK_LEVELS = [
  'low',
  'moderate',
  'high',
  'critical',
  'insufficient_data',
] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];

const DELIVERY_TRANSITIONS: Record<DeliveryStatus, DeliveryStatus[]> = {
  awaiting_kickoff: ['onboarding', 'cancelled'],
  onboarding: ['active_delivery', 'paused', 'blocked', 'cancelled'],
  active_delivery: [
    'paused',
    'blocked',
    'awaiting_client_feedback',
    'ready_for_completion',
    'cancelled',
  ],
  paused: ['onboarding', 'active_delivery', 'cancelled'],
  blocked: ['active_delivery', 'paused', 'cancelled'],
  awaiting_client_feedback: ['active_delivery', 'blocked', 'cancelled'],
  ready_for_completion: ['active_delivery', 'completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

const MILESTONE_TRANSITIONS: Record<MilestoneStatus, MilestoneStatus[]> = {
  not_started: ['in_progress', 'blocked'],
  in_progress: ['blocked', 'awaiting_review', 'completed'],
  blocked: ['in_progress', 'not_started'],
  awaiting_review: ['in_progress', 'completed'],
  completed: [],
};

const SCOPE_PHRASE =
  /\b(change the scope|out of scope|additional scope|was not in the proposal|wasn't in the proposal|not in the original scope)\b/i;
const FILE_PHRASE = /\b(file|document|attachment)\b/i;
const MONEY = /[%$€£]/;

export type OnboardingDraft = {
  itemKey: string;
  title: string;
  detail: string;
  evidence: string;
  status: 'pending' | 'completed';
  required: boolean;
};

export type PlanMilestoneDraft = {
  phase: string;
  title: string;
  description: string;
  dueAt: null;
};

export type DeliveryRisk = {
  signalKey: string;
  category: string;
  severity: RiskLevel;
  confidence: 'high' | 'medium' | 'low';
  description: string;
  evidence: string;
  milestoneId: string | null;
  taskId: string | null;
  suggestedAction: string;
};

export function canTransitionDelivery(
  from: DeliveryStatus,
  to: DeliveryStatus,
) {
  return DELIVERY_TRANSITIONS[from].includes(to);
}

export function canTransitionMilestone(
  from: MilestoneStatus,
  to: MilestoneStatus,
) {
  return MILESTONE_TRANSITIONS[from].includes(to);
}

export function buildOnboarding(input: {
  title: string;
  requirements: string | null;
  content: string | null;
  validUntil: Date | null;
  hasContact: boolean;
  hasKickoffTask: boolean;
  hasOwner: boolean;
  milestoneCount: number;
}) {
  const items: OnboardingDraft[] = [
    {
      itemKey: 'confirm_scope',
      title: 'Confirm scope of work',
      detail: 'Review the stored proposal title before kickoff.',
      evidence: `Proposal title: ${input.title.slice(0, 180)}`,
      status: 'pending',
      required: true,
    },
  ];
  const gaps: string[] = [];
  if (input.requirements?.trim()) {
    items.push({
      itemKey: 'confirm_requirements',
      title: 'Confirm client requirements',
      detail:
        'Requirements text is stored on the proposal. It was not rewritten.',
      evidence: 'The proposal requirements field is not empty.',
      status: 'pending',
      required: true,
    });
  } else {
    gaps.push('Client requirements are not stored on the proposal.');
  }
  if (!input.content?.trim()) gaps.push('Proposal content is empty.');
  if (input.content && FILE_PHRASE.test(input.content)) {
    items.push({
      itemKey: 'collect_files',
      title: 'Collect files mentioned in the proposal',
      detail:
        'The stored proposal text mentions a file or document. This engine did not attach one.',
      evidence:
        'A file or document word appears in the stored proposal content.',
      status: 'pending',
      required: false,
    });
  }
  items.push({
    itemKey: 'identify_owner',
    title: 'Identify delivery owner',
    detail: input.hasOwner
      ? 'An owner is stored on the delivery.'
      : 'No delivery owner is stored.',
    evidence: input.hasOwner
      ? 'The delivery row has an owner.'
      : 'The delivery row has no owner.',
    status: input.hasOwner ? 'completed' : 'pending',
    required: true,
  });
  items.push({
    itemKey: 'confirm_contact',
    title: 'Confirm client contact',
    detail: input.hasContact
      ? 'A lead email or phone is stored. That does not by itself confirm the client agreed to be contacted.'
      : 'No lead email or phone is stored for this company.',
    evidence: input.hasContact
      ? 'At least one lead on this company has an email or phone.'
      : 'No lead email or phone was found.',
    status: input.hasContact ? 'completed' : 'pending',
    required: true,
  });
  items.push({
    itemKey: 'schedule_kickoff',
    title: 'Schedule kickoff',
    detail: input.hasKickoffTask
      ? 'A task whose title or description mentions kickoff is already stored.'
      : 'No kickoff task is stored.',
    evidence: input.hasKickoffTask
      ? 'A non-cancelled task mentions kickoff.'
      : 'No kickoff task was found.',
    status: input.hasKickoffTask ? 'completed' : 'pending',
    required: true,
  });
  items.push({
    itemKey: 'create_milestones',
    title: 'Create initial milestones',
    detail:
      input.milestoneCount > 0
        ? 'Milestones are already stored.'
        : 'No milestones are stored yet.',
    evidence: `${input.milestoneCount} milestone${input.milestoneCount === 1 ? '' : 's'} stored.`,
    status: input.milestoneCount > 0 ? 'completed' : 'pending',
    required: true,
  });
  if (input.validUntil) {
    items.push({
      itemKey: 'confirm_valid_until',
      title: 'Review the proposal valid-until date',
      detail:
        'The stored proposal valid-until date is not a delivery deadline and was not copied onto the delivery.',
      evidence: `Proposal valid until ${input.validUntil.toISOString()}.`,
      status: 'pending',
      required: false,
    });
  }
  return { items, gaps };
}

export function draftDeliveryPlan(input: {
  requirements: string | null;
  content: string | null;
  hasOwner: boolean;
}) {
  const lines = `${input.requirements ?? ''}\n${input.content ?? ''}`
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(
      (line) => line.length >= 8 && line.length <= 160 && !MONEY.test(line),
    );
  const unique: string[] = [];
  for (const line of lines) {
    if (!unique.includes(line)) unique.push(line);
    if (unique.length === 8) break;
  }
  const milestones: PlanMilestoneDraft[] = unique.map((line) => ({
    phase: 'From stored proposal text',
    title: line.slice(0, 180),
    description:
      'This line is copied from the stored proposal. No deadline, price, or commitment was added.',
    dueAt: null,
  }));
  const missing: string[] = [];
  if (milestones.length === 0) {
    missing.push('No scope lines were stored, so no milestones were proposed.');
  }
  if (!input.hasOwner) missing.push('No delivery owner is stored.');
  if (!input.requirements?.trim()) {
    missing.push('Client requirements are not stored.');
  }
  return {
    source: 'stored_proposal_text' as const,
    modelCalled: false as const,
    milestones,
    tasks: milestones.map((item) => ({
      title: `Track: ${item.title}`.slice(0, 180),
      created: false as const,
    })),
    dependencies: [] as string[],
    risks: missing,
    clientInputs: missing.filter((item) => item.includes('requirements')),
    timelines: [] as string[],
    missing,
    note: 'Dates, budgets, team availability, and contractual deadlines were not inferred. Confirming this draft is a separate step.',
  };
}

export function deliveryProgress(milestones: Array<{ status: string }>) {
  if (milestones.length === 0) {
    return {
      percent: null as number | null,
      completed: 0,
      total: 0,
      method:
        'No milestones are stored, so a percentage is not calculated. Task completion is not used as a substitute.',
    };
  }
  const completed = milestones.filter(
    (item) => item.status === 'completed',
  ).length;
  return {
    percent: Math.round((completed / milestones.length) * 100),
    completed,
    total: milestones.length,
    method:
      'The percentage is completed milestones divided by stored milestones. Tasks are not included. This is not a success rate, a revenue figure, or a prediction.',
  };
}

export function assessDelivery(input: {
  deliveryId: string;
  status: string;
  ownerId: string | null;
  planConfirmed: boolean;
  now: Date;
  milestones: Array<{
    id: string;
    title: string;
    status: string;
    dueAt: Date | null;
  }>;
  tasks: Array<{
    id: string;
    status: string;
    dueAt: Date | null;
    assignedTo: string | null;
  }>;
  onboarding: Array<{ id: string; itemKey: string; status: string }>;
  scopeChanges: Array<{ id: string; status: string }>;
}) {
  const risks: DeliveryRisk[] = [];
  const overdue = input.milestones.filter(
    (item) =>
      item.dueAt &&
      item.dueAt.getTime() < input.now.getTime() &&
      item.status !== 'completed',
  );
  if (overdue.length >= 3) {
    risks.push({
      signalKey: `critical-overdue:${input.deliveryId}`,
      category: 'overdue_milestone',
      severity: 'critical',
      confidence: 'high',
      description: `${overdue.length} milestones have a stored due date that has passed.`,
      evidence: overdue.map((item) => item.id).join(', '),
      milestoneId: overdue[0]?.id ?? null,
      taskId: null,
      suggestedAction:
        'Review the overdue milestones. The delivery was not closed or delayed automatically.',
    });
  } else {
    for (const item of overdue) {
      risks.push({
        signalKey: `overdue:${item.id}`,
        category: 'overdue_milestone',
        severity: 'high',
        confidence: 'high',
        description: `Milestone "${item.title}" is past its stored due date.`,
        evidence: `Milestone ${item.id} due ${item.dueAt?.toISOString()}.`,
        milestoneId: item.id,
        taskId: null,
        suggestedAction:
          'Update the milestone or record why the date no longer applies.',
      });
    }
  }
  for (const item of input.milestones.filter(
    (row) => row.status === 'blocked',
  )) {
    risks.push({
      signalKey: `blocked-milestone:${item.id}`,
      category: 'blocked_delivery',
      severity: 'high',
      confidence: 'high',
      description: `Milestone "${item.title}" is blocked.`,
      evidence: `Milestone ${item.id} status is blocked.`,
      milestoneId: item.id,
      taskId: null,
      suggestedAction:
        'Record what is blocking the milestone before changing the delivery status.',
    });
  }
  if (input.status === 'blocked') {
    risks.push({
      signalKey: `blocked-delivery:${input.deliveryId}`,
      category: 'blocked_delivery',
      severity: 'critical',
      confidence: 'high',
      description: 'The delivery status is blocked.',
      evidence: 'The delivery row status is blocked.',
      milestoneId: null,
      taskId: null,
      suggestedAction:
        'Review the blocker note and move the delivery only when the block is cleared.',
    });
  }
  if (!input.ownerId && !['completed', 'cancelled'].includes(input.status)) {
    risks.push({
      signalKey: `owner:${input.deliveryId}`,
      category: 'missing_owner',
      severity: 'high',
      confidence: 'high',
      description: 'This delivery has no owner.',
      evidence: 'The delivery owner field is empty.',
      milestoneId: null,
      taskId: null,
      suggestedAction:
        'Assign an active user in this tenant, or cancel the delivery with a note.',
    });
  }
  const soon = input.now.getTime() + 7 * 24 * 60 * 60 * 1000;
  for (const item of input.milestones) {
    if (
      item.dueAt &&
      item.status !== 'completed' &&
      item.dueAt.getTime() >= input.now.getTime() &&
      item.dueAt.getTime() <= soon
    ) {
      risks.push({
        signalKey: `due-soon:${item.id}`,
        category: 'approaching_deadline',
        severity: 'moderate',
        confidence: 'high',
        description: `Milestone "${item.title}" is due within 7 days and is not completed.`,
        evidence: `Milestone ${item.id} due ${item.dueAt.toISOString()}.`,
        milestoneId: item.id,
        taskId: null,
        suggestedAction:
          'Review the remaining work. The due date was not changed.',
      });
    }
  }
  const lateTasks = input.tasks.filter(
    (task) =>
      task.dueAt &&
      task.dueAt.getTime() < input.now.getTime() &&
      (task.status === 'pending' || task.status === 'in_progress'),
  );
  if (lateTasks.length > 0) {
    risks.push({
      signalKey: `tasks-overdue:${input.deliveryId}`,
      category: 'overdue_tasks',
      severity: lateTasks.length >= 2 ? 'high' : 'moderate',
      confidence: 'high',
      description: `${lateTasks.length} linked task${lateTasks.length === 1 ? '' : 's'} are past a stored due date.`,
      evidence: lateTasks.map((task) => task.id).join(', '),
      milestoneId: null,
      taskId: lateTasks[0]?.id ?? null,
      suggestedAction:
        'Use the existing task screen to complete or reassign the task.',
    });
  }
  const unassigned = input.tasks.filter(
    (task) =>
      !task.assignedTo &&
      (task.status === 'pending' || task.status === 'in_progress'),
  );
  if (unassigned.length > 0) {
    risks.push({
      signalKey: `tasks-unassigned:${input.deliveryId}`,
      category: 'missing_task_owner',
      severity: 'moderate',
      confidence: 'high',
      description: `${unassigned.length} open linked task${unassigned.length === 1 ? ' has' : 's have'} no assignee.`,
      evidence: unassigned.map((task) => task.id).join(', '),
      milestoneId: null,
      taskId: unassigned[0]?.id ?? null,
      suggestedAction: 'Assign the existing task. A new task was not created.',
    });
  }
  for (const item of input.onboarding.filter(
    (row) =>
      row.status === 'pending' &&
      ['confirm_requirements', 'confirm_contact', 'confirm_scope'].includes(
        row.itemKey,
      ),
  )) {
    risks.push({
      signalKey: `input:${item.id}`,
      category: 'client_input',
      severity: 'moderate',
      confidence: 'medium',
      description: 'An onboarding item is still pending.',
      evidence: `Onboarding item ${item.itemKey} is pending.`,
      milestoneId: null,
      taskId: null,
      suggestedAction:
        'Complete the checklist item with a note, or mark it not applicable when it does not apply.',
    });
  }
  for (const change of input.scopeChanges.filter((row) =>
    ['submitted', 'under_review'].includes(row.status),
  )) {
    risks.push({
      signalKey: `scope:${change.id}`,
      category: 'scope_change_pending',
      severity: 'high',
      confidence: 'high',
      description: 'A scope change is waiting for a decision.',
      evidence: `Scope change ${change.id} is ${change.status}. The proposal was not modified.`,
      milestoneId: null,
      taskId: null,
      suggestedAction:
        'Approve or reject it in the Approval Center. Do not treat it as applied.',
    });
  }
  if (input.planConfirmed && input.milestones.length === 0) {
    risks.push({
      signalKey: `plan-empty:${input.deliveryId}`,
      category: 'plan_inconsistency',
      severity: 'moderate',
      confidence: 'high',
      description: 'The plan was confirmed, but no milestone is stored.',
      evidence: 'planConfirmed is set and the milestone count is 0.',
      milestoneId: null,
      taskId: null,
      suggestedAction:
        'Add a milestone from stored proposal text, or leave the delivery without a percentage.',
    });
  }
  if (
    input.milestones.length === 0 &&
    input.tasks.length === 0 &&
    !risks.some(
      (risk) => risk.severity === 'critical' || risk.severity === 'high',
    )
  ) {
    risks.push({
      signalKey: `insufficient:${input.deliveryId}`,
      category: 'insufficient_data',
      severity: 'insufficient_data',
      confidence: 'low',
      description:
        'There are no milestones or linked tasks, so delivery progress cannot be judged.',
      evidence: 'Milestone count 0. Linked task count 0.',
      milestoneId: null,
      taskId: null,
      suggestedAction:
        'Confirm a plan only from stored proposal lines, or record that the scope is not written down.',
    });
  }
  return risks;
}

export function completionBlockers(input: {
  milestones: Array<{ status: string }>;
  onboarding: Array<{ status: string; required: boolean }>;
  scopeChanges: Array<{ status: string }>;
  risks: Array<{ severity: string; status: string }>;
  tasks: Array<{ status: string }>;
}) {
  const blockers: string[] = [];
  const openMilestones = input.milestones.filter(
    (item) => item.status !== 'completed',
  );
  if (openMilestones.length > 0) {
    blockers.push(
      `${openMilestones.length} milestone${openMilestones.length === 1 ? '' : 's'} are not completed.`,
    );
  }
  const openItems = input.onboarding.filter(
    (item) => item.required && item.status === 'pending',
  );
  if (openItems.length > 0) {
    blockers.push(
      `${openItems.length} required onboarding item${openItems.length === 1 ? '' : 's'} are pending.`,
    );
  }
  const openScope = input.scopeChanges.filter((item) =>
    ['draft', 'submitted', 'under_review'].includes(item.status),
  );
  if (openScope.length > 0) {
    blockers.push(
      `${openScope.length} scope change${openScope.length === 1 ? '' : 's'} are not decided.`,
    );
  }
  const critical = input.risks.filter(
    (item) => item.status === 'open' && item.severity === 'critical',
  );
  if (critical.length > 0) {
    blockers.push(
      `${critical.length} critical risk${critical.length === 1 ? '' : 's'} are still open.`,
    );
  }
  const openTasks = input.tasks.filter((item) =>
    ['pending', 'in_progress'].includes(item.status),
  );
  if (openTasks.length > 0) {
    blockers.push(
      `${openTasks.length} linked task${openTasks.length === 1 ? '' : 's'} are still open.`,
    );
  }
  return blockers;
}

export function scopeMentions(
  rows: Array<{ id: string; content: string; origin: 'message' | 'task' }>,
) {
  return rows.flatMap((row) => {
    const match = row.content.match(SCOPE_PHRASE);
    if (!match || match.index === undefined) return [];
    const start = Math.max(0, match.index - 40);
    return [
      {
        sourceId: row.id,
        origin: row.origin,
        quote: row.content
          .slice(start, start + 180)
          .replace(/\s+/g, ' ')
          .trim(),
      },
    ];
  });
}

export function deliveryDraft(
  companyName: string,
  kind:
    | 'kickoff'
    | 'progress'
    | 'milestone'
    | 'feedback'
    | 'input'
    | 'delay'
    | 'scope'
    | 'completion',
) {
  const cleaned = companyName
    .replace(/[\r\n]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
  const name = MONEY.test(cleaned) || /\d/.test(cleaned) ? '' : cleaned;
  const line = {
    kickoff:
      'I am writing to arrange the kickoff for the work already accepted.',
    progress:
      'I am sharing a progress note based on the milestones stored for this delivery.',
    milestone:
      'I am writing about a milestone that is already on the delivery record.',
    feedback: 'I am asking for feedback on the work recorded so far.',
    input:
      'I am asking for information that is still missing from the stored onboarding checklist.',
    delay:
      'I am writing because a stored milestone or task date has passed. No new date is promised here.',
    scope:
      'I am writing about a scope note that is already on record. The proposal has not been changed by this draft.',
    completion:
      'I am writing because a person marked this delivery ready for review. Completion is not claimed in this draft.',
  }[kind];
  return {
    body: [
      name ? `Hello ${name},` : 'Hello,',
      '',
      line,
      'This draft was prepared for an internal reviewer and has not been sent.',
      'Supporting records stay with the reviewer and are not copied here.',
    ].join('\n'),
    sent: false as const,
    approvalRequiredToSend: true as const,
    consentRequiredToSend: true as const,
    note: 'No price, discount, deadline, or promise was added. Sending stays in Communication Hub.',
  };
}

export function deliveryTaskMarker(deliveryId: string, milestoneId: string) {
  return `client-delivery:${deliveryId}:milestone:${milestoneId}`;
}

export function summarizeDeliveries(input: {
  statuses: string[];
  overdueMilestones: number;
  completedMilestones: number;
  openMilestones: number;
  risks: string[];
  pendingOnboarding: number;
  awaitingInput: number;
  scopeOpen: number;
  durations: number[];
}) {
  const byStatus: Record<string, number> = {};
  const byRisk: Record<string, number> = {};
  for (const status of input.statuses)
    byStatus[status] = (byStatus[status] ?? 0) + 1;
  for (const risk of input.risks) byRisk[risk] = (byRisk[risk] ?? 0) + 1;
  const durations = input.durations.filter(
    (days) => Number.isFinite(days) && days >= 0,
  );
  return {
    total: input.statuses.length,
    active: input.statuses.filter((status) =>
      [
        'onboarding',
        'active_delivery',
        'awaiting_client_feedback',
        'ready_for_completion',
        'blocked',
        'paused',
      ].includes(status),
    ).length,
    completed: byStatus.completed ?? 0,
    paused: byStatus.paused ?? 0,
    blocked: byStatus.blocked ?? 0,
    awaitingKickoff: byStatus.awaiting_kickoff ?? 0,
    byStatus,
    overdueMilestones: input.overdueMilestones,
    completedMilestones: input.completedMilestones,
    openMilestones: input.openMilestones,
    byRisk,
    pendingOnboarding: input.pendingOnboarding,
    awaitingInput: input.awaitingInput,
    scopeOpen: input.scopeOpen,
    durationDays:
      durations.length > 0
        ? {
            count: durations.length,
            average: Math.round(
              durations.reduce((sum, value) => sum + value, 0) /
                durations.length,
            ),
            method:
              'Average of completed deliveries that have both a start timestamp and a completion timestamp. Deliveries missing either date are excluded.',
          }
        : {
            count: 0,
            average: null,
            method:
              'No completed delivery has both a start and a completion timestamp, so duration is not calculated.',
          },
    revenue: null,
    profit: null,
    satisfaction: null,
    successRate: null,
    capacity: null,
    predictiveModel: false,
    note: 'Counts are stored delivery rows. Proposal price is not revenue. No satisfaction score, success rate, or team capacity is calculated.',
  };
}

const EXCEPTION_CATEGORY: Record<
  string,
  'task' | 'communication' | 'proposal' | 'approval'
> = {
  overdue_milestone: 'task',
  blocked_delivery: 'task',
  missing_owner: 'task',
  client_input: 'communication',
  plan_inconsistency: 'proposal',
  scope_change_pending: 'approval',
};

export function deliveryExceptions(companyId: string, risks: DeliveryRisk[]) {
  return risks.flatMap((risk) => {
    const category = EXCEPTION_CATEGORY[risk.category];
    if (!category || risk.severity === 'insufficient_data') return [];
    const severity: 'critical' | 'high' | 'medium' | 'low' =
      risk.severity === 'critical'
        ? 'critical'
        : risk.severity === 'high'
          ? 'high'
          : risk.severity === 'moderate'
            ? 'medium'
            : 'low';
    return [
      {
        exceptionKey: `delivery:${risk.signalKey}`,
        category,
        severity: severity,
        title: risk.description.slice(0, 180),
        description: risk.evidence.slice(0, 500),
        sourceType: 'company',
        sourceId: companyId,
        recommendedAction: risk.suggestedAction,
        recommendedActionType: 'review_delivery',
        metadata: { signalKey: risk.signalKey, category: risk.category },
      },
    ];
  });
}

const RISK_RANK: Record<string, number> = {
  critical: 4,
  high: 3,
  moderate: 2,
  low: 1,
  insufficient_data: 0,
};

export function topRiskLevel(levels: string[]) {
  return levels.reduce<string | null>((best, level) => {
    if ((RISK_RANK[level] ?? -1) > (RISK_RANK[best ?? ''] ?? -1)) return level;
    return best;
  }, null);
}

export function answerDeliveryQuestion(
  question: string,
  facts: {
    deliveries: Array<{
      id: string;
      title: string;
      status: string;
      companyName: string;
    }>;
    overdue: Array<{ id: string; title: string; deliveryId: string }>;
    blocked: Array<{ id: string; title: string }>;
    pendingInput: Array<{ id: string; title: string }>;
    scopeOpen: Array<{ id: string; description: string }>;
    missingOnboarding: Array<{ deliveryId: string; itemKey: string }>;
  },
) {
  const text = question.toLowerCase();
  const cite = (rows: Array<{ id: string }>) =>
    rows.slice(0, 8).map((row) => row.id);
  if (/\bdelayed|overdue|at risk\b/.test(text)) {
    return {
      summary:
        facts.overdue.length === 0
          ? 'No stored milestone is past its due date.'
          : `${facts.overdue.length} milestone${facts.overdue.length === 1 ? '' : 's'} are past a stored due date.`,
      recordIds: cite(facts.overdue),
      invented: false as const,
    };
  }
  if (/\bblocking|blocked\b/.test(text)) {
    return {
      summary:
        facts.blocked.length === 0
          ? 'No delivery is stored as blocked.'
          : `${facts.blocked.length} delivery record${facts.blocked.length === 1 ? '' : 's'} are blocked.`,
      recordIds: cite(facts.blocked),
      invented: false as const,
    };
  }
  if (/\bscope\b/.test(text)) {
    return {
      summary:
        facts.scopeOpen.length === 0
          ? 'No scope change is waiting for a decision.'
          : `${facts.scopeOpen.length} scope change${facts.scopeOpen.length === 1 ? '' : 's'} are not decided. None of them changed a proposal.`,
      recordIds: cite(facts.scopeOpen),
      invented: false as const,
    };
  }
  if (/\bmissing|onboarding\b/.test(text)) {
    return {
      summary:
        facts.missingOnboarding.length === 0
          ? 'No required onboarding item is pending.'
          : `${facts.missingOnboarding.length} required onboarding item${facts.missingOnboarding.length === 1 ? '' : 's'} are pending.`,
      recordIds: facts.missingOnboarding
        .slice(0, 8)
        .map((row) => row.deliveryId),
      invented: false as const,
    };
  }
  if (/\bfeedback|client input|waiting\b/.test(text)) {
    return {
      summary:
        facts.pendingInput.length === 0
          ? 'No delivery is stored as awaiting client feedback.'
          : `${facts.pendingInput.length} delivery record${facts.pendingInput.length === 1 ? '' : 's'} are awaiting client feedback.`,
      recordIds: cite(facts.pendingInput),
      invented: false as const,
    };
  }
  return {
    summary: `${facts.deliveries.length} client deliver${facts.deliveries.length === 1 ? 'y is' : 'ies are'} stored. Ask about delayed milestones, blockers, onboarding, scope changes, or client feedback for a narrower list.`,
    recordIds: cite(facts.deliveries),
    invented: false as const,
  };
}
