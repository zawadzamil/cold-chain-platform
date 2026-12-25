import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { SocketModule } from '../socket/socket.module';
import { TruckModule } from '../truck/truck.module';
import { PlanRankerService } from './plan-ranker.service';
import { RescueApprovalService } from './rescue-approval.service';
import { RescueCaseRepository } from './rescue-case.repository';
import { RescueCaseService } from './rescue-case.service';
import { RescueController } from './rescue.controller';

@Module({
  imports: [AuditModule, SocketModule, TruckModule],
  controllers: [RescueController],
  providers: [PlanRankerService, RescueApprovalService, RescueCaseService, RescueCaseRepository],
  exports: [PlanRankerService, RescueCaseService],
})
export class RescueModule {}
