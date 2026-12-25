import { Module } from '@nestjs/common';
import { SeederModule } from '../../seeder/seeder.module';
import { SocketModule } from '../socket/socket.module';
import { SimulationController } from './simulation.controller';
import { SimulationRepository } from './simulation.repository';
import { SimulationService } from './simulation.service';

@Module({ imports: [SeederModule, SocketModule], controllers: [SimulationController], providers: [SimulationService, SimulationRepository] })
export class SimulationModule {}
