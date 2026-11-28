import { Module } from '@nestjs/common';

import { TaskModule } from '../../ai/agents/task/task.module';
import { ExceptionModule } from '../exceptions/exception.module';
import { WorkflowModule } from '../workflows/workflow.module';
import { ClientDeliveryController } from './client-delivery.controller';
import { ClientDeliveryRepository } from './client-delivery.repository';
import { ClientDeliveryService } from './client-delivery.service';

@Module({
  imports: [TaskModule, ExceptionModule, WorkflowModule],
  controllers: [ClientDeliveryController],
  providers: [ClientDeliveryRepository, ClientDeliveryService],
  exports: [ClientDeliveryService],
})
export class ClientDeliveryModule {}
