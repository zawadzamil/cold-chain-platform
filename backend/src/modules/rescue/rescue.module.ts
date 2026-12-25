import { Module } from '@nestjs/common';
import { SocketModule } from '../socket/socket.module';
import { RescueCaseRepository } from './rescue-case.repository';
import { RescueCaseService } from './rescue-case.service';
import { RescueController } from './rescue.controller';

@Module({
  imports: [SocketModule],
  controllers: [RescueController],
  providers: [RescueCaseService, RescueCaseRepository],
  exports: [RescueCaseService],
})
export class RescueModule {}
