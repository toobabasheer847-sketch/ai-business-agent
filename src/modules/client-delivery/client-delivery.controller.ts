import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import type { Request } from 'express';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ClientDeliveryService } from './client-delivery.service';
import {
  DELIVERY_STATUSES,
  MILESTONE_STATUSES,
  type DeliveryStatus,
  type MilestoneStatus,
} from './delivery-rules';

class CreateDto {
  @IsUUID()
  proposalId!: string;
}

class UpdateDto {
  @IsOptional()
  @IsIn(DELIVERY_STATUSES)
  status?: DeliveryStatus;

  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @IsOptional()
  @IsISO8601()
  startAt?: string;

  @IsOptional()
  @IsISO8601()
  expectedCompletionAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  outcome?: string;
}

class OnboardingDto {
  @IsIn(['pending', 'completed', 'not_applicable'])
  status!: 'pending' | 'completed' | 'not_applicable';

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

class MilestoneDto {
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  phase!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(180)
  title!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  description!: string;

  @IsOptional()
  @IsISO8601()
  dueAt?: string;

  @IsOptional()
  @IsUUID()
  ownerId?: string;
}

class MilestonePatchDto {
  @IsOptional()
  @IsIn(MILESTONE_STATUSES)
  status?: MilestoneStatus;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  evidence?: string;

  @IsOptional()
  @IsISO8601()
  dueAt?: string;
}

class ScopeDto {
  @IsString()
  @MinLength(3)
  @MaxLength(800)
  description!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  impactNote!: string;
}

class DecisionDto {
  @IsIn(['approved', 'rejected', 'deferred'])
  decision!: 'approved' | 'rejected' | 'deferred';

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  note!: string;
}

class DraftDto {
  @IsIn([
    'kickoff',
    'progress',
    'milestone',
    'feedback',
    'input',
    'delay',
    'scope',
    'completion',
  ])
  kind!:
    | 'kickoff'
    | 'progress'
    | 'milestone'
    | 'feedback'
    | 'input'
    | 'delay'
    | 'scope'
    | 'completion';
}

class ReviewDto {
  @IsIn(['client_feedback', 'quality_note', 'internal_note', 'issue', 'lesson'])
  kind!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(800)
  body!: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  resolutionStatus?: string;
}

class CompleteDto {
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  outcome!: string;
}

class AskDto {
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  question!: string;
}

@Controller('client-delivery')
@UseGuards(JwtAuthGuard)
export class ClientDeliveryController {
  constructor(private readonly delivery: ClientDeliveryService) {}

  @Get('overview')
  overview(@Req() req: Request) {
    return this.delivery.overview(this.actor(req).tenantId);
  }

  @Get('analytics')
  analytics(@Req() req: Request) {
    return this.delivery.analytics(this.actor(req).tenantId);
  }

  @Get('ask')
  ask(@Req() req: Request, @Query() query: AskDto) {
    return this.delivery.ask(this.actor(req).tenantId, query.question);
  }

  @Get()
  list(@Req() req: Request, @Query('status') status?: string) {
    return this.delivery.list(this.actor(req).tenantId, status);
  }

  @Post()
  create(@Req() req: Request, @Body() dto: CreateDto) {
    return this.delivery.create(this.actor(req), dto.proposalId);
  }

  @Get(':id')
  detail(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    return this.delivery.detail(this.actor(req).tenantId, id);
  }

  @Patch(':id')
  update(
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDto,
  ) {
    return this.delivery.update(this.actor(req), id, dto);
  }

  @Post(':id/onboarding')
  refreshOnboarding(
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.delivery.refreshOnboarding(this.actor(req), id);
  }

  @Patch(':id/onboarding/:itemId')
  updateOnboarding(
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: OnboardingDto,
  ) {
    return this.delivery.updateOnboarding(
      this.actor(req),
      id,
      itemId,
      dto.status,
      dto.note,
    );
  }

  @Post(':id/plan/generate')
  generatePlan(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    return this.delivery.generatePlan(this.actor(req), id);
  }

  @Post(':id/plan/review')
  reviewPlan(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    return this.delivery.reviewPlan(this.actor(req), id);
  }

  @Get(':id/milestones')
  milestones(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    return this.delivery.milestones(this.actor(req).tenantId, id);
  }

  @Post(':id/milestones')
  createMilestone(
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MilestoneDto,
  ) {
    return this.delivery.createMilestone(this.actor(req), id, dto);
  }

  @Patch(':id/milestones/:milestoneId')
  updateMilestone(
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('milestoneId', ParseUUIDPipe) milestoneId: string,
    @Body() dto: MilestonePatchDto,
  ) {
    return this.delivery.updateMilestone(this.actor(req), id, milestoneId, dto);
  }

  @Post(':id/milestones/:milestoneId/task')
  createMilestoneTask(
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('milestoneId', ParseUUIDPipe) milestoneId: string,
  ) {
    return this.delivery.createMilestoneTask(this.actor(req), id, milestoneId);
  }

  @Get(':id/risks')
  risks(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    return this.delivery.risks(this.actor(req).tenantId, id);
  }

  @Post(':id/risks/refresh')
  refreshRisks(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    return this.delivery.refreshRisks(this.actor(req), id);
  }

  @Get(':id/scope-changes')
  scopeChanges(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    return this.delivery.scopeChanges(this.actor(req).tenantId, id);
  }

  @Post(':id/scope-changes')
  createScope(
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ScopeDto,
  ) {
    return this.delivery.createScope(
      this.actor(req),
      id,
      dto.description,
      dto.impactNote,
    );
  }

  @Post(':id/scope-changes/detect')
  detectScope(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    return this.delivery.detectScope(this.actor(req), id);
  }

  @Post(':id/scope-changes/:changeId/submit')
  submitScope(
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('changeId', ParseUUIDPipe) changeId: string,
  ) {
    return this.delivery.submitScope(this.actor(req), id, changeId);
  }

  @Post(':id/scope-changes/:changeId/decide')
  decideScope(
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('changeId', ParseUUIDPipe) changeId: string,
    @Body() dto: DecisionDto,
  ) {
    return this.delivery.decideScope(
      this.actor(req),
      id,
      changeId,
      dto.decision,
      dto.note,
    );
  }

  @Post(':id/communication/draft')
  draft(
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DraftDto,
  ) {
    return this.delivery.draft(this.actor(req), id, dto.kind);
  }

  @Post(':id/review')
  addReview(
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewDto,
  ) {
    return this.delivery.addReview(this.actor(req), id, dto);
  }

  @Post(':id/complete')
  complete(
    @Req() req: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CompleteDto,
  ) {
    return this.delivery.complete(this.actor(req), id, dto.outcome);
  }

  private actor(req: Request) {
    const user = req.user;
    return { tenantId: user.tenantId, userId: user.userId, role: user.role };
  }
}
