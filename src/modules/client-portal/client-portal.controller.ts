import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import {
  IsBoolean,
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import type { Response } from 'express';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { AuthenticatedRequest } from '../auth/types/auth.types';
import { ClientPortalService } from './client-portal.service';
import {
  FILE_REVIEW_STATUSES,
  PORTAL_REQUEST_STATUSES,
  REVIEW_STATUSES,
  STAFF_REQUEST_TYPES,
} from './portal-rules';

class InviteDto {
  @IsUUID()
  companyId!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(180)
  email!: string;

  @IsOptional()
  @IsUUID()
  leadId?: string;
}

class RequestDto {
  @IsUUID()
  clientId!: string;

  @IsOptional()
  @IsUUID()
  deliveryId?: string;

  @IsIn(STAFF_REQUEST_TYPES)
  requestType!: (typeof STAFF_REQUEST_TYPES)[number];

  @IsString()
  @MinLength(2)
  @MaxLength(180)
  title!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(800)
  description!: string;

  @IsOptional()
  @IsISO8601()
  dueAt?: string;
}

class StatusDto {
  @IsIn(PORTAL_REQUEST_STATUSES)
  status!: (typeof PORTAL_REQUEST_STATUSES)[number];
}

class FileReviewDto {
  @IsIn(FILE_REVIEW_STATUSES)
  status!: (typeof FILE_REVIEW_STATUSES)[number];

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

class UpdateDto {
  @IsUUID()
  clientId!: string;

  @IsOptional()
  @IsUUID()
  deliveryId?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(180)
  title!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(800)
  body!: string;
}

class ReviewDto {
  @IsUUID()
  clientId!: string;

  @IsUUID()
  deliveryId!: string;

  @IsOptional()
  @IsUUID()
  milestoneId?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(180)
  title!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(800)
  description!: string;
}

class DecisionDto {
  @IsIn(REVIEW_STATUSES)
  status!: (typeof REVIEW_STATUSES)[number];
}

class VisibilityDto {
  @IsBoolean()
  clientVisible!: boolean;
}

@UseGuards(JwtAuthGuard)
@Controller('client-portal')
export class ClientPortalController {
  constructor(private readonly portal: ClientPortalService) {}

  @Get('overview')
  overview(@Req() req: AuthenticatedRequest) {
    return this.portal.overview(this.actor(req));
  }

  @Get('analytics')
  analytics(@Req() req: AuthenticatedRequest) {
    return this.portal.overview(this.actor(req));
  }

  @Get('clients')
  clients(@Req() req: AuthenticatedRequest) {
    return this.portal.clients(req.user.tenantId);
  }

  @Post('invitations')
  invite(@Req() req: AuthenticatedRequest, @Body() body: InviteDto) {
    return this.portal.invite(this.actor(req), body);
  }

  @Post('invitations/:id/resend')
  resend(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.portal.resend(this.actor(req), id);
  }

  @Post('access/:id/revoke')
  revoke(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.portal.revoke(this.actor(req), id);
  }

  @Post('deliveries/:id/publish')
  publish(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.portal.publish(this.actor(req), id);
  }

  @Patch('milestones/:id/visibility')
  milestoneVisibility(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: VisibilityDto,
  ) {
    return this.portal.setMilestoneVisible(
      this.actor(req),
      id,
      body.clientVisible,
    );
  }

  @Post('requests')
  createRequest(@Req() req: AuthenticatedRequest, @Body() body: RequestDto) {
    return this.portal.createStaffRequest(this.actor(req), body);
  }

  @Get('requests')
  requests(@Req() req: AuthenticatedRequest) {
    return this.portal.requests(req.user.tenantId);
  }

  @Patch('requests/:id')
  updateRequest(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: StatusDto,
  ) {
    return this.portal.transitionRequest(this.actor(req), id, body.status);
  }

  @Get('submissions')
  submissions(@Req() req: AuthenticatedRequest) {
    return this.portal.submissions(req.user.tenantId);
  }

  @Patch('submissions/:id/review')
  reviewFile(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: FileReviewDto,
  ) {
    return this.portal.reviewFile(this.actor(req), id, body.status, body.note);
  }

  @Get('submissions/:id')
  @Header('X-Content-Type-Options', 'nosniff')
  async download(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.portal.readFile(
      { tenantId: req.user.tenantId },
      id,
    );
    res.set({
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${result.name.replace(/"/g, '')}"`,
    });
    return new StreamableFile(result.buffer);
  }

  @Post('updates')
  createUpdate(@Req() req: AuthenticatedRequest, @Body() body: UpdateDto) {
    return this.portal.createUpdate(this.actor(req), body);
  }

  @Get('reviews')
  reviews(@Req() req: AuthenticatedRequest) {
    return this.portal.reviews(req.user.tenantId);
  }

  @Post('reviews')
  createReview(@Req() req: AuthenticatedRequest, @Body() body: ReviewDto) {
    return this.portal.createReview(this.actor(req), body);
  }

  @Patch('reviews/:id')
  decideReview(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: DecisionDto,
  ) {
    return this.portal.decideReview(this.actor(req), id, body.status);
  }

  @Get('activity')
  activity(@Req() req: AuthenticatedRequest) {
    return this.portal.activity(req.user.tenantId);
  }

  private actor(req: AuthenticatedRequest) {
    return { tenantId: req.user.tenantId, userId: req.user.userId };
  }
}
