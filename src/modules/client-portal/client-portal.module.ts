import { Module } from '@nestjs/common';

import { ExceptionModule } from '../exceptions/exception.module';
import { WorkflowModule } from '../workflows/workflow.module';
import { ClientDeliveryModule } from '../client-delivery/client-delivery.module';
import { ClientPortalController } from './client-portal.controller';
import { ClientPortalRepository } from './client-portal.repository';
import { ClientPortalService } from './client-portal.service';
import { PortalFileStore } from './portal-files';
import { PortalAccessController, PortalController } from './portal.controller';
import { PortalRateLimiter, PortalSessionGuard } from './portal-session.guard';

@Module({
  imports: [ClientDeliveryModule, ExceptionModule, WorkflowModule],
  controllers: [
    PortalAccessController,
    PortalController,
    ClientPortalController,
  ],
  providers: [
    ClientPortalRepository,
    ClientPortalService,
    PortalFileStore,
    PortalRateLimiter,
    PortalSessionGuard,
  ],
})
export class ClientPortalModule {}
