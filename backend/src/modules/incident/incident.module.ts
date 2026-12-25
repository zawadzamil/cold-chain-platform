import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { RescueModule } from '../rescue/rescue.module';
import { SocketModule } from '../socket/socket.module';
import { TruckModule } from '../truck/truck.module';
import { IncidentController } from './incident.controller';
import { IncidentRepository } from './incident.repository';
import { IncidentService } from './incident.service';

@Module({
  imports: [AuditModule, RescueModule, SocketModule, TruckModule],
  controllers: [IncidentController],
  providers: [IncidentService, IncidentRepository],
})
export class IncidentModule {}
