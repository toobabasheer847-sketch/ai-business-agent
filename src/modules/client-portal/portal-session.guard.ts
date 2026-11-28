import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';

import { ClientPortalService } from './client-portal.service';

export type PortalIdentity = {
  clientId: string;
  tenantId: string;
  companyId: string;
  email: string;
  companyName: string;
  expiresAt: Date;
};

export type PortalRequest = Request & {
  portal: PortalIdentity;
  portalToken: string;
};

@Injectable()
export class PortalSessionGuard implements CanActivate {
  constructor(private readonly portal: ClientPortalService) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<PortalRequest>();
    const header = request.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    request.portalToken = token;
    request.portal = await this.portal.session(token);
    return true;
  }
}

@Injectable()
export class PortalRateLimiter {
  private readonly hits = new Map<string, number[]>();

  consume(request: Request, action: string) {
    const now = Date.now();
    const ip = request.ip || request.socket?.remoteAddress || 'unknown';
    const key = `${action}:${ip}`;
    const recent = (this.hits.get(key) ?? []).filter(
      (stamp) => now - stamp < 60_000,
    );
    if (recent.length >= 10) {
      this.hits.set(key, recent);
      throw new HttpException(
        'Too many requests. Try again shortly.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    recent.push(now);
    this.hits.set(key, recent);
  }
}
