import { randomUUID } from 'node:crypto';

import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';

import { ExceptionService } from '../exceptions/exception.service';
import { WorkflowService } from '../workflows/workflow.service';
import { ClientDeliveryService } from '../client-delivery/client-delivery.service';
import { ClientPortalRepository } from './client-portal.repository';
import {
  hashPortalToken,
  newPortalToken,
  PortalFileStore,
  portalStorageKey,
  preparePortalFile,
} from './portal-files';
import {
  answerPortal,
  canTransitionRequest,
  canTransitionReview,
  CLIENT_REQUEST_TYPES,
  moneyInText,
  portalProgress,
  STAFF_REQUEST_TYPES,
} from './portal-rules';

type Staff = { tenantId: string; userId: string };
type ClientIdentity = {
  tenantId: string;
  clientId: string;
  companyId: string;
  email: string;
};

const INVITE_MS = 7 * 24 * 60 * 60 * 1000;
const SESSION_MS = 12 * 60 * 60 * 1000;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

@Injectable()
export class ClientPortalService {
  constructor(
    private readonly records: ClientPortalRepository,
    private readonly files: PortalFileStore,
    @Optional() private readonly deliveries?: ClientDeliveryService,
    @Optional() private readonly workflows?: WorkflowService,
    @Optional() private readonly exceptions?: ExceptionService,
  ) {}

  async invite(
    actor: Staff,
    input: { companyId: string; email: string; leadId?: string },
  ) {
    const email = this.email(input.email);
    const company = await this.records.company(actor.tenantId, input.companyId);
    if (!company) throw new NotFoundException('Company was not found.');
    if (input.leadId) {
      const lead = await this.records.lead(actor.tenantId, input.leadId);
      if (!lead || lead.companyId !== input.companyId) {
        throw new NotFoundException('Contact was not found.');
      }
      if (lead.email && lead.email.toLowerCase() !== email) {
        throw new BadRequestException('The contact email does not match.');
      }
    }
    let client = await this.records.clientByEmail(actor.tenantId, email);
    if (client && client.companyId !== input.companyId) {
      throw new BadRequestException(
        'That email is already used for another company.',
      );
    }
    if (!client) {
      client = await this.records.insertClient({
        tenantId: actor.tenantId,
        companyId: input.companyId,
        leadId: input.leadId ?? null,
        email,
        status: 'invited',
        createdBy: actor.userId,
      });
    } else if (client.status === 'revoked') {
      client =
        (await this.records.setClientStatus(
          actor.tenantId,
          client.id,
          'invited',
        )) ?? client;
    }
    const issued = await this.issueInvitation(actor.tenantId, client.id);
    await this.records.audit({
      tenantId: actor.tenantId,
      userId: actor.userId,
      action: 'portal.invite',
      entityId: client.id,
      description: 'Client portal invitation created. No message was sent.',
    });
    await this.emit(
      actor,
      client.id,
      'portal_client_invited',
      'portal_client_invited',
      'Invitation created. No message was sent.',
    );
    return {
      clientId: client.id,
      invitationId: issued.id,
      token: issued.token,
      expiresAt: issued.expiresAt,
      emailed: false,
      reason:
        'No email, SMS, or WhatsApp message was sent. Copy the token if the client should receive it through the Communication Hub.',
    };
  }

  async resend(actor: Staff, invitationId: string) {
    const current = await this.records.invitation(actor.tenantId, invitationId);
    if (!current) throw new NotFoundException('Invitation was not found.');
    const client = await this.records.client(actor.tenantId, current.clientId);
    if (!client || client.status === 'revoked') {
      throw new NotFoundException('Invitation was not found.');
    }
    await this.records.revokeOpenInvitations(
      actor.tenantId,
      client.id,
      new Date(),
    );
    const issued = await this.issueInvitation(actor.tenantId, client.id);
    await this.records.audit({
      tenantId: actor.tenantId,
      userId: actor.userId,
      action: 'portal.invite.resend',
      entityId: client.id,
      description: 'Client portal invitation replaced. No message was sent.',
    });
    return {
      invitationId: issued.id,
      token: issued.token,
      expiresAt: issued.expiresAt,
      emailed: false,
    };
  }

  async revoke(actor: Staff, clientId: string) {
    const client = await this.records.client(actor.tenantId, clientId);
    if (!client) throw new NotFoundException('Client access was not found.');
    const now = new Date();
    await this.records.setClientStatus(actor.tenantId, clientId, 'revoked');
    await this.records.revokeOpenInvitations(actor.tenantId, clientId, now);
    await this.records.revokeSessions(actor.tenantId, clientId, now);
    await this.records.audit({
      tenantId: actor.tenantId,
      userId: actor.userId,
      action: 'portal.revoke',
      entityId: clientId,
      description: 'Client portal access revoked.',
    });
    return { id: clientId, status: 'revoked' };
  }

  async accept(token: string) {
    const now = new Date();
    const invitation = await this.records.consumeInvitation(
      hashPortalToken(token),
      now,
    );
    if (!invitation) throw new UnauthorizedException('This link is not valid.');
    const client = await this.records.client(
      invitation.tenantId,
      invitation.clientId,
    );
    if (!client || client.status === 'revoked') {
      throw new UnauthorizedException('This link is not valid.');
    }
    await this.records.setClientStatus(
      invitation.tenantId,
      client.id,
      'active',
    );
    const sessionToken = newPortalToken();
    const expiresAt = new Date(now.getTime() + SESSION_MS);
    await this.records.insertSession({
      tenantId: invitation.tenantId,
      clientId: client.id,
      tokenHash: hashPortalToken(sessionToken),
      expiresAt,
    });
    await this.emit(
      {
        tenantId: invitation.tenantId,
        userId: client.createdBy ?? invitation.tenantId,
      },
      client.id,
      'portal_client_activated',
      'portal_client_activated',
      'Portal access activated. No message was sent.',
    );
    return { sessionToken, expiresAt, emailed: false };
  }

  async session(token: string) {
    if (!token) throw new UnauthorizedException('Sign in again.');
    const row = await this.records.sessionByHash(
      hashPortalToken(token),
      new Date(),
    );
    if (!row) throw new UnauthorizedException('Sign in again.');
    return row;
  }

  async logout(token: string) {
    await this.records.revokeSessionHash(hashPortalToken(token), new Date());
    return { signedOut: true };
  }

  async dashboard(client: ClientIdentity) {
    const [deliveries, requests, updates, reviews] = await Promise.all([
      this.visibleDeliveries(client),
      this.records.requestsForClient(client.tenantId, client.clientId),
      this.records.updatesForClient(client.tenantId, client.clientId),
      this.records.reviewsForClient(client.tenantId, client.clientId),
    ]);
    return {
      email: client.email,
      deliveries,
      upcoming: deliveries.flatMap((delivery) =>
        delivery.milestones
          .filter((item) => item.status !== 'completed')
          .map((item) => ({ delivery: delivery.title, ...item })),
      ),
      completedMilestones: deliveries.flatMap((delivery) =>
        delivery.milestones.filter((item) => item.status === 'completed'),
      ),
      actions: requests.filter((item) => item.status === 'awaiting_client'),
      updates: updates.slice(0, 8),
      pendingReviews: reviews.filter((item) =>
        ['awaiting_review', 'changes_requested'].includes(item.status),
      ),
      outstandingRequests: requests.filter(
        (item) => !['completed', 'cancelled'].includes(item.status),
      ),
    };
  }

  async delivery(client: ClientIdentity, deliveryId: string) {
    const visible = await this.visibleDeliveries(client);
    const delivery = visible.find((item) => item.id === deliveryId);
    if (!delivery) throw new NotFoundException('Delivery was not found.');
    const [requests, files, updates, reviews] = await Promise.all([
      this.records.requestsForClient(client.tenantId, client.clientId),
      this.records.filesForClient(client.tenantId, client.clientId),
      this.records.updatesForClient(client.tenantId, client.clientId),
      this.records.reviewsForClient(client.tenantId, client.clientId),
    ]);
    return {
      ...delivery,
      requests: requests.filter((item) => item.deliveryId === deliveryId),
      files: files
        .filter((item) => item.deliveryId === deliveryId)
        .map((item) => this.publicFile(item)),
      updates: updates.filter((item) => item.deliveryId === deliveryId),
      reviews: reviews.filter((item) => item.deliveryId === deliveryId),
    };
  }

  async publish(actor: Staff, deliveryId: string) {
    const delivery = await this.records.delivery(actor.tenantId, deliveryId);
    if (!delivery) throw new NotFoundException('Delivery was not found.');
    await this.records.insertShare({
      tenantId: actor.tenantId,
      companyId: delivery.companyId,
      deliveryId,
      publishedBy: actor.userId,
    });
    await this.records.audit({
      tenantId: actor.tenantId,
      userId: actor.userId,
      action: 'portal.publish',
      entityId: deliveryId,
      description:
        'Delivery published to the client portal. Proposal details stay hidden.',
    });
    return { deliveryId, companyId: delivery.companyId };
  }

  async setMilestoneVisible(
    actor: Staff,
    milestoneId: string,
    clientVisible: boolean,
  ) {
    const milestone = await this.records.milestone(actor.tenantId, milestoneId);
    if (!milestone) throw new NotFoundException('Milestone was not found.');
    const share = await this.records.share(
      actor.tenantId,
      milestone.deliveryId,
    );
    if (!share) {
      throw new BadRequestException(
        'Publish the delivery before showing a milestone.',
      );
    }
    await this.records.setMilestoneVisible(
      actor.tenantId,
      milestoneId,
      clientVisible,
    );
    return { id: milestoneId, clientVisible };
  }

  async createStaffRequest(
    actor: Staff,
    input: {
      clientId: string;
      deliveryId?: string;
      requestType: string;
      title: string;
      description: string;
      dueAt?: string;
    },
  ) {
    if (
      !(STAFF_REQUEST_TYPES as readonly string[]).includes(input.requestType)
    ) {
      throw new BadRequestException('Unsupported request type.');
    }
    this.plain(input.title, input.description);
    const client = await this.records.client(actor.tenantId, input.clientId);
    if (!client || client.status === 'revoked') {
      throw new NotFoundException('Client access was not found.');
    }
    if (input.deliveryId)
      await this.requireShared(
        actor.tenantId,
        input.deliveryId,
        client.companyId,
      );
    const row = await this.records.insertRequest({
      tenantId: actor.tenantId,
      clientId: client.id,
      companyId: client.companyId,
      deliveryId: input.deliveryId ?? null,
      requestType: input.requestType,
      title: input.title.trim().slice(0, 180),
      description: input.description.trim().slice(0, 800),
      status: 'awaiting_client',
      origin: 'staff',
      requestedBy: actor.userId,
      dueAt: input.dueAt ? new Date(input.dueAt) : null,
    });
    await this.emit(
      actor,
      client.id,
      `portal_request_created:${row.id}`,
      'portal_request_created',
      'A client action was created. No message was sent.',
    );
    return this.publicRequest(row);
  }

  async createClientRequest(
    client: ClientIdentity,
    input: {
      deliveryId?: string;
      requestType: string;
      title: string;
      description: string;
    },
  ) {
    if (
      !(CLIENT_REQUEST_TYPES as readonly string[]).includes(input.requestType)
    ) {
      throw new BadRequestException('Unsupported request type.');
    }
    this.plain(input.title, input.description);
    if (input.deliveryId) {
      await this.requireShared(
        client.tenantId,
        input.deliveryId,
        client.companyId,
      );
    }
    const row = await this.records.insertRequest({
      tenantId: client.tenantId,
      clientId: client.clientId,
      companyId: client.companyId,
      deliveryId: input.deliveryId ?? null,
      requestType: input.requestType,
      title: input.title.trim().slice(0, 180),
      description: input.description.trim().slice(0, 800),
      status: 'submitted',
      origin: 'client',
      respondedAt: new Date(),
    });
    let scopeChangeId: string | null = null;
    if (
      input.requestType === 'scope_change' &&
      input.deliveryId &&
      this.deliveries
    ) {
      const owner = await this.records.client(client.tenantId, client.clientId);
      const scope = await this.deliveries.recordExternalScope(
        client.tenantId,
        owner?.createdBy ?? null,
        input.deliveryId,
        client.companyId,
        input.description,
      );
      scopeChangeId = scope?.id ?? null;
      await this.emit(
        {
          tenantId: client.tenantId,
          userId: owner?.createdBy ?? client.clientId,
        },
        client.clientId,
        `portal_scope_submitted:${row.id}`,
        'portal_scope_submitted',
        'A client scope note was stored as a draft. The proposal was not changed.',
      );
    }
    await this.emit(
      { tenantId: client.tenantId, userId: client.clientId },
      client.clientId,
      `portal_request_created:${row.id}`,
      'portal_request_created',
      'A client request was submitted. No message was sent.',
    );
    return {
      ...this.publicRequest(row),
      scopeChangeId,
      proposalChanged: false,
    };
  }

  async respond(client: ClientIdentity, requestId: string, response: string) {
    this.plain(response);
    const row = await this.ownedRequest(client, requestId);
    if (
      !canTransitionRequest(row.status, 'submitted') ||
      row.status !== 'awaiting_client'
    ) {
      throw new BadRequestException(
        'This request is not waiting for a client response.',
      );
    }
    const updated = await this.records.updateRequest(
      client.tenantId,
      requestId,
      {
        status: 'submitted',
        response: response.trim().slice(0, 800),
        respondedAt: new Date(),
      },
    );
    return this.publicRequest(updated ?? row);
  }

  async transitionRequest(actor: Staff, requestId: string, status: string) {
    const row = await this.records.request(actor.tenantId, requestId);
    if (!row) throw new NotFoundException('Request was not found.');
    if (!canTransitionRequest(row.status, status)) {
      throw new BadRequestException('That status change is not allowed.');
    }
    const updated = await this.records.updateRequest(
      actor.tenantId,
      requestId,
      {
        status,
        completedAt: status === 'completed' ? new Date() : row.completedAt,
      },
    );
    return this.publicRequest(updated ?? row);
  }

  async saveFile(
    client: ClientIdentity,
    file: { originalname?: string; buffer?: Buffer } | undefined,
    deliveryId?: string,
    requestId?: string,
  ) {
    if (!file?.buffer) throw new BadRequestException('A file is required.');
    const prepared = preparePortalFile(file.originalname ?? '', file.buffer);
    if (deliveryId)
      await this.requireShared(client.tenantId, deliveryId, client.companyId);
    if (requestId) await this.ownedRequest(client, requestId);
    const id = randomUUID();
    const storageKey = portalStorageKey(
      client.tenantId,
      client.clientId,
      id,
      prepared.ext,
    );
    await this.files.save(storageKey, file.buffer);
    const row = await this.records.insertFile({
      id,
      tenantId: client.tenantId,
      clientId: client.clientId,
      deliveryId: deliveryId ?? null,
      requestId: requestId ?? null,
      originalName: prepared.name,
      storageKey,
      byteSize: file.buffer.length,
      status: 'submitted',
    });
    await this.emit(
      { tenantId: client.tenantId, userId: client.clientId },
      client.clientId,
      `portal_file_submitted:${row.id}`,
      'portal_file_submitted',
      'A client file was stored. It was not scanned for malware.',
    );
    return { ...this.publicFile(row), scanned: false, note: prepared.note };
  }

  async readFile(
    actor: { tenantId: string; clientId?: string },
    fileId: string,
  ) {
    const row = await this.records.file(actor.tenantId, fileId);
    if (!row || (actor.clientId && row.clientId !== actor.clientId)) {
      throw new NotFoundException('File was not found.');
    }
    const buffer = await this.files.read(row.storageKey);
    return { name: row.originalName, buffer };
  }

  async reviewFile(
    actor: Staff,
    fileId: string,
    status: string,
    note?: string,
  ) {
    const row = await this.records.file(actor.tenantId, fileId);
    if (!row) throw new NotFoundException('File was not found.');
    if (!['submitted', 'reviewed'].includes(row.status)) {
      throw new BadRequestException('This file has already been decided.');
    }
    if (!['reviewed', 'accepted', 'rejected'].includes(status)) {
      throw new BadRequestException('Unsupported file status.');
    }
    if (status === 'rejected' && (note ?? '').trim().length < 3) {
      throw new BadRequestException('A rejection needs a reason.');
    }
    const updated = await this.records.updateFile(actor.tenantId, fileId, {
      status,
      reviewNote: note?.trim().slice(0, 500) ?? null,
      reviewedBy: actor.userId,
    });
    return this.publicFile(updated ?? row);
  }

  async createUpdate(
    actor: Staff,
    input: {
      clientId: string;
      deliveryId?: string;
      title: string;
      body: string;
    },
  ) {
    this.plain(input.title, input.body);
    const client = await this.records.client(actor.tenantId, input.clientId);
    if (!client || client.status === 'revoked') {
      throw new NotFoundException('Client access was not found.');
    }
    if (input.deliveryId)
      await this.requireShared(
        actor.tenantId,
        input.deliveryId,
        client.companyId,
      );
    const row = await this.records.insertUpdate({
      tenantId: actor.tenantId,
      clientId: client.id,
      companyId: client.companyId,
      deliveryId: input.deliveryId ?? null,
      title: input.title.trim().slice(0, 180),
      body: input.body.trim().slice(0, 800),
      createdBy: actor.userId,
    });
    await this.emit(
      actor,
      client.id,
      `portal_update_published:${row.id}`,
      'portal_update_published',
      'A client-visible update was published. No message was sent.',
    );
    return { id: row.id, title: row.title, createdAt: row.createdAt };
  }

  async createReview(
    actor: Staff,
    input: {
      clientId: string;
      deliveryId: string;
      milestoneId?: string;
      title: string;
      description: string;
    },
  ) {
    this.plain(input.title, input.description);
    const client = await this.records.client(actor.tenantId, input.clientId);
    if (!client || client.status === 'revoked') {
      throw new NotFoundException('Client access was not found.');
    }
    await this.requireShared(
      actor.tenantId,
      input.deliveryId,
      client.companyId,
    );
    if (input.milestoneId) {
      const milestone = await this.records.milestone(
        actor.tenantId,
        input.milestoneId,
      );
      if (!milestone || milestone.deliveryId !== input.deliveryId) {
        throw new NotFoundException('Milestone was not found.');
      }
    }
    return this.records.insertReview({
      tenantId: actor.tenantId,
      clientId: client.id,
      deliveryId: input.deliveryId,
      milestoneId: input.milestoneId ?? null,
      title: input.title.trim().slice(0, 180),
      description: input.description.trim().slice(0, 800),
      status: 'awaiting_review',
    });
  }

  async submitFeedback(
    client: ClientIdentity,
    reviewId: string,
    feedback: string,
  ) {
    this.plain(feedback);
    const row = await this.records.review(client.tenantId, reviewId);
    if (!row || row.clientId !== client.clientId) {
      throw new NotFoundException('Review was not found.');
    }
    if (!canTransitionReview(row.status, 'feedback_submitted', 'client')) {
      throw new BadRequestException('This review is not open for feedback.');
    }
    const updated = await this.records.updateReview(client.tenantId, reviewId, {
      status: 'feedback_submitted',
      feedback: feedback.trim().slice(0, 800),
      submittedAt: new Date(),
    });
    await this.emit(
      { tenantId: client.tenantId, userId: client.clientId },
      client.clientId,
      `portal_feedback_submitted:${reviewId}`,
      'portal_feedback_submitted',
      'Client feedback was stored. Silence was not treated as acceptance.',
    );
    return updated;
  }

  async decideReview(actor: Staff, reviewId: string, status: string) {
    const row = await this.records.review(actor.tenantId, reviewId);
    if (!row) throw new NotFoundException('Review was not found.');
    if (!canTransitionReview(row.status, status, 'staff')) {
      throw new BadRequestException('That review status is not allowed.');
    }
    const updated = await this.records.updateReview(actor.tenantId, reviewId, {
      status,
      decidedBy: actor.userId,
    });
    if (status === 'accepted' || status === 'closed') {
      await this.emit(
        actor,
        row.clientId,
        `portal_review_completed:${reviewId}:${status}`,
        'portal_review_completed',
        'A person recorded a review decision. The proposal was not changed.',
      );
    }
    return {
      ...(updated ?? row),
      proposalChanged: false,
      note: 'This status does not change the proposal, the price, or the delivery dates.',
    };
  }

  async ask(client: ClientIdentity, question: string) {
    const trimmed = question.trim();
    if (trimmed.length < 2) throw new BadRequestException('Enter a question.');
    const [deliveries, requests, files, reviews, updates] = await Promise.all([
      this.visibleDeliveries(client),
      this.records.requestsForClient(client.tenantId, client.clientId),
      this.records.filesForClient(client.tenantId, client.clientId),
      this.records.reviewsForClient(client.tenantId, client.clientId),
      this.records.updatesForClient(client.tenantId, client.clientId),
    ]);
    return answerPortal(trimmed, {
      deliveries: deliveries.map((delivery) => ({
        title: delivery.title,
        status: delivery.status,
        milestones: delivery.milestones.map((item) => ({
          title: item.title,
          status: item.status,
        })),
      })),
      actions: requests
        .filter((item) => item.status === 'awaiting_client')
        .map((item) => ({ title: item.title, status: item.status })),
      files: files.map((item) => ({
        name: item.originalName,
        status: item.status,
      })),
      reviews: reviews.map((item) => ({
        title: item.title,
        status: item.status,
      })),
      updates: updates.map((item) => ({ title: item.title })),
    });
  }

  async overview(actor: Staff) {
    await this.markOverdue(actor);
    const counts = await this.records.analytics(actor.tenantId, new Date());
    return {
      ...counts,
      satisfaction: null,
      retentionImpact: null,
      note: 'Counts are stored portal rows. No engagement rate or satisfaction is calculated. Active sessions are unexpired stored sessions.',
    };
  }

  clients(tenantId: string) {
    return this.records.clients(tenantId);
  }

  requests(tenantId: string) {
    return this.records.requestsForTenant(tenantId);
  }

  clientRequests(client: ClientIdentity) {
    return this.records.requestsForClient(client.tenantId, client.clientId);
  }

  submissions(tenantId: string) {
    return this.records
      .filesForTenant(tenantId)
      .then((rows) => rows.map((row) => this.publicFile(row)));
  }

  clientFiles(client: ClientIdentity) {
    return this.records
      .filesForClient(client.tenantId, client.clientId)
      .then((rows) => rows.map((row) => this.publicFile(row)));
  }

  reviews(tenantId: string) {
    return this.records.reviewsForTenant(tenantId);
  }

  clientReviews(client: ClientIdentity) {
    return this.records.reviewsForClient(client.tenantId, client.clientId);
  }

  updates(client: ClientIdentity) {
    return this.records.updatesForClient(client.tenantId, client.clientId);
  }

  activity(tenantId: string) {
    return this.records.events(tenantId);
  }

  actions(client: ClientIdentity) {
    return this.records
      .requestsForClient(client.tenantId, client.clientId)
      .then((rows) => rows.filter((row) => row.status === 'awaiting_client'));
  }

  private async visibleDeliveries(client: ClientIdentity) {
    const shares = await this.records.sharesForCompany(
      client.tenantId,
      client.companyId,
    );
    const deliveries: Array<{
      id: string;
      title: string;
      status: string;
      progress: ReturnType<typeof portalProgress>;
      milestones: Array<{
        id: string;
        title: string;
        status: string;
        dueAt: Date | null;
        evidence: string | null;
      }>;
    }> = [];
    for (const share of shares) {
      const milestones = await this.records.visibleMilestones(
        client.tenantId,
        share.deliveryId,
      );
      deliveries.push({
        id: share.deliveryId,
        title: share.title,
        status: share.status,
        progress: portalProgress(milestones.map((item) => item.status)),
        milestones: milestones.map((item) => ({
          id: item.id,
          title: item.title,
          status: item.status,
          dueAt: item.dueAt,
          evidence: item.status === 'completed' ? item.evidence : null,
        })),
      });
    }
    return deliveries;
  }

  private async requireShared(
    tenantId: string,
    deliveryId: string,
    companyId: string,
  ) {
    const share = await this.records.share(tenantId, deliveryId);
    if (!share || share.companyId !== companyId) {
      throw new NotFoundException('Delivery was not found.');
    }
    return share;
  }

  private async ownedRequest(client: ClientIdentity, requestId: string) {
    const row = await this.records.request(client.tenantId, requestId);
    if (!row || row.clientId !== client.clientId) {
      throw new NotFoundException('Request was not found.');
    }
    return row;
  }

  private async issueInvitation(tenantId: string, clientId: string) {
    const token = newPortalToken();
    const expiresAt = new Date(Date.now() + INVITE_MS);
    const row = await this.records.insertInvitation({
      tenantId,
      clientId,
      tokenHash: hashPortalToken(token),
      expiresAt,
    });
    return { id: row.id, token, expiresAt };
  }

  private email(value: string) {
    const email = value.trim().toLowerCase();
    if (!EMAIL.test(email) || email.length > 180) {
      throw new BadRequestException('Enter a valid email address.');
    }
    return email;
  }

  private plain(...values: string[]) {
    if (values.some((value) => moneyInText(value))) {
      throw new BadRequestException(
        'A portal note cannot include a price, discount, or percent.',
      );
    }
  }

  private publicRequest(row: {
    id: string;
    title: string;
    description: string;
    requestType: string;
    status: string;
    origin: string;
    deliveryId: string | null;
    dueAt: Date | null;
    response: string | null;
    createdAt: Date;
    respondedAt: Date | null;
    completedAt: Date | null;
  }) {
    return {
      id: row.id,
      title: row.title,
      description: row.description,
      requestType: row.requestType,
      status: row.status,
      origin: row.origin,
      deliveryId: row.deliveryId,
      dueAt: row.dueAt,
      response: row.response,
      createdAt: row.createdAt,
      respondedAt: row.respondedAt,
      completedAt: row.completedAt,
    };
  }

  private publicFile(row: {
    id: string;
    originalName: string;
    byteSize: number;
    status: string;
    reviewNote: string | null;
    deliveryId: string | null;
    requestId: string | null;
    createdAt: Date;
  }) {
    return {
      id: row.id,
      name: row.originalName,
      byteSize: row.byteSize,
      status: row.status,
      reviewNote: row.reviewNote,
      deliveryId: row.deliveryId,
      requestId: row.requestId,
      createdAt: row.createdAt,
      scanned: false,
    };
  }

  private async markOverdue(actor: Staff) {
    const rows = await this.records.overdueRequests(actor.tenantId, new Date());
    for (const row of rows) {
      const created = await this.records.addEvent({
        tenantId: actor.tenantId,
        clientId: row.clientId,
        eventType: `portal_input_overdue:${row.id}`,
        note: 'A client action is past its stored due date.',
      });
      if (!created) continue;
      await this.emit(
        actor,
        row.clientId,
        `portal_input_overdue:${row.id}`,
        'portal_input_overdue',
        'A client action is past its stored due date.',
      );
      await this.exceptions?.recordDrafts(actor.tenantId, [
        {
          exceptionKey: `portal:overdue:${row.id}`,
          category: 'communication',
          severity: 'medium',
          title: 'Client input is past the stored due date',
          description:
            'A portal request is still awaiting the client after its due date.',
          sourceType: 'client_portal',
          sourceId: row.id,
          recommendedAction:
            'Review the request and contact the client through an authorized channel.',
          recommendedActionType: 'review_portal_request',
          metadata: { clientId: row.clientId },
        },
      ]);
    }
  }

  private async emit(
    actor: { tenantId: string; userId: string },
    clientId: string,
    eventType: string,
    trigger: string,
    note: string,
  ) {
    const created = await this.records.addEvent({
      tenantId: actor.tenantId,
      clientId,
      eventType,
      note: note.slice(0, 400),
    });
    if (!created || !this.workflows) return;
    try {
      const result = await this.workflows.dispatchEvent(
        actor.tenantId,
        trigger,
        eventType,
      );
      if ((result?.failed ?? 0) > 0) {
        await this.exceptions?.recordDrafts(actor.tenantId, [
          workflowFailure(clientId, trigger),
        ]);
      }
    } catch {
      await this.exceptions?.recordDrafts(actor.tenantId, [
        workflowFailure(clientId, trigger),
      ]);
    }
  }
}

function workflowFailure(clientId: string, trigger: string) {
  return {
    exceptionKey: `portal:workflow:${clientId}:${trigger}`,
    category: 'workflow' as const,
    severity: 'high' as const,
    title: 'Client portal workflow did not finish',
    description: `Trigger ${trigger} reported a failure. The portal record was still saved.`,
    sourceType: 'client_portal',
    sourceId: clientId,
    recommendedAction:
      'Open the workflow execution and review the failed step.',
    recommendedActionType: 'review_workflow',
    metadata: { trigger },
  };
}
