import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import {
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import type { Request, Response } from 'express';

import { MAX_PORTAL_FILE_BYTES } from './portal-files';
import { CLIENT_REQUEST_TYPES } from './portal-rules';
import { ClientPortalService } from './client-portal.service';
import {
  PortalRateLimiter,
  PortalSessionGuard,
  type PortalRequest,
} from './portal-session.guard';

class AcceptDto {
  @IsString()
  @MinLength(20)
  @MaxLength(200)
  token!: string;
}

class TextDto {
  @IsString()
  @MinLength(2)
  @MaxLength(800)
  response!: string;
}

class FeedbackDto {
  @IsString()
  @MinLength(2)
  @MaxLength(800)
  feedback!: string;
}

class ClientRequestDto {
  @IsOptional()
  @IsUUID()
  deliveryId?: string;

  @IsIn(CLIENT_REQUEST_TYPES)
  requestType!: (typeof CLIENT_REQUEST_TYPES)[number];

  @IsString()
  @MinLength(2)
  @MaxLength(180)
  title!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(800)
  description!: string;
}

class QuestionDto {
  @IsString()
  @MinLength(2)
  @MaxLength(500)
  question!: string;
}

class UploadFields {
  @IsOptional()
  @IsUUID()
  deliveryId?: string;

  @IsOptional()
  @IsUUID()
  requestId?: string;
}

@Controller('portal')
export class PortalAccessController {
  constructor(
    private readonly portal: ClientPortalService,
    private readonly limiter: PortalRateLimiter,
  ) {}

  @Post('accept')
  @HttpCode(HttpStatus.OK)
  accept(@Req() req: Request, @Body() body: AcceptDto) {
    this.limiter.consume(req, 'accept');
    return this.portal.accept(body.token);
  }
}

@UseGuards(PortalSessionGuard)
@Controller('portal')
export class PortalController {
  constructor(
    private readonly portal: ClientPortalService,
    private readonly limiter: PortalRateLimiter,
  ) {}

  @Get('me')
  me(@Req() req: PortalRequest) {
    return {
      email: req.portal.email,
      companyName: req.portal.companyName,
      expiresAt: req.portal.expiresAt,
    };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  logout(@Req() req: PortalRequest) {
    return this.portal.logout(req.portalToken);
  }

  @Get('dashboard')
  dashboard(@Req() req: PortalRequest) {
    return this.portal.dashboard(req.portal);
  }

  @Get('deliveries')
  deliveries(@Req() req: PortalRequest) {
    return this.portal.dashboard(req.portal).then((row) => row.deliveries);
  }

  @Get('deliveries/:id')
  delivery(@Req() req: PortalRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.portal.delivery(req.portal, id);
  }

  @Get('actions')
  actions(@Req() req: PortalRequest) {
    return this.portal.actions(req.portal);
  }

  @Post('actions/:id/respond')
  respond(
    @Req() req: PortalRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: TextDto,
  ) {
    this.limiter.consume(req, 'respond');
    return this.portal.respond(req.portal, id, body.response);
  }

  @Post('files')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_PORTAL_FILE_BYTES, files: 1 },
    }),
  )
  upload(
    @Req() req: PortalRequest,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() body: UploadFields,
  ) {
    this.limiter.consume(req, 'upload');
    return this.portal.saveFile(
      req.portal,
      file,
      body.deliveryId,
      body.requestId,
    );
  }

  @Get('files')
  files(@Req() req: PortalRequest) {
    return this.portal.clientFiles(req.portal);
  }

  @Get('files/:id')
  async file(
    @Req() req: PortalRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.portal.readFile(
      { tenantId: req.portal.tenantId, clientId: req.portal.clientId },
      id,
    );
    res.set({
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${result.name.replace(/"/g, '')}"`,
      'X-Content-Type-Options': 'nosniff',
    });
    return new StreamableFile(result.buffer);
  }

  @Post('reviews/:id/feedback')
  feedback(
    @Req() req: PortalRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: FeedbackDto,
  ) {
    this.limiter.consume(req, 'feedback');
    return this.portal.submitFeedback(req.portal, id, body.feedback);
  }

  @Post('requests')
  createRequest(@Req() req: PortalRequest, @Body() body: ClientRequestDto) {
    this.limiter.consume(req, 'request');
    return this.portal.createClientRequest(req.portal, body);
  }

  @Get('requests')
  requests(@Req() req: PortalRequest) {
    return this.portal.clientRequests(req.portal);
  }

  @Get('updates')
  updates(@Req() req: PortalRequest) {
    return this.portal.updates(req.portal);
  }

  @Post('assistant')
  assistant(@Req() req: PortalRequest, @Body() body: QuestionDto) {
    this.limiter.consume(req, 'assistant');
    return this.portal.ask(req.portal, body.question);
  }
}
