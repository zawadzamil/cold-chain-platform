import { Module } from '@nestjs/common';
import { CacheModule } from '../cache/cache.module';
import { ChangePublisher } from './change-publisher.service';
import { SocketGateway } from './socket.gateway';

@Module({ imports: [CacheModule], providers: [SocketGateway, ChangePublisher], exports: [ChangePublisher] })
export class SocketModule {}
