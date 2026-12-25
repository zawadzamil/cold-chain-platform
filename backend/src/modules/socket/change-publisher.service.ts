import { Injectable } from '@nestjs/common';
import { CacheService } from '../cache/cache.service';
import { ChangeTopic, SocketGateway } from './socket.gateway';

@Injectable()
export class ChangePublisher {
  constructor(
    private readonly cacheService: CacheService,
    private readonly socketGateway: SocketGateway,
  ) {}

  /** Call only after commit. The cache clears first, so consoles that refetch on the event get new data. */
  async publish(...topics: ChangeTopic[]): Promise<void> {
    await this.cacheService.invalidate();
    topics.forEach((topic) => this.socketGateway.emitChanged(topic));
  }
}
